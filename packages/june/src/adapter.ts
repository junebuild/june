// Deploy adapters — the seam between June's portable `fetch(Request) → Response`
// build and a deploy target. June's core artifact (createWorker(manifest)) is
// already runtime-portable (the cake demo runs the SAME bundle on Workers AND
// Vercel Edge), so an adapter does PACKAGING + BINDINGS + entry glue, never a
// re-bundle. See docs/adapter-interface-spec.md.
//
// `workers()` is the zero-config default (this file, no import). Other targets
// are explicit `deploy: { adapter: vercel() }` from their own package.
import { existsSync } from "node:fs";
import { cp, copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

import { DEFAULT_TWIN_ROBOTS, type JuneConfig } from "@junejs/core/config";
import { stripJsonc } from "./tsconfig-jsx";

export type AdapterCapabilities = {
  runtime: "edge" | "node" | "serverless" | "native" | "static";
  // SSE/WebSocket → live-RSC push & server-push HMR. The framework degrades
  // features that need it (with a build notice) when false. (Not yet consumed —
  // the foundation for it.)
  persistentConnections: boolean;
  // Who serves prerendered static files: the platform CDN, the server, or none.
  assets: "platform" | "server" | "none";
  // Durable Objects (the per-session agent actor). Only workers() today; the
  // build skips the durable-agent mount (with a notice) when absent.
  durableObjects?: boolean;
};

// What the adapter contributes to the generated worker entry: extra imports and
// the `export default` that wraps the portable pipeline.
export type AdapterEntry = {
  imports: string[];
  wrap(pipelineVar: string): string;
};

// What the app's declared resources need from the platform. Derived from
// config.resources at build time; the adapter turns it into platform bindings
// (workers() → wrangler `d1_databases` etc.). Target-neutral so a future
// vercel()/node() adapter maps the SAME plan to its own provisioning.
export type ResourcePlan = {
  // A declared `db` → a D1 binding named `binding`. The runtime provider
  // (bindWorkerResources) reads env[binding]; keep in sync (default "DB").
  db?: { binding: string; databaseName: string };
  // A durable agent (an app/agent directory on a DO-capable target) → the DO
  // namespace binding createWorker reads (env.AGENT) and the class the
  // generated entry exports. workers() emits durable_objects + the SQLite-class
  // migration from it.
  agent?: { binding: string; className: string };
};

export type AdapterEmitContext = {
  appRoot: string;
  outDir: string;
  hasAssets: boolean;
  linkHeader: string | null;
  config: JuneConfig;
  // Platform bindings the declared resources need (empty object = none).
  plan: ResourcePlan;
  // package.json name (or sanitized dir name) — the fallback worker/app name.
  defaultName: string;
  // Verbatim public/ files (forward-slash paths relative to assets/), already
  // copied into outDir/assets. Adapters that build a separate static tier (vercel)
  // place these there; whole-assets targets (workers/static/deno) ignore it.
  publicFiles?: string[];
  // Extensions (lowercase, no dot: "wasm", "otf") of the binary files the worker bundle
  // imports and leaves external for the platform's bundler to load.
  binaryImports?: string[];
};

export interface JuneAdapter {
  readonly name: string;
  readonly capabilities: AdapterCapabilities;
  // Rolldown export conditions BAKED into the bundle at build time (the target
  // runtime has none). Target-specific: workers → "workerd", vercel → "edge-light".
  // The same portable graph, resolved for the platform's module surface.
  readonly conditions: string[];
  // Packages the adapter REQUIRES to be left unbundled by Rolldown so the
  // target's own bundler (e.g. wrangler) can handle them — WASM loaders,
  // platform-native bindings, etc. Merged with config.build.external at build
  // time; user config can add more but the adapter's own list is always applied.
  readonly buildExternal?: string[];
  // Reject a config this target can't honor, BEFORE the expensive build — e.g.
  // Vercel has no D1, so a declared db fails fast with a clear message instead of
  // a cryptic prerender/runtime error. Optional; default is "accept everything".
  validate?(ctx: { plan: ResourcePlan; config: JuneConfig }): void;
  // Wrap the portable pipeline into the platform's entry source.
  entry(opts: {
    linkHeader: string | null;
    twinRobots?: string | false;
    siteOrigin?: string | null;
    basePath?: string;
    excludeTwins?: string[];
    twinCanonicals?: Record<string, string | null>;
  }): AdapterEntry;
  // Write the deploy structure (config files, asset placement, server entry).
  emit(ctx: AdapterEmitContext): Promise<void>;
}

// Whether an app-owned wrangler config actually BINDS the generated DO class
// under the binding name createWorker reads (env.AGENT) — not merely mentions
// the class (a migrations entry does that too, and a binding under another
// name never reaches the chat route). JSONC is parsed for the real
// durable_objects.bindings entry; TOML is scanned per
// [[durable_objects.bindings]] table with comments stripped, so a
// commented-out binding never counts. The TOML scan covers wrangler's
// canonical table form; an exotic inline-table config may draw a spurious
// (advisory) warning, never a suppressed one. Pure — unit-tested directly.
export function hasDurableBinding(text: string, file: string, binding: string, className: string): boolean {
  if (file.endsWith(".toml")) {
    const lines = stripTomlComments(text).split("\n");
    let inBindings = false;
    let name: string | undefined;
    let cls: string | undefined;
    const matches = () => name === binding && cls === className;
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith("[")) {
        if (inBindings && matches()) return true; // the table that just ended bound it
        inBindings = /^\[\[\s*durable_objects\.bindings\s*\]\]$/.test(t);
        name = cls = undefined;
        continue;
      }
      if (!inBindings) continue;
      const kv = t.match(/^(name|class_name)\s*=\s*"([^"]*)"/);
      if (kv) kv[1] === "name" ? (name = kv[2]) : (cls = kv[2]);
    }
    return inBindings && matches();
  }
  try {
    const parsed = JSON.parse(stripJsonc(text)) as { durable_objects?: { bindings?: { name?: string; class_name?: string }[] } };
    return (parsed.durable_objects?.bindings ?? []).some((b) => b.name === binding && b.class_name === className);
  } catch {
    return text.includes(className); // unparsable — loose fallback, never crash the build
  }
}

