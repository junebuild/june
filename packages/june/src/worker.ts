// The built worker's runtime — what `june build` GENERATES an entry for.
// workerd has no filesystem, so everything the dev server discovers at request
// time (routes, config, content, layout chains) arrives here as a FROZEN
// manifest built at build time. createWorker() feeds that manifest to the SAME
// render core the dev server uses (pipeline.ts) — so the built surfaces are
// byte-equivalent to dev (test/parity.test.ts proves it), not a re-implementation.
//
// Worker-safe by construction: this file + pipeline.ts touch only @junejs/core +
// react. The content pipeline's fs reads are frozen into the manifest at build,
// never run here.

import type React from "react";

import type { BrandedRoute } from "@junejs/core/route";
import { DEFAULT_TWIN_ROBOTS, type AgentConfig } from "@junejs/core/config";
import { canonicalLinkHeader, PRERENDER_ORIGIN, type DocumentConfig } from "@junejs/core/document";
import type { I18nConfig } from "@junejs/core/i18n";
import type { Resources } from "@junejs/core/resources";

import type { Channel, ChannelFactory } from "@junejs/core/agent-config";
import { blobFileStore } from "@junejs/core/agent-files";

import { createPipeline, type ExtraHandler, type LayoutComponent, type LoadingComponent, type Resolved, type ResolvedResource, type ResourceHandler } from "./pipeline";
import { durableAgentSurface, durableChannelSurface, type DurableObjectNamespace } from "./agent-durable";
import { acceptTarget } from "./negotiate";
import { compareRoutePatterns, parseSegment } from "./route-rank";
import { contentTypeFor, RESERVED_PREFIX, safeRelativePath } from "./static-files";

// The slice of workerd's ExecutionContext the worker threads through: webhook
// channels ACK fast and finish their work (post the reply out-of-band) on
// waitUntil — without it a floating promise can be killed when the isolate is
// reclaimed. Optional end to end; a host without it (tests, other targets)
// simply doesn't extend the invocation.
export type WorkerExecutionContext = { waitUntil?(p: Promise<unknown>): void };

export type WorkerManifest = {
  // Static paths → route definitions ("/", "/users", ...).
  routes: Record<string, BrandedRoute>;
  // Dynamic patterns in file-route syntax ("/posts/[slug]", "/docs/[...path]").
  dynamicRoutes?: Array<{ pattern: string; def: BrandedRoute }>;
  // Resource routes (app/**/route.*): a raw-Response handler keyed by its pattern
  // (static or dynamic). Ranked with the pages by segment shape (route-rank.ts),
  // exactly as `june dev` resolves; a page wins only at the SAME pattern.
  resourceRoutes?: Array<{ pattern: string; handler: ResourceHandler }>;
  // Patterns scanned from .june/routes/ (framework-generated, e.g. Kura). Dev
  // consults app/ first and falls back to .june/routes/, so every one of these
  // ranks after every app/ route. Absent → all routes are app/ routes.
  generatedRoutes?: string[];
  // Layout chains (root→leaf) keyed by route path / dynamic pattern. The build
  // freezes the same chain the dev server loads from app/layout.* files.
  layoutChains?: Record<string, LayoutComponent[]>;
  // Segment boundary per route: the chain index of the deepest layout exporting
  // `segmentBoundary` (renders <JuneOutlet>) plus the shell's identity `key`.
  // Routes without one are absent → whole-chain fragment (the default). Frozen
  // statically by the build.
  layoutBoundaries?: Record<string, { index: number; key: string }>;
  // Nearest loading.tsx per route path → streaming Suspense fallback.
  loadings?: Record<string, LoadingComponent>;
  document: DocumentConfig;
  agent: AgentConfig;
  // The discovered agent's name (for the Durable Object address idFromName). Set
  // by the build when an agent/ directory exists; absent → no durable agent on
  // the edge. The DO namespace binding is `env.AGENT`.
  agentName?: string;
  // The agent's channels (Channel or `(env) => Channel` factories, from the
  // compiled agent module) — mounted as webhook routes on the worker via
  // durableChannelSurface when agent.runtime.channels is on. The SAME factories
  // are also wired into the DO (DoAgentDef.channels) by the generated entry, so
  // capability tools and host-side delivery work; this field is the WORKER half
  // (verify the webhook, run the turn on the DO, reply on waitUntil).
  agentChannels?: (Channel | ChannelFactory)[];
  // Locale routing config, frozen from june.config.ts `i18n`. The locales table
  // is plain data; a `resolveLocale` hook survives the in-process freeze (parity
  // test) but not JSON codegen — worker hook support lands with the codegen pass.
  i18n?: I18nConfig;
  // Preload Link values (config earlyHints + auto font hints), frozen at build.
  earlyHints?: string[];
  htmlCacheControl?: string;
  notFound?: React.ComponentType<{ pathname: string }>;
  // The app/_extra.* pre-route handler, imported by the generated entry.
  extra?: ExtraHandler;
  // Opened data resources (db/kv/blob) injected onto ctx. On workerd the D1/KV/R2
  // bindings come from env, so the generated entry passes an ENV-AWARE provider
  // (bindWorkerResources) — the worker threads its env through on each fetch.
  resources?: (env?: unknown) => Promise<Resources> | Resources;
  // App-defined services (config `services`), built from the worker's env. The build
  // imports the app's `(env) => services` factory into the entry and sets it here; the
  // worker threads its env through and createWorker memoizes it per isolate. Seeded
  // into the request scope so `currentServices()` resolves in loaders/views/actions.
  services?: (env?: unknown) => unknown;
};

