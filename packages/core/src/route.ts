// route() — a single route definition that feeds one `load()` into multiple
// content-negotiated projections.
//
//   export default route({
//     async load(ctx) { return { users: await Users.all() }; },
//     view({ users })  { return <UsersPage users={users} />; },  // HTML / Flight
//     json({ users })  { return { users }; },                    // data API
//     md({ users })    { return renderMd(users); },              // markdown
//   });
//
// The same data, multiple representations, never drifting apart. `view` is the
// React projection (named `view`, not `html`, because the framework decides
// HTML-SSR vs RSC Flight by negotiation). `json` is the plain data API. `md` is
// the agent-facing markdown. Capabilities live at /mcp (defineAction), not as a
// route projection.

import React from "react";

import type { Principal, Session, WaitUntil } from "./context";

// "fragment" is the soft-nav/live-apply transport (Route A): the [data-june-root]
// inner HTML for the SAME url, morphed in on the client. Not an agent surface — a
// client-router transport, signaled by Accept, never a URL suffix.
export type RenderTarget = "view" | "json" | "md" | "fragment";

// An image entry for `/sitemap.xml` (`<image:image>`). Root-relative paths
// resolve against the sitemap's public origin; strings are shorthand for `{ loc }`.
export type SitemapImage = { loc: string };

// Per-route document metadata. Static metadata keeps the streaming shell;
// a FUNCTION (deriving from load() data) forces an eager load — the <head>
// streams first, so dynamic metadata costs the loading-boundary for that
// route. Choose per route.
export type Metadata = {
  title?: string;
  description?: string;
  canonical?: string;
  robots?: string; // e.g. "noindex"
  images?: Array<string | SitemapImage>; // images advertised in /sitemap.xml for static routes
  openGraph?: {
    title?: string;
    description?: string;
    image?: string; // absolute, or root-relative (resolved against site.url)
    imageAlt?: string; // defaults to the og:title
    imageWidth?: number; // 1200 for @junejs/og cards
    imageHeight?: number; // 630 for @junejs/og cards
    type?: string; // "website" | "article" | ...
  };
  twitter?: {
    card?: "summary" | "summary_large_image"; // default: large when there's an image
    creator?: string; // the author's handle, e.g. "@jane"
  };
  // The page's schema.org BreadcrumbList (JSON-LD), emitted on every non-home page.
  // Unset → derived from the URL: the site home, each ancestor path that is itself
  // a page (a route matched with no params — a dynamic match's existence depends on
  // its data, so it is skipped rather than guessed), then this page. `false` → none.
  // An array → the trail after the site home, in order, ending with this page;
  // `path` is root-relative (the deploy basePath is added), e.g. for a product page
  // whose category comes from data: [{ name: "Shoes", path: "/c/shoes" }, …].
  breadcrumb?: false | Array<{ name: string; path: string }>;
  // Which i18n locales this page exists in: its rel="alternate" hreflang links,
  // and its sitemap entry's when this metadata is static. Unset → every locale in
  // the `i18n` table, which is right for a route that renders in all of them. A
  // page whose existence depends on data (a post written in two of eight locales)
  // names the ones it has, so no link points at a 404. An array → only those
  // locales, matched case-insensitively (list the page's own locale too), with
  // `x-default` kept when the default locale is among them. `false` → none.
  // Ignored when the app declares no `i18n`.
  alternates?: false | string[];
};

export type RouteContext<
  TParams extends Record<string, string> = Record<string, string>,
> = {
  request: Request;
  url: URL;
  params: TParams;
  target: RenderTarget;
  // The resolved request locale, set by the host-resolution step BEFORE routing
  // when `i18n` is configured (from the URL's domain/path, else negotiation).
  // Undefined when the app declares no `i18n` — single-locale apps never meet it.
  locale?: string;
  // True when the request is SPECULATIVE (Sec-Purpose: prefetch / prerender):
  // the page may never be seen. Skip side effects — view counters, analytics,
  // rate-limit consumption. (Client-side twin: defer pageviews until
  // !document.prerendering.)
  speculative?: boolean;
  // The authenticated principal, populated by the auth integration off the
  // request (undefined until @junejs/auth is wired). Routes gate on ctx.user;
  // the SAME principal reaches actions via ActionContext.
  //
  // ctx is IDENTITY only — db/kv/blob are NOT here. Data resources are ambient:
  // `import { db } from '@junejs/server'` and use it anywhere, so models/helpers
  // never thread ctx. See @junejs/server's scope.ts (docs/data-layer-boundary.md).
  user?: Principal;
  session?: Session;
  // Schedule request-scoped background work without delaying the response
  // (e.g. telemetry). Bound to Worker ExecutionContext.waitUntil on edge;
  // falls back to a detached non-blocking promise on native hosts.
  waitUntil?: WaitUntil;
};