// Does an app-owned wrangler config give `.ext` files a loader? Any rule with a glob ending in
// the extension (`**/*.otf`, `**/*.{otf,ttf}`) counts, whatever its type. The warning this
// feeds is advisory, so a glob it can't read may draw a spurious warning, never suppress one;
// comments are stripped first, so a commented-out rule doesn't count. undefined: the JSONC
// couldn't be parsed, so the answer is unknown. Pure — unit-tested.
export function hasLoaderRule(text: string, file: string, ext: string): boolean | undefined {
  const names = (glob: string) => new RegExp(`\\.(${ext}|\\{[^}]*\\b${ext}\\b[^}]*\\})$`, "i").test(glob);
  if (file.endsWith(".toml")) {
    // The globs = [...] arrays of [[rules]] tables, with '#' comments removed.
    const body = stripTomlComments(text);
    let inRules = false;
    for (const line of body.split("\n")) {
      const t = line.trim();
      if (t.startsWith("[")) {
        inRules = /^\[\[\s*rules\s*\]\]$/.test(t);
        continue;
      }
      const globs = inRules ? t.match(/^globs\s*=\s*\[(.*)\]/) : null;
      if (globs && [...globs[1]!.matchAll(/"([^"]*)"/g)].some((m) => names(m[1]!))) return true;
    }
    return false;
  }
  try {
    const parsed = JSON.parse(stripJsonc(text)) as { rules?: { globs?: string[] }[] };
    return (parsed.rules ?? []).some((r) => (r.globs ?? []).some(names));
  } catch {
    return undefined; // unparsable — the caller warns that it couldn't check, never crashes the build
  }
}

// '#' to end of line, unless inside a double-quoted string.
function stripTomlComments(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      let inString = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i - 1] !== "\\") inString = !inString;
        else if (ch === "#" && !inString) return line.slice(0, i);
      }
      return line;
    })
    .join("\n");
}

