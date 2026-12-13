// The request scope — how `db` / `kv` / `blob` reach code WITHOUT riding on ctx.
//
// ctx is IDENTITY (who is calling: user, session, url, params) — what
// authorization needs. Resources are CAPABILITY (what tools exist). Mixing them
// onto one object forced every model/repo/helper to thread ctx just to touch the
// db (the Express `req.db` anti-pattern). Instead the host pipeline runs each
// request inside a scope holding the opened resources, and `db`/`kv`/`blob` are
// ambient accessors that read it — so domain code never sees the request object:
//
//   import { db } from "@junejs/db";
//   const getUser = (id) => db.get("select * from users where id = ?", [id]);
//
// This package is the ambient data seam. It is EDGE-SAFE (no static `node:*`):
// the async context is AsyncLocalStorage, loaded LAZILY through a non-literal
// specifier so no bundler resolves a static `node:*` import — workerd registers
// worker chunks raw and a static node: import breaks module registration
// (rebuild-plan reminders #1, #4). workerd provides node:async_hooks at runtime
// via nodejs_compat; dev gets it from Bun/Node. The store propagates across
// awaits AND to async work spawned inside runInScope, so a streamed loader still
// sees the db after fetch returns.

import type { Resources, JuneDb, JuneKv, JuneBlob } from "@junejs/core/resources";

// `locals` is generic per-request state for layers built ON TOP of the resources
// (e.g. Juno's batch-loader registry). This package never reads it — it just
// carries it per request so such state is STRUCTURALLY request-scoped and can't be
// stashed on a long-lived handle. Lazily created by requestLocal().
export type RequestScope = {
  resources: Resources;
  locals?: Map<symbol, unknown>;
  // The resolved request locale (set by the host after locale resolution). A
  // request-scope attribute like the design's {locale, tenant, site} — so an
  // opt-in layer (e.g. @junejs/i18n's ambient `t`) reads it WITHOUT the core
  // pipeline depending on that layer. Undefined when no i18n is configured.
  locale?: string;
  // App-defined services bag, seeded by the host at each ISOLATE ENTRY from that
  // isolate's env — the Worker pipeline from the worker env, a Durable Object from
  // its own env (env only exists inside an invocation on workerd, never at module
  // top-level). This is the seam for resources June does NOT model (Vectorize,
  // Workers AI, an app ledger, a signing secret): the app builds it where env lives
  // and reads it ambiently via currentServices(), so a tool needs neither a
  // module-global setter nor `env` on ctx. Opaque here on purpose — @junejs/db
  // never names the app's service shape; the app supplies the type at the read.
  services?: unknown;
  // Host-provided per-request background task hook (e.g. Worker
  // ExecutionContext.waitUntil). Absent on native hosts — `waitUntil()` falls
  // back to `detachedWaitUntil()`.
  waitUntil?: (promise: Promise<unknown>) => void;
};

// The minimal slice of AsyncLocalStorage we use — kept structural so this module
// never statically names the runtime.
type AsyncContext<T> = { getStore(): T | undefined; run<R>(store: T, fn: () => R): R };

let als: AsyncContext<RequestScope> | null = null;
let ensuring: Promise<void> | null = null;

// Load the async-context provider once (idempotent). Awaited by the pipeline
// before the first runInScope. Hosts without async_hooks leave `als` null — then
// runInScope is a pass-through and ambient resources throw the guidance below.
export async function ensureScope(): Promise<void> {
  if (als) return;
  ensuring ??= (async () => {
    try {
      const specifier = "node:async_hooks";
      const mod = (await import(specifier)) as {
        AsyncLocalStorage: new () => AsyncContext<RequestScope>;
      };
      als = new mod.AsyncLocalStorage();
    } catch {
      /* no async_hooks on this host — ambient resources stay unavailable */
    }
  })();
  await ensuring;
}

