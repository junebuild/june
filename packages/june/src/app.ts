// The dev server app: filesystem-driven discovery wired to the shared render
// core (pipeline.ts). createApp() returns a Web-standard fetch(); the ONLY
// dev-specific logic is the RouteResolver (walk app/, import the module, load
// the layout chain) and the per-request trace wrapper. Everything else —
// projections, discovery, document, layout wrapping — is the same code the
// built worker runs, so dev and prod surfaces match by construction.
//
// CONFIG IS LOAD-BEARING: site name, agent flags, view transitions, speculation
// all change observable output (test/config-output.test.ts) — the PoC shipped a
// dev server that silently ignored june.config.ts for days.

import { existsSync, lstatSync, realpathSync, type Stats } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { ComponentType } from "react";

import { routeFromModule } from "@junejs/core/route";
import {
  resolveAgent,
  deployOrigin,
  resolveClientRouter,
  resolveSpeculationRules,
  type JuneConfig,
} from "@junejs/core/config";
import type { DocumentConfig } from "@junejs/core/document";
import { runWithTrace, type RequestTrace } from "@junejs/core/instrumentation";
import { blobFileStore, memoryFileStore } from "@junejs/core/agent-files";
import type { JuneBlob } from "@junejs/core/resources";

import { findMiddlewareFile, isResourceFile, listRoutes, matchRouteTree, resolveNotFound, routeFiles, type SegmentMatch } from "./router";
import { routeProblems, scanRoutes } from "./route-scan";
import { createPipeline, type ExtraHandler, type LayoutComponent, type MiddlewareHandler, type Pipeline, type Resolved, type ResourceHandler } from "./pipeline";
import { discoverAgent } from "./agent-discover";
import { createAgentRuntime, mountAgent, toAgentDef, type InProcessRuntime } from "./agent-native";
import { anthropic } from "@junejs/core/agent-models";
import { resolveBoundary } from "./segment";
import { memoizeResources } from "./resources";
import { localBlob } from "./blob";
import {
  findClientEntry,
  bundleClientSplit,
  CLIENT_SCRIPT_URL,
  type ClientChunks,
} from "./client-bundle";
import { generateIslandRegistry } from "./island-registry";
import { findGlobalCss, globalCssUsesTailwind, processCssCached, STYLES_URL } from "./css";
import { buildModuleCss, registerCssModules, MODULE_STYLES_URL, type ModuleMaps } from "./css-modules";
import { contentTypeFor, RESERVED_PREFIX, safeRelativePath } from "./static-files";
import {
  GENERATED_ICONS,
  googleFontFetcher,
  publicFileCheck,
  renderIcons,
  resolveIcons,
  type GeneratedIconFile,
  type GeneratedIcons,
} from "./favicon";

export type CreateAppOptions = {
  appDir: string;
  config?: JuneConfig;
};

export type JuneApp = {
  fetch(request: Request): Promise<Response>;
  // Import every route module once so defineAction() side effects register
  // before the agent surface (discovery / mcp) is queried.
  warmup(): Promise<void>;
  routePaths(): Promise<string[]>;
  earlyHints(): string[];
  // Shut down what the app started (#317): the agent runtime built for an agent/
  // directory — its pending announcement retries, its in-flight turns, its SQLite
  // handle. Resolves once they finish. A no-op when no runtime was built.
  close(): Promise<void>;
};

// Import a layout file's default export as a layout component (memoized), plus
// its static `segmentBoundary` flag — read from the module export WITHOUT
// rendering the component, which is what lets the server slice the chain for a
// segment-scoped fragment without paying the shell's render cost.
type LoadedLayout = { component: LayoutComponent; boundary: boolean };
const layoutCache = new Map<string, LoadedLayout | null>();
async function loadLayout(file: string): Promise<LoadedLayout | null> {
  const cached = layoutCache.get(file);
  if (cached !== undefined) return cached;
  const mod = (await import(pathToFileURL(file).href)) as {
    default?: LayoutComponent;
    segmentBoundary?: unknown;
  };
  const result: LoadedLayout | null =
    typeof mod.default === "function"
      ? { component: mod.default, boundary: mod.segmentBoundary === true }
      : null;
  layoutCache.set(file, result);
  return result;
}