// The built-in default. Reproduces exactly what build.ts emitted inline:
// withAssets(pipeline) as the entry, and a wrangler.jsonc with the assets
// binding (run_worker_first) + optional custom domain.
export function workers(opts?: { name?: string; domain?: string }): JuneAdapter {
  return {
    name: "workers",
    capabilities: { runtime: "edge", persistentConnections: true, assets: "platform", durableObjects: true },
    conditions: ["source", "workerd", "edge", "import", "default"],
    // workers-og is a workerd-native WASM package: rolldown cannot bundle its
    // .wasm assets (wrangler's own bundler applies the CompiledWasm rule). Mark
    // it external here so user apps never need `build: { external: ["workers-og"] }`.
    buildExternal: ["workers-og"],

    entry({ linkHeader, twinRobots, siteOrigin, basePath, excludeTwins, twinCanonicals }) {
      const extra = [
        twinRobots !== undefined && twinRobots !== DEFAULT_TWIN_ROBOTS
          ? `twinRobots: ${JSON.stringify(twinRobots)}`
          : null,
        siteOrigin ? `siteOrigin: ${JSON.stringify(siteOrigin)}` : null,
        basePath ? `basePath: ${JSON.stringify(basePath)}` : null,
        excludeTwins?.length ? `excludeTwins: ${JSON.stringify(excludeTwins)}` : null,
        twinCanonicals && Object.keys(twinCanonicals).length
          ? `twinCanonicals: ${JSON.stringify(twinCanonicals)}`
          : null,
      ].filter(Boolean);
      const args = [`link: ${JSON.stringify(linkHeader)}`, ...extra].join(", ");
      return {
        imports: [`import { withAssets } from "@junejs/server/worker";`],
        wrap: (pipelineVar) =>
          `export default withAssets(${pipelineVar}, { ${args} });`,
      };
    },

    async emit({ appRoot, outDir, hasAssets, config, plan, defaultName, binaryImports }) {
      // Wrangler loads .wasm by default (CompiledWasm) and has no loader for the other
      // binaries build.ts leaves external, so a font package's .otf failed the deploy with
      // "No loader is configured" (#379). Each one the bundle imports gets a Data rule: the
      // module is the file's bytes, which is what a font or image package's workerd entry
      // expects.
      const dataExts = (binaryImports ?? []).filter((e) => e !== "wasm");
      // An app that manages its own wrangler config wins — don't overwrite it.
      // But a durable agent NEEDS its DO binding: warn when the app-owned config
      // doesn't BIND the generated class under the name createWorker reads
      // (hasDurableBinding above — a migrations-only mention, a binding under
      // another name, or a commented-out table must all still warn), instead of
      // silently shipping a worker whose chat surface 404s.
      const own = ["wrangler.toml", "wrangler.jsonc"].map((f) => join(appRoot, f)).find(existsSync);
      if (own) {
        if (plan.agent) {
          const cls = plan.agent.className;
          const bound = hasDurableBinding(await readFile(own, "utf8"), own, plan.agent.binding, cls);
          if (!bound) {
            const snippet = own.endsWith(".toml")
              ? `[[durable_objects.bindings]]\nname = "${plan.agent.binding}"\nclass_name = "${cls}"\n\n[[migrations]]\ntag = "v1"\nnew_sqlite_classes = ["${cls}"]`
              : `"durable_objects": { "bindings": [{ "name": "${plan.agent.binding}", "class_name": "${cls}" }] },\n"migrations": [{ "tag": "v1", "new_sqlite_classes": ["${cls}"] }]`;
            console.warn(`[june build] durable agent built, but ${basename(own)} doesn't bind it — add:\n${snippet}`);
          }
        }
        const text = dataExts.length ? await readFile(own, "utf8") : "";
        const found = dataExts.map((ext) => [ext, hasLoaderRule(text, own, ext)] as const);
        const unloaded = found.filter(([, has]) => has === false).map(([ext]) => ext);
        const unknown = found.filter(([, has]) => has === undefined).map(([ext]) => ext);
        if (unknown.length) {
          const globs = unknown.map((e) => `"**/*.${e}"`).join(", ");
          console.warn(`[june build] the worker imports ${unknown.map((e) => `.${e}`).join(", ")} files, and ${basename(own)} couldn't be parsed to check for a rule that loads them — make sure it has one, or the deploy fails with "No loader is configured":\n"rules": [{ "type": "Data", "globs": [${globs}], "fallthrough": true }]`);
        }
        if (unloaded.length) {
          const globs = unloaded.map((e) => `"**/*.${e}"`).join(", ");
          const snippet = own.endsWith(".toml")
            ? `[[rules]]\ntype = "Data"\nglobs = [${globs}]\nfallthrough = true`
            : `"rules": [{ "type": "Data", "globs": [${globs}], "fallthrough": true }]`;
          console.warn(`[june build] the worker imports ${unloaded.map((e) => `.${e}`).join(", ")} files, but ${basename(own)} has no rule to load them (the deploy will fail with "No loader is configured") — add:\n${snippet}`);
        }
        return;
      }
      const deployCfg = config.deploy;
      await writeFile(
        join(outDir, "wrangler.jsonc"),
        JSON.stringify(
          {
            name: opts?.name ?? deployCfg?.name ?? defaultName,
            main: "./worker.js",
            compatibility_date: "2025-01-01",
            compatibility_flags: ["nodejs_compat"],
            // run_worker_first: the worker wraps asset serving (withAssets) so
            // prerendered pages still get Link headers + Accept:markdown
            // negotiation. The ASSETS binding lets the worker serve assets.
            ...(hasAssets
              ? { assets: { directory: "./assets", binding: "ASSETS", run_worker_first: true } }
              : {}),
            // A declared `db` resource → a D1 binding. database_id is per-account
            // (run `wrangler d1 create <name>` and paste it); emitted empty so
            // the binding is wired and the one missing value is obvious. With it,
            // the same `sqlite()` declaration runs on D1 at the edge.
            ...(plan.db
              ? {
                  d1_databases: [
                    {
                      binding: plan.db.binding,
                      database_name: plan.db.databaseName,
                      database_id: "",
                    },
                  ],
                }
              : {}),
            // The durable agent: one SQLite-backed DO class = the per-session
            // AgentSession actor (its ctx.storage.sql is the durable loop's
            // synchronous store). The binding name is what createWorker reads.
            ...(plan.agent
              ? {
                  durable_objects: { bindings: [{ name: plan.agent.binding, class_name: plan.agent.className }] },
                  migrations: [{ tag: "v1", new_sqlite_classes: [plan.agent.className] }],
                }
              : {}),
            // Binary files the bundle imports that wrangler has no default loader for.
            // fallthrough: without it wrangler drops its own default Data rule (**/*.bin).
            ...(dataExts.length ? { rules: [{ type: "Data", globs: dataExts.map((e) => `**/*.${e}`), fallthrough: true }] } : {}),
            // config deploy.domain → a Workers custom domain; without it the
            // regenerated file would silently drop a hand-attached domain.
            ...(opts?.domain ?? deployCfg?.domain
              ? { routes: [{ pattern: opts?.domain ?? deployCfg?.domain, custom_domain: true }] }
              : {}),
          },
          null,
          2,
        ) + "\n",
      );
    },
  };
}