// Run `fn` (the whole request) with the scope active. The opened resources are
// captured at call time; the store survives this returning, so a streaming
// response that renders later still resolves the same handles.
export function runInScope<T>(scope: RequestScope, fn: () => T): T {
  return als ? als.run(scope, fn) : fn();
}

// Per-request local state for a layer built on top of the resources, keyed by a
// symbol that layer owns. Created once per request and discarded with the scope —
// so the state is structurally request-scoped and unstashable, the property a
// long-lived handle (e.g. a module-scope `juno(db)`) can't give. Throws outside a
// scope, like the ambient resources.
export function requestLocal<T>(key: symbol, make: () => T): T {
  const store = als?.getStore();
  if (!store) {
    throw new Error(
      "June: request-scoped state was used outside a request scope. It is only " +
        "available while a request is being handled (a route loader/view or an action).",
    );
  }
  const locals = (store.locals ??= new Map<symbol, unknown>());
  if (!locals.has(key)) locals.set(key, make());
  return locals.get(key) as T;
}

// ── isolate-scoped state (the sibling of requestLocal) ────────────────────────
//
// `requestLocal` holds state that MUST die with the request. This holds state
// that must OUTLIVE it: a connection pool, a token cache, a compiled index —
// anything expensive whose whole value is being reused across requests.
//
// It exists because June's own architecture makes the naive version wrong. A
// ChannelFactory and the `services` provider are resolved PER REQUEST (a Worker
// has no env at module top-level, so the host must call them inside an
// invocation). Anything they construct — including a `new Map()` cache — is
// therefore rebuilt per request, and an app that "added a 5-minute cache"
// silently never gets a hit. Hoisting to module scope by hand works but has to
// be re-derived by every app, and a hand-rolled module Map also splits in two
// when workspace symlinks give the app and the framework different copies of a
// module. This keys off `globalThis` (the same trick ACTION_REGISTRY uses), so
// one key means one value per isolate however many module instances load.
//
// ⚠ That cross-instance guarantee needs a key with cross-instance identity: a
// STRING, or `Symbol.for("…")` from the global symbol registry. A plain
// `Symbol("…")` is a fresh identity in each module instance, so two copies of
// the module would each make their own value — fine when a single module owns
// the key privately, wrong if sharing is the point.
//
// "Isolate" = the Worker isolate, or the Node/Bun process. Lifetime is the
// host's, not the request's: values are never evicted here, so anything with a
// bound (a TTL cache, an LRU) must bound itself.
//
//   const tokens = isolateLocal("myapp.tokens", () => new Map<string, string>());
//
// Keys are namespaced strings (or symbols) — prefix with your app/package name.
// A key collision returns the FIRST value, so an unprefixed "cache" is a bug
// waiting to happen across packages.
const ISOLATE_LOCALS_KEY = Symbol.for("june.isolateLocals");
const isolateLocals: Map<string | symbol, unknown> = ((
  globalThis as Record<symbol, Map<string | symbol, unknown> | undefined>
)[ISOLATE_LOCALS_KEY] ??= new Map());

export function isolateLocal<T>(key: string | symbol, make: () => T): T {
  if (!isolateLocals.has(key)) isolateLocals.set(key, make());
  return isolateLocals.get(key) as T;
}

// The host sets the resolved locale onto the active scope after it resolves it
// (the scope is opened before routing, so the locale arrives mid-request). A no-op
// outside a scope, like the ambient resources.
export function setRequestLocale(locale: string): void {
  const store = als?.getStore();
  if (store) store.locale = locale;
}

// The current request's resolved locale, or undefined (no scope / no i18n). The
// generic read an opt-in i18n layer's ambient `t` uses — no dependency on i18n here.
export function currentLocale(): string | undefined {
  return als?.getStore()?.locale;
}