export type RouteCache = {
  ttl?: number; // seconds; omit for no expiry (tag-invalidated only)
  swr?: number; // extra stale-while-revalidate window, seconds (needs ttl)
  tags?: string[]; // a mutation calling invalidate(tag) drops this route's cache
};

export type RouteDefinition<TData = unknown> = {
  load?: (ctx: RouteContext) => TData | Promise<TData>;
  view?: (data: TData, ctx: RouteContext) => React.ReactNode;
  // A projection function customizes the surface; `false` disables it (404 +
  // dropped from discovery); absent derives the default (.json → loader data,
  // .md → from json).
  json?: ((data: TData, ctx: RouteContext) => unknown | Promise<unknown>) | false;
  md?: ((data: TData, ctx: RouteContext) => string | Promise<string>) | false;
  // Response cache: cache the rendered output of GET requests, keyed by
  // target+URL, dropped by tag invalidation. Uses @junejs/core/cache.
  cache?: RouteCache;
  // `june build` renders this route's projections (html/md/json) to static
  // files served by the Workers assets layer BEFORE the worker runs (0ms).
  // Static routes only; opt-in because it freezes per-request behavior.
  prerender?: boolean;
  // Concrete pathnames to prerender for the static() target — lets a DYNAMIC
  // catch-all route (e.g. docs `[[...slug]]`) emit one HTML file per page.
  // FULL route pathnames relative to the site root, i18n locale prefix already
  // applied, WITHOUT any deploy basePath (the producer owns param + locale
  // expansion). Ignored by every non-static target.
  staticPaths?: string[] | (() => string[] | Promise<string[]>);
  // Document metadata for the view projection (title/description/OG/...).
  metadata?: Metadata | ((data: TData, ctx: RouteContext) => Metadata);
  // How this route appears in /llms.txt. See LlmsEntry. Absent: a static route is
  // listed under "Pages" with its static metadata title/description; a dynamic
  // route (a [param] template an agent can't fetch) is not listed. `false` drops
  // the route from llms.txt.
  llms?: LlmsDeclaration;
};

// One /llms.txt link. llmstxt.org asks for a CURATED file: links grouped under H2
// sections, each with a one-line description, and an "Optional" section for links
// an agent can skip when context is short. June fills this from the routes:
//   • path        the page's pathname. Required for a dynamic route (list each real
//                 page); defaults to the route's own path for a static one. With
//                 i18n it is a route path ("/post"), or one locale's URL of the
//                 page ("/en/post", under that locale's path prefix): linked as
//                 written, and filed in the sitemap under its route path (#412).
//                 So a route path that itself starts with a locale's prefix is
//                 listed by a locale URL ("/en/en"), never bare.
//   • title       link text. Default: the route's static metadata title, else the path.
//   • description one line after the link. Default: static metadata description.
//   • section     the H2 it's grouped under. Default: "Pages".
//   • optional    true → listed under "## Optional" (e.g. blog posts, changelogs).
//   • lastModified when the page's content last changed (a W3C date/datetime string
//                 like "2026-09-27", or a Date) → the page's sitemap <lastmod>.
//                 Absent → no <lastmod>; June never substitutes the build time.
//   • alternates  the i18n locales the page exists in → its sitemap entries, one
//                 <url> per locale URL, and their hreflang links (see
//                 Metadata.alternates, which says the same for the page's
//                 <head>). Absent → a static route's static metadata.alternates;
//                 on a dynamic route, the locales whose URLs its entries list;
//                 else every locale. llms.txt stays single-language, and links
//                 a narrowed page at the first of those URLs (localePageHref).
// The same entries enumerate a dynamic route's pages for /sitemap.xml (at
// runtime the only source: staticPaths stay build-only). So `llms = false`
// keeps a STATIC route in the sitemap, but on a DYNAMIC route drops its pages
// from both llms.txt and the runtime sitemap (a static() build still lists
// them via staticPaths).
// Each link points at the page's markdown projection (<path>.md) unless the route
// disables md, so an agent reads the page, not its HTML.
export type LlmsEntry = {
  path?: string;
  title?: string;
  description?: string;
  section?: string;
  optional?: boolean;
  lastModified?: string | Date;
  alternates?: false | string[];
  images?: Array<string | SitemapImage>;
};
export type LlmsDeclaration =
  | false
  | LlmsEntry
  | LlmsEntry[]
  | (() => LlmsEntry | LlmsEntry[] | Promise<LlmsEntry | LlmsEntry[]>);