// Vercel target — emits the Build Output API v3 tree (.vercel/output/). June's
// worker is already a Web-standard fetch handler, so this is packaging, not a
// re-bundle: the same portable graph (built with edge-light conditions, so
// react-dom resolves to server.edge.js) packaged for the platform.
//
// Default runtime is "node" — a Vercel Function on Fluid compute. Vercel
// deprecated the Edge Functions *product* and officially recommends the Node
// runtime for performance + reliability, and Fluid compute (in-function
// concurrency) closed the cold-start gap edge used to win on. Node also lifts
// edge's limits (no 1–4MB code cap, full API). `vercel({ runtime: "edge" })` still
// emits an Edge Function for latency-critical global cases — the runtime is not
// removed, just discouraged. BOTH run the SAME bundle; only the .func packaging
// (.vc-config.json + the export shape) differs.
//
// db: turso() works (libsql over HTTPS — the build bundles the web client, the
// request opens it from env → ambient `import { db }`). sqlite()/d1() are
// Cloudflare-only (a D1 binding); validate() rejects them with that guidance.
//
// Routing: only the hashed framework assets (/_june/*) are served statically by
// the CDN (their exact-path URLs match June's scheme); every page + projection
// (.md/.json/mcp/llms.txt) renders through the one function, so the dual-audience
// surface is identical to Workers.
const VERCEL_FUNCTION = "__june"; // → /__june, the catch-all SSR function