// The current isolate's app-defined services bag (see RequestScope.services), or
// undefined outside a scope / when none was seeded. Soft (returns undefined) rather
// than throwing, because services are optional and app-defined: the app wraps this
// in its OWN typed accessor that throws when a specific service it needs is missing.
// @junejs/db stays generic — it carries the bag, never inspects it. A nullish bag
// (unset OR explicitly `null`) normalizes to `undefined` so the `T | undefined`
// return type is sound — a caller guarding only `undefined` can't be handed a null.
export function currentServices<T = unknown>(): T | undefined {
  return (als?.getStore()?.services ?? undefined) as T | undefined;
}

// Native-host fallback for request-scoped background tasks: lets the promise run
// detached without delaying the HTTP response and logs rejections so they don't
// crash the process as unhandled rejections.
export function detachedWaitUntil(promise: Promise<unknown>): void {
  void Promise.resolve(promise).catch((error) => {
    console.error("[june] background waitUntil task rejected:", error);
  });
}

// Schedule a background task tied to the current request scope when the host
// supplies one (e.g. Worker ExecutionContext.waitUntil), or fall back to a
// detached promise on native hosts / outside a scope.
export function waitUntil(promise: Promise<unknown>): void {
  const hostWaitUntil = als?.getStore()?.waitUntil;
  if (hostWaitUntil && hostWaitUntil !== waitUntil) {
    hostWaitUntil(promise);
    return;
  }
  detachedWaitUntil(promise);
}

function pick<K extends keyof Resources>(name: K): NonNullable<Resources[K]> {
  const store = als?.getStore();
  if (!store) {
    throw new Error(
      `June: \`${name}\` was used outside a request scope. Resources are only ` +
        `available while a request is being handled (a route loader/view or an action).`,
    );
  }
  const resource = store.resources[name];
  if (!resource) {
    throw new Error(
      `June: no \`${name}\` resource is declared. Add \`resources: { ${name}: … }\` ` +
        `to june.config.ts (e.g. \`db: sqlite()\`).`,
    );
  }
  return resource as NonNullable<Resources[K]>;
}

// Forward every property access to the CURRENT request's resource handle. Methods
// are bound so `this` stays the real handle. Accessing one with no scope, or with
// the resource undeclared, throws the guidance above instead of a vague TypeError.
function ambient<T extends object>(name: keyof Resources): T {
  return new Proxy({} as T, {
    get(_t, prop) {
      const resource = pick(name) as unknown as Record<string | symbol, unknown>;
      const value = resource[prop];
      return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(resource) : value;
    },
  });
}

// A Tier-3 layer (Juno) registers a tagger so the ambient `db` records the tables
// each RAW query touches — what lets a raw read inside cache() be auto-invalidated
// instead of going silently stale. @junejs/db stays generic: it only CALLS the
// registered fn, never imports it, so the dependency direction stays inward
// (juno → db, never db → juno). Absent (no Juno) → `db` is raw, untagged.
let sqlTagger: ((sql: string) => void) | null = null;
export function registerSqlTagger(tag: (sql: string) => void): void {
  sqlTagger = tag;
}

// The ambient resources. `import { db } from "@junejs/db"` anywhere. `db` is the
// ONE canonical handle (the framework re-exports it); it auto-tags raw query/get/
// run when a tagger is registered, so installing Juno upgrades it in place — no
// second `db` to choose between.
export const db: JuneDb = new Proxy({} as JuneDb, {
  get(_t, prop) {
    const handle = pick("db") as unknown as Record<string | symbol, unknown>;
    const value = handle[prop];
    if (typeof value !== "function") return value;
    const fn = (value as (...a: unknown[]) => unknown).bind(handle);
    if (sqlTagger && (prop === "query" || prop === "get" || prop === "run")) {
      return (sql: string, params?: unknown[]) => (sqlTagger!(sql), fn(sql, params));
    }
    return fn;
  },
});
export const kv: JuneKv = ambient<JuneKv>("kv");
export const blob: JuneBlob = ambient<JuneBlob>("blob");