// The nearest loading.tsx up the segment chain (deepest wins) → the streaming
// Suspense fallback. Memoized like layouts.
const loadingCache = new Map<string, React.ComponentType>();
async function nearestLoading(segments: SegmentMatch[]): Promise<React.ComponentType | undefined> {
  const file = [...segments].reverse().find((s) => s.loading)?.loading;
  if (!file) return undefined;
  const cached = loadingCache.get(file);
  if (cached) return cached;
  const mod = (await import(pathToFileURL(file).href)) as { default?: React.ComponentType };
  if (typeof mod.default !== "function") return undefined;
  loadingCache.set(file, mod.default);
  return mod.default;
}

// The layout chain (root→leaf) plus the segment boundary, via the shared
// resolver (the one place the deepest-wins rule + shell key live, so dev and the
// frozen manifest can't drift).
async function loadChain(
  segments: SegmentMatch[],
): Promise<{ chain: LayoutComponent[]; boundaryIndex: number | null; boundaryKey: string | null }> {
  const items = [];
  for (const seg of segments) {
    if (!seg.layout) continue;
    const L = await loadLayout(seg.layout);
    items.push({ file: seg.layout, entry: L?.component ?? null, boundary: !!L?.boundary });
  }
  const { chain, boundaryIndex, key } = resolveBoundary(items);
  return { chain, boundaryIndex, boundaryKey: key };
}