export function vercel(opts?: { runtime?: "node" | "edge"; regions?: string[] }): JuneAdapter {
  const isEdge = (opts?.runtime ?? "node") === "edge";
  return {
    name: "vercel",
    capabilities: {
      // Node on Fluid holds streamed/SSE connections; the edge variant keeps the
      // conservative flag it shipped with.
      runtime: isEdge ? "edge" : "node",
      persistentConnections: !isEdge,
      assets: "platform",
    },
    // The bundle is identical for both runtimes. NO "worker"/"browser": react-dom's
    // ./server exports map "worker" → the BROWSER SSR build (server.browser.js),
    // listed BEFORE "edge-light", so requesting "worker" pulls the wrong renderer.
    // "edge-light" → server.edge.js, which uses Web Streams (renderToReadableStream)
    // and runs on workerd AND Node alike. Mirrors workers()'s shape.
    conditions: ["source", "edge-light", "edge", "import", "default"],

    validate({ config }) {
      // turso() is libsql over HTTPS — it runs on Vercel (the build bundles the web
      // client; the request opens it from env → ambient `import { db }`). sqlite()/
      // d1() need a D1 binding, which is Cloudflare-only.
      const kind = config.resources?.db?.kind;
      if (kind && kind !== "turso") {
        throw new Error(
          `vercel(): the '${kind}' db isn't supported on Vercel (D1 is Cloudflare-only).\n` +
            "  Use turso() (libsql over HTTPS) for a Vercel db, or deploy to Workers.",
        );
      }
    },

    entry() {
      // No withAssets: the CDN serves /_june/*; this function renders everything
      // else. Resources arrive via process.env (Vercel injects env vars); there
      // are no platform bindings. The Node runtime captures the `fetch` Web
      // Standard export (an object with a fetch method); the Edge runtime takes a
      // bare default function. Same pipeline call either way.
      const env = `const __env = typeof process !== "undefined" && process.env ? process.env : {};\n`;
      return {
        imports: [],
        wrap: (pipelineVar) =>
          isEdge
            ? env + `export default (request) => ${pipelineVar}.fetch(request, __env);`
            : env + `export default { fetch: (request) => ${pipelineVar}.fetch(request, __env) };`,
      };
    },

    async emit({ appRoot, outDir, hasAssets, publicFiles }) {
      const out = join(appRoot, ".vercel", "output");
      const fnDir = join(out, "functions", `${VERCEL_FUNCTION}.func`);
      await rm(out, { recursive: true, force: true }); // clean — no stale outputs
      await mkdir(fnDir, { recursive: true });

      // the edge function = June's portable worker bundle. Rolldown code-splits
      // (worker.js imports ./cache-*.js, ./instrumentation-*.js, …), so copy EVERY
      // top-level .js — the chunks must sit beside the entry or Vercel rejects the
      // function ("referencing unsupported modules"). assets/ is handled below.
      const jsFiles = (await readdir(outDir)).filter((f) => f.endsWith(".js"));
      for (const f of jsFiles) await copyFile(join(outDir, f), join(fnDir, f));

      const regions = opts?.regions ? { regions: opts.regions } : {};
      const vcConfig = isEdge
        ? { runtime: "edge", entrypoint: "worker.js", ...regions }
        : {
            // A Vercel Function on Fluid compute. handler = the ESM bundle entry;
            // launcherType Nodejs invokes its default `fetch` export.
            // supportsResponseStreaming is REQUIRED or a streamed Response (our SSE
            // live feed, streamed SSR) is buffered instead of flushed.
            runtime: "nodejs22.x",
            handler: "worker.js",
            launcherType: "Nodejs",
            supportsResponseStreaming: true,
            ...regions,
          };
      await writeFile(join(fnDir, ".vc-config.json"), JSON.stringify(vcConfig, null, 2) + "\n");
      // The bundle is ESM (worker.js + ./chunk-*.js all use `export`/`import`).
      // The Node runtime loads the .func as CommonJS by default, so mark the whole
      // function dir as ESM. (The edge runtime always treats sources as ESM.)
      if (!isEdge) {
        await writeFile(join(fnDir, "package.json"), JSON.stringify({ type: "module" }, null, 2) + "\n");
      }

      // static: the hashed framework assets under /_june/ (exact-path URLs)...
      if (hasAssets) {
        const src = join(outDir, "assets", "_june");
        if (existsSync(src)) await cp(src, join(out, "static", "_june"), { recursive: true });
      }
      // ...plus verbatim public/ files, served by the `filesystem` route handle
      // below. Only these — prerendered page HTML stays on the SSR function.
      for (const rel of publicFiles ?? []) {
        const from = join(outDir, "assets", rel);
        if (!existsSync(from)) continue;
        const to = join(out, "static", rel);
        await mkdir(dirname(to), { recursive: true });
        await copyFile(from, to);
      }

      await writeFile(
        join(out, "config.json"),
        JSON.stringify(
          {
            version: 3,
            routes: [
              {
                src: "^/_june/(.*)$",
                headers: { "cache-control": "public, max-age=31536000, immutable" },
                continue: true,
              },
              { handle: "filesystem" }, // serve any static file by exact path
              { src: "^/.*$", dest: `/${VERCEL_FUNCTION}` }, // everything else → SSR
            ],
          },
          null,
          2,
        ) + "\n",
      );
    },
  };
}