const ROUTE_BRAND = Symbol.for("june.route");

export type BrandedRoute<TData = unknown> = RouteDefinition<TData> & {
  [ROUTE_BRAND]: true;
};

export function route<TData>(def: RouteDefinition<TData>): BrandedRoute<TData> {
  return { ...def, [ROUTE_BRAND]: true };
}

export function isRouteDefinition(value: unknown): value is BrandedRoute {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<symbol, unknown>)[ROUTE_BRAND] === true
  );
}

// --- the multi-export page shape ------------------------------------------
// A page.tsx default-exports its view component and configures the other
// surfaces through named exports (loader / json / md / metadata). `Loaded<L>`
// recovers the component's props type from the loader's return — the generated
// `./+types` builds `Route.Data` from it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loaded<L extends (ctx: any) => unknown> = Awaited<ReturnType<L>>;

// CANONICAL: the view receives loader data as PROPS — `view(data)` — keeping it
// the same shape as the other three surfaces (.json = data, md(data),
// metadata(data)). One loader, four projections, each a pure function of data.
//
// ESCAPE HATCH: `useLoaderData()` reads the same data from context, for DEEP
// child components where prop-drilling would hurt (the standard React division:
// props by default, context for cross-cutting depth). The pipeline wraps the
// rendered view in this provider, so any descendant — and a default-export view
// written in the Remix `const data = useLoaderData()` muscle-memory — also works.
// Server-render scope: it reads during SSR; client islands still take props.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const LoaderDataContext = React.createContext<any>(undefined);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useLoaderData<L extends (ctx: any) => unknown = () => unknown>(): Loaded<L> {
  return React.useContext(LoaderDataContext) as Loaded<L>;
}

export type PageModule = {
  default?: React.ComponentType<Record<string, unknown>>;
  loader?: (ctx: RouteContext) => unknown;
  json?: ((data: unknown, ctx: RouteContext) => unknown) | false;
  md?: ((data: unknown, ctx: RouteContext) => string | Promise<string>) | false;
  metadata?: Metadata | ((data: unknown, ctx: RouteContext) => Metadata);
  cache?: RouteCache;
  prerender?: boolean;
  staticPaths?: string[] | (() => string[] | Promise<string[]>);
  llms?: LlmsDeclaration;
};

// Adapt a page module's exports into the internal BrandedRoute the pipeline
// consumes. A legacy route({}) default export passes straight through, so both
// shapes coexist during the migration. Returns null for non-route modules.
export function routeFromModule(mod: unknown): BrandedRoute | null {
  const m = (mod ?? {}) as PageModule;
  if (isRouteDefinition(m.default)) return m.default; // legacy route({})
  const View = typeof m.default === "function" ? m.default : undefined;
  const hasConfig =
    "loader" in m || "json" in m || "md" in m || "metadata" in m || "prerender" in m ||
    "staticPaths" in m || "llms" in m;
  if (!View && !hasConfig) return null;
  return route({
    load: m.loader,
    view: View ? (data: unknown) => React.createElement(View, data as Record<string, unknown>) : undefined,
    json: m.json,
    md: m.md,
    metadata: m.metadata,
    cache: m.cache,
    prerender: m.prerender,
    staticPaths: m.staticPaths,
    llms: m.llms,
  });
}

// The order each requested target degrades through when a projection is absent.
// An agent asking for /users.json on a route with no `json()` still gets the
// view rather than a 406.
// Values are only the DECLARABLE projections (view/json/md) — "fragment" is never
// a route export, so it can't be a fallback target (only a fallback key).
const FALLBACK: Record<RenderTarget, Array<"view" | "json" | "md">> = {
  json: ["json", "view"],
  view: ["view", "json"],
  // `md` is handled specially (auto-derived from json when md() is absent);
  // this entry is only the last-resort fall-through.
  md: ["md", "json", "view"],
  // a fragment is always the view rendered without the document shell; if the
  // client can't get one it degrades to a full view (hard navigation).
  fragment: ["view"],
};

export function resolveProjection(
  def: BrandedRoute,
  requested: RenderTarget,
): RenderTarget {
  return FALLBACK[requested].find((t) => typeof def[t] === "function") ?? "view";
}