export function createApp({ appDir: appDirInput, config = {} }: CreateAppOptions): JuneApp {
  // Normalize once: rolldown resolves the client entry against an absolute cwd,
  // so a relative appDir would double the path. Absolute from here on.
  const appDir = resolve(appDirInput);
  // Generated routes (e.g. kura's docs/home/search) live in .june/routes/; buildManifest merges
  // them into the route set (app/ wins). The DEV resolver must do the same — otherwise every
  // generated page 404s under `kura dev` while `kura build` serves it (a dev/build asymmetry).
  // app/ stays the priority/escape-hatch; this is the framework slot, consulted as a fallback.
  const juneRoutesDir = join(dirname(appDir), ".june", "routes");
  const hasJuneRoutes = existsSync(juneRoutesDir);
  // App-root public/ (sibling of app/): verbatim static files served in dev the
  // same way the platform serves them in prod. Copied into dist/assets at build.
  // Resolve to the REAL directory once: if public/ itself is a symlink (e.g.
  // `public -> ..`, a hostile template), path resolution would follow it and
  // escape the app root — refuse to serve then (publicRoot stays null). The build
  // ignores a symlinked public/ too, so this keeps dev/prod parity. Anchoring
  // later reads on the realpath also lets us reject symlinked entries underneath.
  const publicDir = join(dirname(appDir), "public");
  let publicRoot: string | null = null;
  try {
    if (lstatSync(publicDir).isDirectory()) publicRoot = realpathSync(publicDir);
  } catch {
    /* no public/ dir → nothing to serve */
  }
  // Default PNG icons: linked by the document, rendered once on first request
  // (a failed render is retried next time rather than memoized).
  const iconPlan = resolveIcons(config.site ?? {}, publicFileCheck(publicDir));
  let iconsPromise: Promise<GeneratedIcons> | undefined;
  const getIcons = () =>
    (iconsPromise ??= renderIcons({
      site: config.site ?? {},
      fetchFont: googleFontFetcher(join(dirname(appDir), "node_modules", ".cache", "june", "fonts")),
      warn: (msg) => console.warn(msg),
    }).catch((err) => {
      iconsPromise = undefined;
      throw err;
    }));
  const agent = resolveAgent(config.agent);
  const speculation = config.speculation;
  // app/_client.* present → the dev document loads /client.js and we serve it
  // (bundled lazily, memoized). Detected the same way the build freezes it, so
  // dev and built surfaces agree.
  const clientEntry =
    findClientEntry(appDir) ??
    findClientEntry(join(dirname(appDir), ".june", "routes"));
  const cssEntry = findGlobalCss(appDir);
  const docConfig: DocumentConfig = {
    site: config.site ?? {},
    deployOrigin: deployOrigin(config),
    speculationRules: resolveSpeculationRules(speculation ?? undefined),
    speculationDelivery: speculation ? speculation.delivery ?? "inline" : "inline",
    viewTransitions: config.viewTransitions ?? true,
    // Default the baseline reset OFF when the app uses Tailwind (its Preflight is the reset).
    cssReset: config.cssReset ?? !globalCssUsesTailwind(appDir),
    clientRouter: resolveClientRouter(config.clientRouter),
    clientScript: clientEntry ? CLIENT_SCRIPT_URL : null,
    styles: cssEntry ? STYLES_URL : null,
    icons: iconPlan.icons,
  };

  // CSS Modules: glob + transform app/**/*.module.css ONCE (memoized) → the maps
  // (runtime interceptor + client bundle look these up) + the collected sheet.
  let moduleCssPromise: Promise<{ maps: ModuleMaps; css: string | null }> | undefined;
  const getModuleCss = () => (moduleCssPromise ??= buildModuleCss(appDir, dirname(appDir)));

  // Split build: one chunk per island + a shared React chunk, all keyed by file
  // name. The entry is "client.js"; island chunks load on demand. cwd = the app
  // ROOT so rolldown resolves node_modules from the project, like the build does.
  let clientBundle: Promise<ClientChunks> | undefined;
  const serveClient = (): Promise<ClientChunks> =>
    (clientBundle ??= getModuleCss().then(async ({ maps }) => {
      // Regenerate app/_islands.gen.ts (the auto lazy registry) right before
      // bundling, so a freshly added island() module is wired without a restart.
      await generateIslandRegistry(appDir);
      return bundleClientSplit(clientEntry!, dirname(appDir), "development", maps);
    }));

  // app/ routes + generated .june/routes/ (app/ wins on path collision), for sitemap / llms.txt.
  const routePaths = async () => {
    const own = await listRoutes(appDir, { pageConvention: true });
    if (!hasJuneRoutes) return own;
    const seen = new Set(own);
    const gen = (await listRoutes(juneRoutesDir, { pageConvention: true })).filter((p) => !seen.has(p));
    return [...own, ...gen].sort();
  };

  const resources = memoizeResources(config.resources);

  // Build the app-services bag once from process.env (dev's env; stable across the
  // process) and hand the pipeline a memoized provider — the dev twin of the worker
  // binding services from its per-isolate env. The `{ v }` box memoizes even a
  // null/undefined result. Absent config → no provider → currentServices() undefined.
  let servicesCache: { v: unknown } | undefined;
  const services = config.services
    ? () => (servicesCache ??= { v: config.services!.make(process.env) }).v
    : undefined;

  // Boot the opt-in Tier-3 data layer (e.g. `dataLayer: junoDataLayer()`) once:
  // its install() wires the ambient `db` (Juno registers its SQL tagger). Explicit
  // and config-declared — no import-time side-effect, and the framework still never
  // imports the data layer (the user's config does).
  config.dataLayer?.install();

  // The app's not-found.tsx is part of the dev surface too (the build freezes
  // it into the manifest as `notFound`), and importing it is async — so the
  // pipeline is built lazily on first fetch, memoized after.
  let pipelinePromise: Promise<Pipeline> | undefined;
  const getPipeline = (): Promise<Pipeline> => (pipelinePromise ??= buildPipeline());
  // The agent runtime buildPipeline creates, kept so close() can shut it down (#317).
  let agentRuntime: InProcessRuntime | undefined;
  async function buildPipeline(): Promise<Pipeline> {
    // Wire CSS Modules BEFORE any route import: the runtime interceptor must be
    // active so `import "x.module.css"` in a route resolves to the scoped map,
    // and the document must link the collected sheet.
    const { maps, css } = await getModuleCss();
    await registerCssModules(maps);
    if (css !== null) docConfig.moduleStyles = MODULE_STYLES_URL;

    const { notFound } = await resolveNotFound(appDir, "/");
    let notFoundComponent: ComponentType<{ pathname: string }> | undefined;
    if (notFound) {
      const mod = (await import(pathToFileURL(notFound).href)) as { default?: unknown };
      if (typeof mod.default === "function") {
        notFoundComponent = mod.default as ComponentType<{ pathname: string }>;
      }
    }
    let extra: ExtraHandler | undefined;
    const extraFile = findMiddlewareFile(appDir);
    if (extraFile) {
      const mod = (await import(pathToFileURL(extraFile).href)) as { default?: unknown };
      if (typeof mod.default === "function") extra = mod.default as ExtraHandler;
    }

    // Durable agent surface: if enabled and an agent/ directory exists, discover
    // it, build a native runtime + Anthropic model, and mount its chat endpoint +
    // channels. "Drop an agent/ folder and it works"; nothing otherwise.
    let agentSurface: MiddlewareHandler | undefined;
    const agentDir = join(appDir, agent.runtime.dir);
    if (agent.runtime.enabled && existsSync(agentDir)) {
      const def = await discoverAgent(agentDir);
      // dev has no Durable Object — a "durable" backend falls back to native here.
      const backend = agent.runtime.backend === "durable" ? "native" : agent.runtime.backend;
      // instructions live on the def (single source); the runtime injects them
      // into the model per turn via withSystem — no need to bake into anthropic().
      const model = anthropic({ model: def.model });
      // toAgentDef: tools, prompt AND the per-surface policies (#149) from the one
      // definition — channelInstructions was previously dropped on this path (#173).
      // Agent files (docs/rfc-agent-files.md) live in the app's blob resource; an app that
      // declares none gets the local default directory. The memory backend keeps them in
      // memory, like everything else it holds.
      let blobOpened: Promise<JuneBlob> | undefined;
      const files =
        backend === "memory"
          ? memoryFileStore()
          : blobFileStore(() => (blobOpened ??= resources().then(async (r) => r.blob ?? (await localBlob().open()))));
      const rt = await createAgentRuntime({ [def.name]: toAgentDef(def, model) }, { backend, files });
      agentRuntime = rt;
      const mounted = mountAgent(def, rt, { chatPath: agent.runtime.chat.path, channels: agent.runtime.channels });
      agentSurface = (req) => mounted.surface(req);
      await mounted.startAll();
    }
    return createPipeline({
      extra,
      docConfig,
      agent,
      agentSurface,
      i18n: config.i18n,
      routeList: routePaths,
      earlyHints: config.earlyHints,
      resources,
      services,
      notFoundComponent,
      resolve: async (pathname) => {
        const match =
          (await matchRouteTree(appDir, pathname, { pageConvention: true })) ??
          (hasJuneRoutes ? await matchRouteTree(juneRoutesDir, pathname, { pageConvention: true }) : null);
        if (!match) return null;
        const mod = await import(pathToFileURL(match.file).href);
        // Resource route (route.*): the default export is the Response handler.
        if (isResourceFile(match.file)) {
          const handler = (mod as { default?: unknown }).default;
          if (typeof handler !== "function") return null;
          return { handler: handler as ResourceHandler, params: match.params };
        }
        const def = routeFromModule(mod);
        if (!def) return null;
        const { chain, boundaryIndex, boundaryKey } = await loadChain(match.segments);
        return {
          def,
          params: match.params,
          dynamic: match.dynamic,
          chain,
          boundaryIndex,
          boundaryKey,
          loading: await nearestLoading(match.segments),
        } satisfies Resolved;
      },
    });
  }

  function newTrace(): RequestTrace {
    return { id: crypto.randomUUID(), startedAt: performance.now(), events: [] };
  }

  return {
    fetch(request) {
      // Dev serves the global stylesheet (build ships it as a static asset);
      // re-read+processed each hit so edits show on reload, like /client.js.
      if (cssEntry && new URL(request.url).pathname === STYLES_URL) {
        return processCssCached(appDir).then(
          (css) =>
            new Response(css ?? "", {
              headers: { "content-type": "text/css; charset=utf-8" },
            }),
          (err: unknown) => {
            console.error("[june] global.css failed:", err);
            return new Response(`/* global.css failed: ${err instanceof Error ? err.message : String(err)} */\n`, {
              status: 500,
              headers: { "content-type": "text/css; charset=utf-8" },
            });
          },
        );
      }
      // Dev serves the collected CSS-Modules stylesheet (build ships it hashed).
      if (new URL(request.url).pathname === MODULE_STYLES_URL) {
        return getModuleCss().then(
          ({ css }) =>
            new Response(css ?? "", { headers: { "content-type": "text/css; charset=utf-8" } }),
        );
      }
      // Dev serves the islands runtime itself (build ships it as static assets);
      // bundled on first hit, memoized after. Split build → many chunks under
      // /_june/: the entry is /_june/client.js, islands are /_june/<name>.js,
      // loaded on demand by the lazy runtime.
      {
        const pathname = new URL(request.url).pathname;
        if (clientEntry && pathname.startsWith("/_june/") && pathname.endsWith(".js")) {
          const file = pathname.slice("/_june/".length);
          return serveClient().then(
            (chunks) => {
              const code = chunks.get(file);
              if (code === undefined)
                return new Response(`unknown client chunk: ${file}\n`, {
                  status: 404,
                  headers: { "content-type": "text/plain; charset=utf-8" },
                });
              return new Response(code, {
                headers: { "content-type": "text/javascript; charset=utf-8" },
              });
            },
            (err: unknown) => {
            // A rejected bundle must answer, not hang the request (Bun.serve
            // times the handler out) — and must not be memoized, or the error
            // outlives its cause.
            clientBundle = undefined;
            console.error("[june] client bundle failed:", err);
            return new Response(`client bundle failed: ${err instanceof Error ? err.message : String(err)}\n`, {
              status: 500,
              headers: { "content-type": "text/plain; charset=utf-8" },
            });
            },
          );
        }
      }
      // Static files under app-root public/, served verbatim. Mirrors the prod
      // asset layer (Cloudflare ASSETS / Vercel filesystem / Deno withDenoAssets
      // all answer before the pipeline), so a public/ file shadows a same-path
      // route in dev exactly as it does when deployed. Passthrough — no hashing
      // or optimization. GET/HEAD only; a miss falls through to the render core.
      const toPipeline = () => runWithTrace(newTrace(), async () => (await getPipeline()).fetch(request));
      if (publicRoot !== null && (request.method === "GET" || request.method === "HEAD")) {
        const rel = safeRelativePath(new URL(request.url).pathname);
        if (rel !== null && rel.split("/")[0] !== RESERVED_PREFIX) {
          const segments = rel.split("/");
          const file = join(publicRoot, ...segments); // anchor on the REAL public root
          // lstatSync (NOT statSync) gets existence+type+size in one syscall
          // without following a leaf symlink. ENOENT / EACCES → treat as a miss.
          let stat: Stats | undefined;
          try {
            stat = lstatSync(file);
          } catch {
            /* not a readable file → fall through */
          }
          // Serve only a real file whose resolved path is STILL inside publicRoot:
          // realpathSync(file) === file holds iff no path component (leaf OR an
          // intermediate dir) is a symlink. That blocks symlink escapes AND matches
          // the build, which drops every symlinked entry under public/.
          let real: string | null = null;
          if (stat?.isFile()) {
            try {
              real = realpathSync(file);
            } catch {
              /* race: gone between stat and realpath → miss */
            }
          }
          if (real === file) {
            const headers = {
              "content-type": contentTypeFor(rel),
              // Not content-hashed → must revalidate, never immutable.
              "cache-control": "public, max-age=0, must-revalidate",
            };
            // HEAD: existence + size already proven — answer without reading the
            // body (a large asset would otherwise be read and discarded).
            if (request.method === "HEAD") {
              return Promise.resolve(
                new Response(null, { headers: { ...headers, "content-length": String(stat!.size) } }),
              );
            }
            // A file deleted/locked between stat and read (dev editors do atomic
            // save = write-temp + rename) must not crash the request — fall
            // through to the pipeline on a read error, same as any other miss.
            // readFile returns a Buffer (a Uint8Array) — pass it straight through;
            // re-wrapping in new Uint8Array(buf) would copy every byte.
            return readFile(file).then(
              (buf) => new Response(buf, { headers }),
              () => toPipeline(),
            );
          }
        }
      }
      // June's default PNG icons (the app has none of its own): rendered on first
      // request with the same code `june build` writes them with.
      if (iconPlan.generate && (request.method === "GET" || request.method === "HEAD")) {
        const name = new URL(request.url).pathname.slice(1);
        if ((GENERATED_ICONS as readonly string[]).includes(name)) {
          return getIcons().then(
            (icons) =>
              new Response(request.method === "HEAD" ? null : icons[name as GeneratedIconFile], {
                headers: { "content-type": contentTypeFor(name), "cache-control": "public, max-age=0, must-revalidate" },
              }),
            () => toPipeline(),
          );
        }
      }
      return toPipeline();
    },
    async warmup() {
      // What `june build` refuses (same-path files, a segment after an optional
      // or catch-all), dev reports up front — it still serves what it can.
      const problems = routeProblems(
        [await scanRoutes(appDir), hasJuneRoutes ? await scanRoutes(juneRoutesDir) : []],
        dirname(appDir),
      );
      if (problems) console.error(problems);
      const files = await routeFiles(appDir, { pageConvention: true });
      if (hasJuneRoutes) files.push(...(await routeFiles(juneRoutesDir, { pageConvention: true })));
      for (const file of files) {
        await import(pathToFileURL(file).href).catch((err) => {
          console.error(`[june] failed to load route ${file}`, err);
        });
      }
    },
    routePaths,
    earlyHints: () => config.earlyHints ?? [],
    async close() {
      // A pipeline still being built may be about to create the runtime: let it finish
      // (its failure is the fetch's to report, not close()'s).
      await pipelinePromise?.catch(() => {});
      await agentRuntime?.close();
    },
  };
}