// Deno Deploy target. The SAME portable bundle as workers/vercel (edge-light →
// react-dom server.edge.js, which Deno's web-standard runtime runs); the entry
// wraps the pipeline in `Deno.serve(withDenoAssets(...))`. Deno Deploy has no CDN,
// so the handler serves /_june/* from the co-located assets/ dir itself (like
// vercel()'s split, but in-process). `june build` produces dist/{worker.js,assets}
// and `deployctl deploy` ships the dir — no Build Output tree to construct.
//
// db: turso() works (libsql over HTTPS, env-driven). sqlite()/d1() are
// Cloudflare-only; validate() rejects them.
export function deno(opts?: { org?: string; app?: string }): JuneAdapter {
  return {
    name: "deno",
    capabilities: { runtime: "edge", persistentConnections: true, assets: "server" },
    // "deno" first (a dep may ship a Deno-specific build); else edge-light →
    // server.edge.js (Web Streams + fetch, which Deno has).
    conditions: ["source", "deno", "edge-light", "edge", "import", "default"],

    validate({ config }) {
      const kind = config.resources?.db?.kind;
      if (kind && kind !== "turso") {
        throw new Error(
          `deno(): the '${kind}' db isn't supported on Deno Deploy (D1 is Cloudflare-only).\n` +
            "  Use turso() (libsql over HTTPS) for a Deno db, or deploy to Workers.",
        );
      }
    },

    entry() {
      // The `export default { fetch }` Web Standard export — what `deno serve` (and
      // Deno Deploy's runtime) invokes, and the same shape vercel()'s Node runtime
      // uses. (A top-level `Deno.serve()` only works under `deno run`, not the
      // platform.) No env glue: withDenoAssets reads Deno.env itself.
      return {
        imports: [`import { withDenoAssets } from "@junejs/server/worker";`],
        wrap: (pipelineVar) => `export default { fetch: withDenoAssets(${pipelineVar}) };`,
      };
    },

    async emit({ outDir }) {
      // The bundle (worker.js + chunks) and assets/ already sit in outDir. The
      // deno.json declares the Deno Deploy target (org/app) + the runtime block.
      // `type: "dynamic"` is REQUIRED — it's the tag that tells EA "run this
      // entrypoint as a server" (the `{ fetch }` export `deno serve` runs). Omit
      // it and EA falls back to framework auto-detection ("internally optimized"),
      // finds nothing, and the revision dies with "No runtime entrypoint provided".
      // (The other arm is `type: "static"` + cwd/spa for a prebuilt SPA.) Source
      // config takes precedence over the dashboard, so the deploy is reproducible.
      // org/app come from deno({ org, app }) — without them, `deno deploy` prompts.
      await writeFile(
        join(outDir, "deno.json"),
        JSON.stringify(
          {
            deploy: {
              ...(opts?.org ? { org: opts.org } : {}),
              ...(opts?.app ? { app: opts.app } : {}),
              runtime: { type: "dynamic", entrypoint: "worker.js" },
            },
          },
          null,
          2,
        ) + "\n",
      );
    },
  };
}