// One row of the worker's route table: a page (def) or a resource route (handler).
type Compiled = {
  regex: RegExp;
  names: string[];
  pattern: string;
  generated: boolean;
} & ({ def: BrandedRoute; handler?: undefined } | { def?: undefined; handler: ResourceHandler });

// "/posts/[slug]" | "/docs/[...path]" | "/notes/[[tag]]" → matcher. Optional
// segments ([[x]], [[...x]]) wrap slash + capture together so absence matches;
// a pattern of ONLY optional segments must also match the bare "/".
function compilePattern(pattern: string): { regex: RegExp; names: string[] } {
  const names: string[] = [];
  let source = "";
  let allOptional = true;
  for (const seg of pattern.split("/").filter(Boolean)) {
    // Same grammar as the dev matcher (route-rank.ts parseSegment).
    const { kind, name } = parseSegment(seg);
    if (name) names.push(name);
    if (kind === "optionalCatchAll") source += "(?:/(.+))?";
    else if (kind === "optional") source += "(?:/([^/]+))?";
    else {
      if (kind === "catchAll") source += "/(.+)";
      else if (kind === "param") source += "/([^/]+)";
      // A static segment matches literally: escape every RegExp metacharacter,
      // brackets included (`docs[v2`, `[slug].png` are static names).
      else source += "/" + seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      allOptional = false;
    }
  }
  if (source === "") return { regex: /^\/$/, names };
  return { regex: new RegExp(allOptional ? `^(?:${source}|/)$` : `^${source}$`), names };
}