// Static-site target (GitHub Pages, S3, any dumb file host). NO server runs: `june
// build` prerenders EVERY page + projection to disk (build.ts's static branch keys
// off capabilities.runtime === "static" — it prerenders all non-dynamic routes and
// any dynamic route that exports `staticPaths`, writing <stem>/index.html so clean
// URLs resolve without a rewrite server). The emitted worker.js is NOT deployed; it
// exists only so the in-process prerender (createWorker(manifest)) renders through
// the SAME graph as the other targets. `basePath` is the deploy subpath (e.g.
// "/openab/docs" for a GitHub Pages project site) — the document prefixes its asset
// URLs with it. emit() finalizes the publishable tree: dist/static/ = the prerendered
// files + a .nojekyll (GitHub Pages runs Jekyll, which strips _june/ otherwise).
//
// The deploy subpath is JuneConfig.basePath (the single source of truth — the
// document freezes it to prefix asset URLs); this adapter needs no options.
// (`static` is a reserved word, so the export is `staticSite`; the target NAME is
// "static".) db/kv/blob resources can't work without a server — validate() rejects them.
export function staticSite(): JuneAdapter {
  return {
    name: "static",
    capabilities: { runtime: "static", persistentConnections: false, assets: "none" },
    // edge-light → react-dom resolves to server.edge.js (Web Streams), which the
    // build host (Bun/Node) runs during prerender — the same choice as vercel()/deno().
    conditions: ["source", "edge-light", "edge", "import", "default"],
    // Defensive: if an OG/image route ever slips into a static build, keep the WASM
    // renderer external so the bundle still builds (Kura drops the OG route on static).
    buildExternal: ["workers-og"],

    validate({ config }) {
      const kind = config.resources?.db?.kind;
      if (kind) {
        throw new Error(
          `static(): a '${kind}' db needs a server — a static site has no runtime.\n` +
            "  Drop the db resource, or deploy to workers()/vercel()/deno().",
        );
      }
    },

    entry() {
      // worker.js is never deployed on static; this wrap only keeps the emitted
      // bundle a valid module (the in-process prerender imports the manifest, not this).
      return {
        imports: [],
        wrap: (pipelineVar) => `export default { fetch: (request) => ${pipelineVar}.fetch(request) };`,
      };
    },

    async emit({ outDir }) {
      // Prerender (build.ts static branch) has already written the full site tree
      // into outDir/assets: page HTML as <stem>/index.html, flat .md/.json, _june/
      // hashed assets, favicon.svg, and 404.html. Publish it as a clean, separately
      // named dir so `dist/` can still hold worker.js + chunks (needed for prerender
      // + byte-parity) while `dist/static/` is the self-contained publishable tree.
      const src = join(outDir, "assets");
      const site = join(outDir, "static");
      await rm(site, { recursive: true, force: true });
      await cp(src, site, { recursive: true });
      // GitHub Pages runs Jekyll, which strips leading-underscore dirs (_june/ → the
      // CSS + client JS 404). .nojekyll disables that. Harmless on every other host.
      await writeFile(join(site, ".nojekyll"), "");
    },
  };
}