// opts.staticBuild: set only by the static() build's in-process prerender worker
// (see PipelineConfig.staticBuild) — never by a deployed entry.
export function createWorker(
  manifest: WorkerManifest,
  opts: {
    staticBuild?: boolean;
    onTwinCanonical?: (pathname: string, canonical: string | null) => void;
  } = {},
): { fetch(request: Request, env?: unknown, ctx?: WorkerExecutionContext): Promise<Response> } {
  // Pages and resource routes in ONE table, ordered the way `june dev` resolves
  // (#312): app/ before .june/routes/, then segment shape (static > [param] >
  // [...catchAll], required before optional), then a page before a resource
  // route at the same pattern. The kind of route never outranks the shape.
  const generated = new Set(manifest.generatedRoutes ?? []);
  const row = (pattern: string) => ({ ...compilePattern(pattern), pattern, generated: generated.has(pattern) });
  const table: Compiled[] = [
    ...Object.entries(manifest.routes).map(([pattern, def]) => ({ ...row(pattern), def })),
    ...(manifest.dynamicRoutes ?? []).map((d) => ({ ...row(d.pattern), def: d.def })),
    ...(manifest.resourceRoutes ?? []).map((r) => ({ ...row(r.pattern), handler: r.handler })),
  ];
  table.sort(
    (a, b) =>
      Number(a.generated) - Number(b.generated) ||
      compareRoutePatterns(a.pattern, b.pattern) ||
      Number(!!a.handler) - Number(!!b.handler),
  );
  const routeList = [
    ...Object.keys(manifest.routes),
    ...(manifest.dynamicRoutes ?? []).map((d) => d.pattern),
  ].sort();

  const chainFor = (key: string): LayoutComponent[] => manifest.layoutChains?.[key] ?? [];
  const loadingFor = (key: string): LoadingComponent | undefined => manifest.loadings?.[key];
  const boundaryFor = (key: string): { index: number; key: string } | null =>
    manifest.layoutBoundaries?.[key] ?? null;
  const resolvedPage = (def: BrandedRoute, key: string, params: Record<string, string>, dynamic: boolean): Resolved => {
    const b = boundaryFor(key);
    return {
      def,
      params,
      dynamic,
      chain: chainFor(key),
      boundaryIndex: b?.index ?? null,
      boundaryKey: b?.key ?? null,
      loading: loadingFor(key),
    };
  };

  // The worker's env (D1/KV/R2 bindings) arrives per fetch and is stable across
  // requests in an isolate; we capture the latest and hand it to the env-aware
  // provider, which memoizes the opened handles on first call. That "latest"
  // pattern is safe ONLY for per-isolate-stable values — concurrent fetches
  // interleave at await points, so anything per-INVOCATION (the execution
  // context, and env used at a specific moment) must come from request-scoped
  // storage instead: `requestLocals`, keyed by the Request identity that flows
  // unchanged from fetch() through the pipeline to the agent surface.
  let currentEnv: unknown;
  const requestLocals = new WeakMap<Request, { env: unknown; ctx?: WorkerExecutionContext }>();
  const provider = manifest.resources;

  // App services: the build sets a raw `(env) => services` factory here; memoize it per
  // isolate (env is stable per isolate, like the resources provider). The `{ v }` box
  // caches even a null/undefined result. Absent → currentServices() stays undefined.
  const servicesProvider = manifest.services;
  let servicesCache: { v: unknown } | undefined;

  // Durable agent (edge): route the chat endpoint — and the agent's channel
  // webhooks — to the per-session DO bound at env.AGENT. Built only when the app
  // has an agent (manifest.agentName) and the runtime is enabled; the surface is
  // inert (null → fall through) until env.AGENT is present, so a worker without
  // the DO binding is unaffected.
  const agentSurface =
    manifest.agent.runtime.enabled && manifest.agentName
      ? (() => {
          const agentName = manifest.agentName;
          const wantChannels = manifest.agent.runtime.channels !== false && (manifest.agentChannels?.length ?? 0) > 0;
          return async (req: Request): Promise<Response | null> => {
            // REQUEST-scoped, not isolate-scoped: the pipeline awaits between
            // fetch() and this call, so a concurrent fetch may have run since —
            // a module-level "current request" variable here would hand this
            // webhook ANOTHER request's env (wrong AGENT namespace, factories
            // resolved against foreign secrets) and register its background
            // work on another invocation's waitUntil. Everything below reads
            // THIS request's locals.
            const locals = requestLocals.get(req);
            const ns = () => (locals?.env as { AGENT?: DurableObjectNamespace } | undefined)?.AGENT;
            const chat = durableAgentSurface(ns, { agentName, chatPath: manifest.agent.runtime.chat.path });
            const chatRes = await chat(req);
            if (chatRes) return chatRes;
            if (!wantChannels) return null;
            // Constructed per request — cheap by design: resolveChannel is a
            // call, and resolveServices memoizes the app services bag per
            // (env, agentName), exactly for this construction pattern (see
            // durableChannelSurface's services doc).
            const channels = durableChannelSurface(ns, {
              agentName,
              channels: manifest.agentChannels!,
              env: locals?.env,
              services: servicesProvider,
              waitUntil: locals?.ctx?.waitUntil?.bind(locals.ctx),
              // The blob resource the agent's Durable Object stores files in, opened from
              // this isolate's env — the channels read attached files back from it.
              files: provider
                ? blobFileStore(async () => {
                    const blob = (await provider(locals?.env)).blob;
                    if (!blob) throw new Error(`agent "${agentName}": no blob resource bound in this isolate — attached files can't be read`);
                    return blob;
                  })
                : undefined,
            });
            return channels(req);
          };
        })()
      : undefined;

  const pipeline = createPipeline({
    docConfig: manifest.document,
    agent: manifest.agent,
    agentSurface,
    i18n: manifest.i18n,
    routeList: () => routeList,
    staticBuild: opts.staticBuild,
    earlyHints: manifest.earlyHints,
    htmlCacheControl: manifest.htmlCacheControl,
    notFoundComponent: manifest.notFound,
    extra: manifest.extra,
    onTwinCanonical: opts.onTwinCanonical,
    resources: provider ? () => provider(currentEnv) : undefined,
    services: servicesProvider ? () => (servicesCache ??= { v: servicesProvider(currentEnv) }).v : undefined,
    resolve: async (pathname): Promise<Resolved | ResolvedResource | null> => {
      // Fast path: an app/ static page outranks every other route for its path.
      const staticDef = manifest.routes[pathname];
      if (staticDef && !generated.has(pathname)) return resolvedPage(staticDef, pathname, {}, false);
      for (const r of table) {
        const m = pathname.match(r.regex);
        if (!m) continue;
        // Optional segments leave their capture undefined — the param is
        // then absent, matching the dev matcher's semantics.
        const params = Object.fromEntries(
          r.names.flatMap((n, i) => {
            const v = m[i + 1];
            return v === undefined ? [] : [[n, decodeURIComponent(v)]];
          }),
        );
        return r.handler ? { handler: r.handler, params } : resolvedPage(r.def, r.pattern, params, r.names.length > 0);
      }
      return null;
    },
  });

  return {
    fetch(request, env, ctx) {
      currentEnv = env; // per-isolate-stable consumers only (resources/services)
      requestLocals.set(request, { env, ctx }); // per-invocation consumers (agent surface)
      const waitUntil =
        typeof ctx?.waitUntil === "function"
          ? (() => {
              const bound = ctx.waitUntil.bind(ctx);
              return (promise: Promise<unknown>) => {
                bound(promise);
              };
            })()
          : undefined;
      return pipeline.fetch(request, waitUntil ? { waitUntil } : undefined);
    },
  };
}

// --- the deployed worker's outermost layer (run_worker_first) ---------------
// Prerendered pages are served as static ASSETS, which bypass the pipeline —
// so the agent-ready signals the asset layer can't produce get added HERE:
//   1. a negotiated projection on a page (Accept: text/markdown / application/
//      json → the prerendered .md / .json asset; else, and for the client
//      router's fragment, the pipeline — never the page's HTML asset).
//   2. a `Link` header on every HTML response (RFC 8288/9727 discovery).
//   3. `x-markdown-tokens` on markdown responses.
// Static assets are served by the ASSETS binding (no re-render); only genuinely
// dynamic routes reach the pipeline. With no ASSETS binding (no prerender), this
// is a transparent pass-through to the pipeline.
type AssetEnv = { ASSETS?: { fetch(request: Request): Promise<Response> } };
type FetchPipeline = { fetch(request: Request, env?: unknown, ctx?: WorkerExecutionContext): Promise<Response> };

const estimateTokens = (s: string) => String(Math.ceil(s.length / 4));

// Add Accept to a response's Vary, keeping whatever the asset layer already set.
function varyAccept(headers: Headers): void {
  const vary = headers.get("vary");
  if (!vary) headers.set("vary", "accept");
  else if (vary.trim() !== "*" && !vary.split(",").some((v) => v.trim().toLowerCase() === "accept")) {
    headers.set("vary", `${vary}, accept`);
  }
}

function appendLinkHeader(headers: Headers, value: string): void {
  const existing = headers.get("link");
  headers.set("link", existing ? `${existing}, ${value}` : value);
}

function isExcludedTwinPath(pathname: string, excludeTwins: Set<string> | null): boolean {
  return (
    pathname.startsWith("/.well-known/") ||
    pathname === "/openapi.json" ||
    Boolean(excludeTwins?.has(pathname))
  );
}

// Canonical HTML URL for a `.md` / `.json` twin served from ASSETS: honor any
// prerender-recorded override (`metadata.canonical`, or `null` for `noindex`)
// before falling back to stripping the extension and folding `/index` to `/`.
function twinCanonicalUrl(
  assetPathname: string,
  url: URL,
  opts: {
    siteOrigin?: string | null;
    basePath?: string;
    twinCanonicals?: Record<string, string | null>;
  },
): string | undefined {
  const origin = opts.siteOrigin || (url.origin !== PRERENDER_ORIGIN ? url.origin : null);
  if (opts.twinCanonicals && Object.prototype.hasOwnProperty.call(opts.twinCanonicals, assetPathname)) {
    const override = opts.twinCanonicals[assetPathname];
    if (override === null || override === undefined) return undefined;
    if (override.startsWith("/") && !override.startsWith("//")) {
      return origin ? `${origin}${opts.basePath ?? ""}${override}` : undefined;
    }
    return override;
  }
  const stripped = assetPathname.replace(/\.(?:md|json)$/i, "");
  const cleanPath = stripped === "/index" ? "/" : stripped || "/";
  if (!origin) return undefined;
  return `${origin}${opts.basePath ?? ""}${cleanPath}`;
}

export function withAssets(
  pipeline: FetchPipeline,
  opts: {
    link?: string | null;
    twinRobots?: string | false;
    siteOrigin?: string | null;
    basePath?: string;
    excludeTwins?: string[];
    twinCanonicals?: Record<string, string | null>;
  } = {},
): { fetch(request: Request, env?: AssetEnv, ctx?: WorkerExecutionContext): Promise<Response> } {
  const twinRobots = opts.twinRobots === undefined ? DEFAULT_TWIN_ROBOTS : opts.twinRobots;
  const excludeTwins = opts.excludeTwins?.length ? new Set(opts.excludeTwins) : null;
  return {
    async fetch(request, env, ctx) {
      const assets = env?.ASSETS;
      const url = new URL(request.url);
      const isPagePath = !/\.[a-z0-9]+$/i.test(url.pathname); // no file extension
      // The pipeline's own Accept decision (q-values included). A page path that
      // negotiates a projection other than the HTML view must get THAT projection
      // or the pipeline's answer for it — never the prerendered HTML asset.
      const target = isPagePath ? acceptTarget(request.headers.get("accept") ?? "") : null;

      // 1. Negotiated projections on a page path.
      if (target && (request.method === "GET" || request.method === "HEAD")) {
        // md / json → the prerendered <path>.md / <path>.json asset when the build
        // emitted one (.md unless md = false; .json only for a json() route). Only
        // the flat file — never <path>/index.*, a distinct /path/index route's twin
        // (locale homes' <locale>/index.* are a static()-target artifact; this
        // workers()-only layer never has them).
        if (assets && request.method === "GET" && (target === "md" || target === "json")) {
          const base = url.pathname === "/" ? "/index" : url.pathname.replace(/\/+$/, "");
          const assetUrl = new URL(url);
          assetUrl.pathname = `${base}.${target}`;
          if (!isExcludedTwinPath(assetUrl.pathname, excludeTwins)) {
            const a = await assets.fetch(new Request(assetUrl.toString(), { headers: request.headers }));
            if (a.ok) {
              const headers = new Headers(a.headers);
              if (opts.link) headers.set("link", opts.link);
              const canonical = twinCanonicalUrl(assetUrl.pathname, url, opts);
              if (canonical) appendLinkHeader(headers, canonicalLinkHeader(canonical));
              if (twinRobots !== false && twinRobots) headers.set("x-robots-tag", twinRobots);
              varyAccept(headers);
              // Edge caches on Cloudflare Free/Pro ignore Vary: Accept; guard the clean
              // HTML URL so a negotiated projection is never cached under it.
              headers.set("cache-control", "private, no-store");
              if (target === "json") return new Response(a.body, { status: 200, headers });
              const body = await a.text();
              headers.set("content-type", "text/markdown; charset=utf-8");
              headers.set("x-markdown-tokens", estimateTokens(body));
              return new Response(body, { status: 200, headers });
            }
          }
        }
        // No such asset (or a fragment, or HEAD) → the pipeline (step 3). It renders
        // a dynamic route's projection, derives .json from the loader data, 404s a
        // disabled projection, and renders the client router's soft-nav fragment —
        // the HTML asset is a full DOCUMENT, which the router would morph into its
        // [data-june-root] as if it were the root's inner HTML.
        return pipeline.fetch(request, env, ctx);
      }

      // 2. Static assets (prerendered HTML/.md/.json, /client.js, hashed CSS)
      //    served direct — for reads only. Assets never answer a write, and on
      //    workerd handing the incoming request to ASSETS.fetch() consumes its
      //    body: a POST that 404s here would reach the pipeline with a used stream
      //    (POST /mcp → -32700 Parse error, an action's input gone).
      if (assets && (request.method === "GET" || request.method === "HEAD")) {
        const a = await assets.fetch(request);
        if (a.status !== 404) {
          const ct = a.headers.get("content-type") ?? "";
          const addLink = !!opts.link && ct.includes("text/html") && !a.headers.has("link");
          // Content-hashed assets (e.g. /global.<hash>.css) are immutable — the
          // URL changes when the bytes do, so the browser may cache forever and
          // never revalidate (no 304 round-trip, no stale window).
          const immutable = /\.[a-f0-9]{8,}\.(css|js)$/.test(url.pathname);
          // A page path answers HTML here but Markdown under Accept: text/markdown
          // (step 1) — the same URL, so caches must key on Accept or they hand an
          // agent the HTML (or a browser the Markdown).
          const negotiated = isPagePath && ct.includes("text/html");
          const isTwinAsset =
            (url.pathname.endsWith(".md") || url.pathname.endsWith(".json")) &&
            !isExcludedTwinPath(url.pathname, excludeTwins);
          if (addLink || immutable || negotiated || isTwinAsset) {
            const headers = new Headers(a.headers);
            if (addLink) headers.set("link", opts.link!);
            if (isTwinAsset) {
              if (twinRobots !== false && twinRobots) headers.set("x-robots-tag", twinRobots);
              const canonical = twinCanonicalUrl(url.pathname, url, opts);
              if (canonical) appendLinkHeader(headers, canonicalLinkHeader(canonical));
            }
            if (immutable) headers.set("cache-control", "public, max-age=31536000, immutable");
            if (negotiated) varyAccept(headers);
            return new Response(a.body, { status: a.status, headers });
          }
          return a;
        }
      }

      // 3. Dynamic routes → the render pipeline (already sets Link + negotiates).
      // Env flows through so the pipeline's resources get the D1/KV/R2 bindings.
      return pipeline.fetch(request, env, ctx);
    },
  };
}

// The Deno-target twin of withAssets. Deno Deploy has NO CDN / asset binding, so
// the handler serves the hashed framework assets (/_june/*) from the bundle's
// co-located assets/ dir and falls through to the pipeline for everything else —
// the same split vercel() gets from the CDN, but in-process. The deno() adapter
// bakes `export default { fetch: withDenoAssets(pipeline) }` into the entry (the
// Web Standard handler `deno serve` / Deno Deploy runs). Deno globals are
// referenced only inside the body, so non-Deno bundles tree-shake this out.
declare const Deno: {
  readFile(path: string | URL): Promise<Uint8Array>;
  stat(path: string | URL): Promise<{ isFile: boolean; size: number }>;
};

export function withDenoAssets(pipeline: FetchPipeline): (request: Request) => Promise<Response> {
  return async (request) => {
    const method = request.method;
    if (method === "GET" || method === "HEAD") {
      const url = new URL(request.url);
      // Probe the co-located assets/ dir for ANY non-root path (safeRelativePath
      // rejects "/"): /_june/* (hashed framework assets) plus public/ files copied
      // there at build — INCLUDING extensionless ones (e.g. .well-known/
      // apple-app-site-association), so "public/ served verbatim" holds on Deno
      // like every other target. A miss (ENOENT) falls through to the pipeline.
      // The reserved /_june/ prefix is served here too — safeRelativePath is
      // traversal-only. (An extra ENOENT syscall per page nav is dwarfed by SSR.)
      {
        const rel = safeRelativePath(url.pathname);
        if (rel !== null) {
          try {
            // Build the file URL from rel by encoding EACH segment — interpolating
            // the raw (decoded) rel would let a literal `?`/`#` in a filename start
            // a query/fragment and read the wrong file.
            const assetUrl = new URL(
              `./assets/${rel.split("/").map(encodeURIComponent).join("/")}`,
              import.meta.url,
            );
            // Derive both from the CANONICAL rel, not the raw url.pathname: a
            // percent-encoded separator (e.g. /_june%2Fapp.js) decodes to the same
            // asset but would miss a startsWith("/_june/") test on the raw path.
            const immutable = rel.startsWith(`${RESERVED_PREFIX}/`); // hashed → immutable
            const headers: Record<string, string> = {
              "content-type": contentTypeFor(rel),
              "cache-control": immutable
                ? "public, max-age=31536000, immutable"
                : "public, max-age=0, must-revalidate",
            };
            // HEAD: stat for size only — don't read a (possibly large) body just to
            // discard it. A non-file (directory) stat falls through to the pipeline.
            if (method === "HEAD") {
              const info = await Deno.stat(assetUrl);
              if (!info.isFile) throw new Error("not a file");
              return new Response(null, { headers: { ...headers, "content-length": String(info.size) } });
            }
            const file = await Deno.readFile(assetUrl);
            return new Response(file as BodyInit, { headers });
          } catch {
            /* not on disk → fall through (the pipeline 404s) */
          }
        }
      }
    }
    // No env arg: Deno has no platform bindings (unlike D1/KV on workers); env-
    // driven resources (turso) read process.env / Deno.env themselves. Keeps the
    // function off the --allow-env permission too.
    return pipeline.fetch(request);
  };
}
