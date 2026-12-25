# Changelog

All notable changes to June are recorded in this file, newest first.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Since 0.2.0
every published package shares one version, so one entry covers them all. June is pre-1.0: a
minor or patch release may include a breaking change, and an entry says so under **Changed**
or **Removed**, with how to migrate (see the
[stability policy](apps/june.build/content/docs/stability.md)).

This file says what matters to someone upgrading. Each package's own `CHANGELOG.md` is
generated from changesets and lists every change. A release with a limitation worth knowing
before you upgrade lists it under **Known limitations**.

## [Unreleased]

## [0.2.13] - 2026-12-25

June can now redirect readers to the URL for their preferred language. No migration
is needed. This release includes the fixes prepared for 0.2.12, which never shipped on npm.

### Added

- Set `i18n.redirectUnownedPaths: true` to temporarily redirect GET and HEAD page
  requests when the URL does not select a locale. For example, with every locale
  prefixed, a German preference sends `/about.md?q=1` to `/de/about.md?q=1` with a
  302. June preserves the query and projection and respects statically declared
  page locales. By default, June still renders in place. URLs that already select
  a locale and static exports are unchanged (#423, #450).

### Fixed

- Pages that negotiate a language now send `Cache-Control: private, no-store` and
  vary by `Accept`, `Accept-Language` and `Cookie`, preventing shared caches from
  serving one reader's language to another (#448).
- HTML, Markdown and JSON use the negotiated locale's HTML URL as the default
  canonical when it resolves to the same page in that locale. Explicit canonical
  overrides still take precedence (#448).

### Known limitations

- Redirects use static metadata and inline `llms` entries. If a loader alone knows
  which translations exist, the destination can still return 404 (#450).

## [0.2.11] - 2026-12-13

Request-scoped `waitUntil` for loaders and actions, and proper WebMCP error surfacing. No
migration is needed.

### Added

- `@junejs/core`, `@junejs/db`, and `@junejs/server` now expose an optional request-scoped
  `ctx.waitUntil` hook on `RouteContext` (page loaders, streaming routes, and resource
  routes) and `ActionContext` (`/api/<id>` and `/mcp` `defineAction` handlers), along with
  an ambient `waitUntil(promise)` helper from `@junejs/db` / `@junejs/server`. On Cloudflare
  Workers, `createWorker` binds to each invocation's `ExecutionContext.waitUntil` without
  exposing `env` or raw bindings; on native hosts (Node/Bun, `june dev`), it falls back to
  a detached non-blocking promise whose rejections are logged (#442, #443).

### Fixed

- `@junejs/core` (`WEBMCP_SCRIPT`) now validates the JSON-RPC `2.0` envelope and response
  `id` and rejects `execute()` with an `Error` carrying the JSON-RPC `code`, `message`,
  `data`, and HTTP `status` on protocol errors, HTTP failures, or malformed responses —
  instead of silently resolving to `undefined` while preserving successful `result` payloads
  and `result.isError` tool-execution errors (#441, #443).

## [0.2.10] - 2026-12-10

Absolute URLs in `<link rel="alternate" hreflang>` tags. No migration is needed.

### Fixed

- `@junejs/core` (`Document`) now resolves same-origin `<link rel="alternate" hreflang>` tags
  to fully-qualified absolute URLs when a public origin is available (`site.url`, deploy
  domain, or live request origin), including any deploy `basePath` — matching `/sitemap.xml`
  and satisfying Google Search Central's hreflang guidelines and Lighthouse's `hreflang`
  audit. Cross-origin locale domain URLs pass through unchanged, and same-origin links fall
  back to root-relative paths when no public origin is known (#437, #438).

## [0.2.9] - 2026-12-10

SEO headers and edge-cache safety for `.md`/`.json` twins, multimodal rich-preview defaults,
and optional peer declarations in `@junejs/og`. No migration is needed.

### Added

- `.md` and `.json` page twins now emit `X-Robots-Tag: noindex, follow` (configurable or
  disableable via `agent.twinRobots`) and an RFC 6596 `Link: <...>; rel="canonical"` header
  pointing at the canonical HTML URL across both the core render pipeline and Cloudflare
  Workers prerendered assets (`withAssets`), preserving per-route `metadata.canonical` and
  `noindex` overrides (#431, #434).
- Indexable HTML pages now emit `<meta name="robots" content="max-image-preview:large">` by
  default for rich previews in Google Search and AI Overviews, configurable or disableable via
  `site.robots` (`false` to omit) and overridden by per-route `metadata.robots` (#431, #434).
- `/sitemap.xml` now supports optional `<image:image>` entries via `images` on static route
  `metadata` and dynamic `llms` entries, emitting the `xmlns:image` namespace only when images
  are declared (#431, #434).
- Added a `README.md` to `@junejs/og` documenting its exports and Node.js / Bun installation
  (#432, #433).

### Changed

- `Accept`-negotiated non-HTML projections (`text/markdown`, `application/json`, and
  client-router fragments — including negotiated 404s) served at clean HTML URLs now carry
  `Cache-Control: private, no-store` so edge caches that ignore `Vary: Accept` (such as
  Cloudflare Free/Pro) never cache machine responses under the HTML URL; explicit `.md` and
  `.json` twin URLs remain cacheable (#431, #434).

### Fixed

- `@junejs/og` now declares `satori` (`^0.64.3`) and `@resvg/resvg-js` (`^2.6.2`) as optional
  `peerDependencies` (`peerDependenciesMeta.*.optional: true`) so Node.js and Bun consumers
  get peer resolution without pulling native dependencies into Workers or Edge builds (#432,
  #433).

## [0.2.8] - 2026-12-09

Bun 1.4.5 compatibility in `@junejs/cli` and a repo toolchain upgrade. No migration is needed.

### Fixed

- `@junejs/cli` now handles numeric `Subprocess.signalCode` values returned under Bun 1.4.5
  when computing the `128 + signal` exit status for external commands (#428).

### Changed

- Upgraded the repository toolchain to Bun `1.4.5` (`packageManager`, `nix/bun.json`,
  `@types/bun`), switched `typecheck` scripts to native `bun check`, and updated `tsdown`
  to `0.23.9` (#428).

## [0.2.7] - 2026-12-04

One change to the `i18n` sitemap on a server. No migration is needed.

### Changed

- With `i18n` and no locale owning the bare path (a `path` on every locale,
  `prefixDefaultLocale`, or a default locale on another domain), a server's `/sitemap.xml`
  no longer lists a page's bare path (`/about`) beside its locale URLs (`/en/about`,
  `/de/about`). That path negotiates a language, so it is several pages at one URL, a
  second canonical for the default locale's page, and not among its own `hreflang` links.
  A `static()` build already left it out. A page with `alternates: false` in such a table
  is listed at each locale's URL. The bare path stays only on a host where no locale
  lives, where it is the page's one URL. Nothing changes with an unprefixed default
  locale (#425).

### Known limitations

- The bare path itself still answers in such a table, negotiating a language in place
  without naming `Accept-Language` or `Cookie` in `Vary` (#423). Link and cache the locale
  URLs.
- A `static()` build with every locale under a path prefix links pages from `llms.txt` at
  bare paths (`/about.md`) it wrote no file for (#422).

## [0.2.6] - 2026-12-03

With `i18n`, the sitemap submits every locale's URL of a page. No migration is needed.

### Added

- `@junejs/core/i18n` exports `localePageHrefs`: every URL a page has on a host, one per
  locale it exists in (#417).

### Fixed

- With `i18n`, `/sitemap.xml` listed one `<url>` per page, so only one locale's URL of the
  page was a `<loc>` and the others were in the file only as its `hreflang` alternates. A
  page is now one `<url>` per locale URL, each with the same `hreflang` links, the form
  Google documents for localized pages. A locale on its own domain is linked but is not a
  `<loc>`: that domain serves its own sitemap. On a server nothing is removed, and the
  sitemap gets longer by about one entry per page per locale (#417).
- A `static()` build with every locale under a path prefix listed a page's bare path
  (`/about`) in `sitemap.xml`, where the build writes no file. It lists the locale URLs
  (`/en/about`, `/de/about`), which are the files that exist. A dynamic route's page is
  listed at the locale URLs its `staticPaths` prerendered and no others (#417).
- A route whose own path is a locale's prefix (the route `/en` beside a locale at `/en`)
  was listed at that bare path, which is the locale's home page. It is listed at its
  locale URLs, `/en/en` and `/de/en` (#417).

### Known limitations

- In a `static()` build, the `hreflang` links of a dynamic route's page name every locale
  the page is in, as its `<head>` does, so one can point at a locale URL `staticPaths` did
  not prerender. Set `alternates` on the page's `llms` entry to the locales it was built in.
- The sitemap is one file. A site past the protocol's 50,000 URLs per file, which a page
  count times a locale count reaches sooner, is not split into several.

## [0.2.5] - 2026-12-03

One behaviour change in `i18n` routing.

### Changed

- **A bare path always serves an unprefixed default locale.** With
  `{ defaultLocale: "en", locales: { en: {}, de: { path: "/de" } } }`, `/about` is the
  English page for every reader and `/de/about` the German one. A bare path no longer picks
  a language from the `june-locale` cookie or `Accept-Language` (#415).

  Nothing changes where the default locale has a prefix: with `prefixDefaultLocale: true`,
  or a `path` on every locale, a bare path is still no locale's URL and negotiates as
  before. If you relied on `/` picking the reader's language while the default locale sat
  at `/`, move to that setup, or redirect in `app/_middleware`. Redirect only a visit that
  starts outside your site (`Sec-Fetch-Site` is not `same-origin`), or a reader who clicks
  your "English" link is sent straight back.
- `matchPinnedLocale` returns the default locale for such a path, where it returned `null`.
  The `resolveLocale` hook is no longer called for it.

### Fixed

- A page that exists only in an unprefixed default locale answered 404 to a reader whose
  browser asked for another configured language, at the address `sitemap.xml`, `llms.txt`
  and the page's own `hreflang` link published for it (#412, #415).
- A bare path under an unprefixed default locale answered in different languages without a
  `Vary` header naming why, so a cache keyed by URL could hand one reader's language to
  the next.
- The dev server and the worker serve the same page at a bare path as a `static()` build,
  which already wrote it as the default locale.

### Known limitations

- With every locale under a path prefix, a bare path still negotiates a language in place,
  and its response does not name `Accept-Language` or `Cookie` in `Vary`. Link and cache
  the locale URLs (`/en/about`), which each have one language.
- `sitemap.xml` and `llms.txt` fetched from a locale's own domain cannot name pages on the
  default origin, and per-locale entry paths are not recognised there. Sites on a single
  domain are not affected.

## [0.2.4] - 2026-12-03

One `llms` export leaves both `/sitemap.xml` and `/llms.txt` correct for a page that exists
in only some `i18n` locales.

### Added

- An `llms` entry `path` under a locale's prefix is that locale's URL of the page, so a
  dynamic route can list a page once per locale. `llms.txt` links each entry as written, and
  a locale's home (`path: "/ja"`) as `/ja/index.md`. The sitemap lists one page under its
  route path, with `hreflang` links for the locales the entries listed, or for the entry's
  `alternates` when set (#412, #413).

  ```ts
  // one entry per page: say which locales it is in
  export const llms = () =>
    posts.map((p) => ({ path: `/blog/${p.slug}`, alternates: p.locales }));

  // or one entry per locale: each path is that locale's URL
  export const llms = () =>
    posts.flatMap((p) =>
      p.locales.map((l) => ({ path: `/${l.toLowerCase()}/blog/${p.slug}`, title: p.title[l] })),
    );
  ```

### Changed

- A page whose own path starts with a locale's prefix (the slug `en` beside a locale at
  `/en`) reads as that locale's home when an `llms` entry lists it bare. List it by a locale
  URL instead: `path: "/en/en"`. A static route with no `llms` export is not affected.
- A narrowed page's sitemap `<loc>` prefers its own host. With `en` at `/`, `de` at `/de`
  and `fr` on `example.fr`, a page with `alternates: ["fr", "de"]` gets
  `<loc>https://example.com/de/page</loc>` in `example.com`'s sitemap, where it got the
  `example.fr` URL that crawlers skip (#413).

### Fixed

- With every locale under a path prefix, `llms.txt` linked a page that narrowed its locales
  at its bare path, which answered 404 to a reader whose language the page isn't in. It is
  linked at the URL the sitemap's `<loc>` names: `alternates: ["zh-TW"]` with
  `path: "/post"` is `/zh-tw/post.md` (#412, #413).
- Listing a page once per locale put a doubly prefixed URL in the sitemap
  (`/zh-tw/en/post`) (#412).

### Known limitations

- With an unprefixed default locale, a page narrowed to that locale answered 404 at its bare
  path for a reader who asked for another configured language. Fixed in 0.2.5.
- `sitemap.xml` and `llms.txt` fetched from a locale's own domain cannot name pages on the
  default origin, and per-locale entry paths are not recognised there.

## [0.2.3] - 2026-12-03

### Added

- `metadata.alternates` names the `i18n` locales a page exists in, so its `hreflang` links
  stop pointing at pages that answer 404. Unset keeps every locale. An array keeps only
  those locales: names match the `i18n` table case-insensitively, and `x-default` stays
  only when the default locale is listed. `false` emits no `hreflang` links (#406, #407).

  ```ts
  export const metadata = ({ entry }: Loaded<typeof loader>) => ({
    title: entry.title,
    alternates: entry.locales, // e.g. ["zh-TW", "ja"]
  });
  ```
- The sitemap follows the same field: a static route's static `metadata.alternates`, or
  `alternates` on the `llms` entry that lists a dynamic page. A narrowed entry's `<loc>` is
  always a URL the page listed (#407).

### Changed

- The optional `react-server-dom-webpack` peer of `@junejs/server` is `19.3.1`, the release
  that pairs with React 19.3.1. An app that installs it itself should move it to `19.3.1`,
  with `react` and `react-dom` 19.3.1 or later. The `react` and `react-dom` peer ranges
  stay `^19.2.0` (#411).
- `@junejs/server` depends on `@momiji-rs/sparkdown` `^0.1.0` and `oxc-parser` `^0.161.0`.
  Content renders the same (#411).

### Known limitations

- On a site whose locales span more than one domain, a narrowed sitemap entry could get a
  `<loc>` on another domain while the page had a URL on the sitemap's own host. Fixed in
  0.2.4.

## [0.2.2] - 2026-10-19

### Added

- Right-to-left PDFs. Text direction follows Unicode's bidi rules. The document direction
  comes from `lang`, or without one from the first strong character. Each block (paragraph,
  heading, table cell, list) picks its own direction like HTML's `dir="auto"`, and a leading
  U+200F forces right to left (#394, #396).
- `createNativeRuntime(agents, path, { open })` opens the sessions file through your
  function: a per-tenant encrypted store, or another SQLite driver. The runtime still owns
  the handle (#402).
- `@junejs/server/agent-native` exports `fromPrepare()`, which adapts `node:sqlite` and
  `better-sqlite3`-shaped drivers, plus the `SyncSqlite`, `SyncStatement` and
  `PreparedSqlite` types (#402).

## [0.2.1] - 2026-10-14

### Added

- `unbundled` entries in `@junejs/pdf-typst-wasm` and `@junejs/pdf-font-noto-sans-tc` keep
  the 29 MiB engine and about 11 MiB of fonts out of a `bun build --compile` binary until
  the first render: 59.4 MiB against 99.8 MiB with the default entries. Every file is
  checked against its size and SHA-256 before use, and `renderer.egress` declares the hosts
  it may fetch from (#388).
- `@junejs/server/assets`: `assetCache({ dir })` is a ready loader for those entries. It
  downloads each file once into a directory you own, takes your own mirror via `urls`, and
  runs `offline: true` from pre-seeded files (#390).
- `@junejs/pdf-font-noto-sans-sc`, `-jp` and `-kr`: Simplified Chinese, Japanese and Korean
  PDFs with no network call, in the same shape as `-tc` (#393).

### Fixed

- `june build` for Workers writes a `Data` rule into the generated `wrangler.jsonc` for the
  font and image files the bundle imports, so a worker using a font package no longer fails
  `wrangler deploy` with `No loader is configured for ".otf" files`. A hand-written wrangler
  config is left alone, with a warning that prints the rule to add (#384).

## [0.2.0] - 2026-10-14

The first release out of the `dev` prereleases, and the first where every published package
shares one version: `@junejs/core`, `server`, `cli`, `db`, `juno`, `i18n`, `og`, `pdf`,
`pdf-typst-wasm`, `pdf-font-noto-sans-tc` and `create-june` are all 0.2.0, and move together
through 0.2.x. Each package's `CHANGELOG.md` has the full list of changes since its last
stable release; `create-june`'s template now depends on `^0.2.0`.

### Added

- Every described `defineAction` is also `POST /api/<id>`, with a generated OpenAPI 3.1
  document at `/openapi.json` (#235, #243). Actions carry identity: `requiresPrincipal` is
  enforced on every dispatch path, and `createPipeline({ identity })` resolves the caller
  once (#121).
- MCP 2026-07-28. Client and server speak that protocol first and fall back to the 2025 era
  (#259, #309). Connections handle paginated `tools/list`, valid tool ids and per-credential
  legacy sessions (#252, #254, #258).
- The turn is a live process: a durable, observable stream of typed events, streaming-first
  models, suspend/resume and proactive turns (#60, #62, #68). `requestInput` gains
  answerers, parked sessions and attributed notes (#274, #280, #288, #291, #293).
- `@junejs/core/supervise`: the operator supervision contract, version 1 (#298).
- Agents answer with files: `ctx.files.put(...)` stores what a tool produces and the turn
  emits `file.attached`; Slack uploads them into the thread (#361).
- PDF output as an agent tool: `@junejs/pdf`, with `@junejs/pdf-typst-wasm`, a Typst engine
  compiled to WebAssembly that needs no browser or native binary and runs on Workers (#361,
  #363, #372, #374, #376). `@junejs/pdf-font-noto-sans-tc`: Traditional Chinese PDFs with no
  network call (#378).
- Google Drive as a `provider` connection kind, and short-lived per-repo GitHub App tokens
  via `@junejs/core/github` (#160, #241).
- Slack and Crisp channels: identity seams, capabilities, native streaming, redelivery
  dedup, `respondWhen`, and `diagnose()` preflight (#49–#53, #73, #112, #119, #127, #158,
  #180, #185, #214).
- The `agent/` directory compiles and auto-mounts on the edge: `june build` writes the
  durable worker (#140, #143, #147).
- Every page ships social and SEO tags, JSON-LD site identity and breadcrumbs, PNG icons and
  a web manifest; `/llms.txt` is a curated index and the sitemap lists every page (#202,
  #205, #209, #217, #231, #248). Discovery: the ARD catalog, an Agent Skills index, and
  RFC 9727 api-catalog items (#236).
- `june <verb>` runs an external `june-<verb>` when the verb isn't built in (#296).

### Changed

- **Upgrading from a `dev` prerelease:** `@junejs/server` goes from `1.0.0-dev.*` to
  `0.2.0`. Replace a `^1.0.0-dev…` range with `^0.2.0`.
- **`june dev` binds `127.0.0.1`.** Use `june dev --host` to listen on every interface.
  Behind a tunnel, add its domain to `agent.allowedHosts` to reach `/mcp` and `/api` (#309).
- **Optional and catch-all route segments** (`[[param]]`, `[...rest]`, `[[...rest]]`) must
  be the last segment of a path (#320).
- **A tool that throws no longer fails the turn**; the model sees the error. Throw
  `FatalToolError` to keep the old behaviour (#282).
- **A local tool that returns a Promise** without `async` fails the turn instead of
  committing `{}`. Declare `mode: "remote"` for such tools (#304).
- **`@junejs/core` is a peerDependency of `@junejs/server`.** npm 7 and later, bun and pnpm
  install it for you (#99).

### Removed

- `@junejs/pdf/typst` and `typstRenderer`. Use `typstWasmRenderer()` from
  `@junejs/pdf-typst-wasm` and drop the `@myriaddreamin/typst.ts` peers (#374).

### Security

- `/mcp` and `/api/<id>` validate `Origin` and `Host` against DNS rebinding, with
  `agent.allowedOrigins` and `agent.allowedHosts` (#309).

## [0.1.0] - 2026-07-10

The first stable release of `@junejs/core` and `@junejs/server`, out of the `dev` prerelease
line. The other packages kept their own versions until 0.2.0.

### Added

- A durable turn engine (log replay with step checkpoints) over three seams. The same
  engine runs on the native SQLite host and on a Cloudflare Durable Object, one per session.
- `agent/` directory discovery: instructions, tools (`defineAction`), skills, channels and
  connections become an `AgentDefinition`, and `POST /message`, `/channels/*` and `/mcp`
  are live.
- `anthropic()` as the model, with an agent's instructions injected as the system prompt
  per turn.
- `httpChannel`, `slackChannel` and `crispChannel`, on Web standards, portable across native
  and edge. `durableChannelSurface` mounts webhooks on the Worker and routes each turn into
  the session Durable Object.
- `defineMcpConnection` and `defineOpenapiConnection` wire an agent into an external MCP
  server or OpenAPI service. Credentials resolve per call, server-side.
- Ambient `db`, `kv` and `blob`, and app-defined services via `currentServices()`, declared
  once with `defineServices` in `june.config.ts`.
- Packages export built JS with `.d.ts` for Node, plus raw `src` for Bun and bundlers.

Releases before 0.1.0 are recorded below in part: not every 0.0.x release has an entry, and
the version in a heading is `@junejs/core`'s.

## [0.0.38] - 2026-06-23

### Added

- **Cross-island store — shared state across separate React roots.** Islands hydrate as
  independent roots, so React Context can't connect them. `createStore(initial)` returns
  a module-level singleton `{ get, set, subscribe }` that any island can import;
  `useStore(store, selector?)` subscribes via `useSyncExternalStore` so each island
  re-renders only when its slice changes. State is client-only: SSR renders the initial
  value and never mutates during a server render, so a long-lived worker can't leak state
  across requests. Survives morph navigation (the singleton outlives the page swap).

  ```ts
  // cart-store.ts
  import { createStore } from "@junejs/core/store";
  export const cartStore = createStore({ count: 0 });

  // CartBadge.tsx — "use client"
  import { useStore } from "@junejs/core/store";
  import { cartStore } from "./cart-store";
  export function CartBadge() {
    const count = useStore(cartStore, s => s.count);
    return <span>{count}</span>;
  }
  ```

### Fixed

- **Slot shell DOM-removal guard (dev only).** A slot island must hide its content with
  CSS/`[hidden]` — unmounting it silently kills nested islands. A `MutationObserver` now
  warns at dev time if a slot's content node leaves the DOM. Production builds fold the
  guard out entirely.
- **Whitespace-only children no longer create a slot island.** A stray space or newline
  in JSX previously made a component look like it had a slot, triggering slot behaviour
  unexpectedly. Whitespace-only children are now ignored.

## [0.0.37] - 2026-06-23

### Added

- **Slot islands — an interactive shell wrapping server-rendered content.** A client
  island that renders `{children}` becomes a slot: the children are SSR'd as zero-JS
  HTML inside the island, and on hydrate the shell adopts that HTML verbatim
  (`dangerouslySetInnerHTML` + `suppressHydrationWarning`) — it hydrates 1:1, React
  never reconciles the content, and any nested islands inside it self-hydrate. No new
  API: the author just writes a `"use client"` component that renders `{children}`
  and uses it with children:

  ```tsx
  "use client";
  export function Viewer({ children }) {
    const [zoom, setZoom] = useState(1);
    return <div><button onClick={() => setZoom((z) => z + 1)}>{zoom}x</button>{children}</div>;
  }
  // page (server): the <article> stays zero-JS; Viewer's chrome hydrates
  <Viewer client:visible><article dangerouslySetInnerHTML={frozenHtml} /></Viewer>
  ```

  This replaces the 0.0.36 "islands can't take children" guard. Slot content is
  frozen server HTML; for children that share the shell's React state, make it one
  island or use a cross-island store. `client:only` + children is rejected (nothing
  is server-rendered to slot).

## [0.0.36] - 2026-06-23

Hardening of the jsx-runtime island model (0.0.35).

### Fixed

- **Islands with children no longer mismatch silently.** An island SSR'd its
  children but the client hydrates from the serialized props alone, so the children
  were dropped → hydration mismatch. Now fail-loud at both the build (the codegen
  rejects `<X client:*/>` with children) and at render. Composition via children
  needs RSC — make the children a separate client subtree.
- **An island module must be `"use client"`.** The codegen verifies a resolvable
  (relative) island module starts with the `"use client"` directive, so a
  server-only module (`node:*`, secrets) can't be pulled into the client bundle via
  its loader.

### Performance

- **The JSX runtime no longer taxes every render.** A fast path bails before any
  allocation unless a prop is a `client:*` directive, so non-island component
  renders cost only one cheap key scan.

### Known edge

- A renamed island export (`export { Foo as Counter }`) makes the marker name differ
  from the loader key → the island stays inert and warns. Keep the export name equal
  to the component's function name.

## [0.0.35] - 2026-06-23

The island layer's final form: a plain `"use client"` component used with a
`client:*` directive at the call site — **no wrapper, no transform**. `<Counter
client:visible/>` just works.

### Changed (BREAKING, pre-1.0)

- **Authoring is now `<Counter client:visible/>` on a PLAIN component.** Set
  `jsxImportSource: "@junejs/core"` (the new JSX runtime) and a `"use client"`
  component used with a `client:*` directive becomes an island automatically. This
  is the standard JSX factory the compiler already calls — **not** an AST transform.

  ```tsx
  // Counter.tsx — a plain "use client" React component (no island() wrapper)
  "use client";
  export function Counter({ initial = 0 }) { … }

  // page.tsx — hydration intent at the call site
  import { Counter } from "./Counter";
  <Counter initial={0} client:visible />
  ```

### Removed

- **`island()`, `Tab`, `hydrateIslandsAuto`, `hydrateIslandsLazy`,
  `ISLAND_REGISTRY`** and the light-DOM `slot` option. Replace `island()` wrappers
  with plain components + a `client:*` directive at each usage. The client runtime
  is now `hydrateIslands(loaders)` (wired by `startJuneClient`, unchanged).

### Added

- **Zero-setup library islands.** The registry is generated from USAGE
  (`<X client:*/>`) — the import specifier is resolved at the call site, so a
  third-party island works the same as an app one: ship ESM + declare `@junejs/core`
  as a peer, then `import { X } from "your-lib"; <X client:visible/>`. No manifest,
  no config list.
- **`@junejs/core/jsx-runtime`** + `/jsx-dev-runtime` — the island JSX runtime,
  with `client:load|idle|visible|only` (+ `persist`) typed on every component (a
  typo like `client:bogus` is a compile error).

### Migration

- `export const Counter = island(function Counter() {…})` →
  `export function Counter() {…}` (mark the module `"use client"`).
- `<Counter/>` → `<Counter client:load/>` (a `client:*` directive is now REQUIRED to
  make a usage an island).
- Set `"jsxImportSource": "@junejs/core"` in your `tsconfig.json`.

## [0.0.34] - 2026-06-23

Island v2 hardening — it can now fully replace the (now-removed) legacy `<Island>`.

### Removed

- **Legacy `<Island>` + `hydrateIslands(registry)`** (and `IslandProps`). The
  `island()` + generated-registry path is the only island model now. Migrate:
  `export const Counter = island(function Counter() {…})` and use `<Counter/>`.

### Added

- **`startJuneClient({ loaders })`** — the client bootstrap. `hydrateIslands`
  Auto/Lazy are pure primitives; startJuneClient wires the client router + dev
  live-reload with a v2-aware rehydrate, so island-v2 islands compose with
  `clientRouter` and re-hydrate after a soft navigation.
- **`island(C, { persist })`** — carry an island's live node (state, open
  connections) across a soft navigation (the v2 equivalent of the old
  `<Island persist>`).

### Fixed

- **Island registry codegen is AST-based** (oxc-parser). Loaders are keyed by the
  island's name from the `island()` call (matching the runtime), so an
  export-name/function-name mismatch can no longer silently fail to hydrate;
  multi-line/re-export forms are no longer missed; and a duplicate island name
  across modules is a build error instead of a silent overwrite.
- **`react-server-dom-webpack` is an optional peer dependency** — island-v2 apps
  no longer pull the RSC runtime they don't use.

## [0.0.33] - 2026-06-22

### Changed

- **`clientRouter` is now three-state** — `false | true|"morph" | "flight"`. `true`
  stays the morph (HTML-over-wire) applier (byte-identical output); `"flight"` is an
  explicit opt-in to the Flight applier. Flight is never the silent default.

### Deprecated

- **`<Island>` and `hydrateIslands(registry)`** — superseded by `island()` + the
  generated registry. Kept for one release; the `@junejs/core/poc-islands{,-client}`
  PoC subpaths are removed (import `island()` from `@junejs/core/islands`).

### Added

- **Island v2 — intent-based authoring (`@junejs/core/islands`).** Use a client
  component directly: `export const Counter = island(function Counter() {…})`, then
  `<Counter initial={0} />`. Declare hydration intent at the call site, Astro-style,
  with **typed** JSX directives (transform-free — the toolchain lowers
  `client:visible` to a prop the runtime reads): `client:load` (default),
  `client:idle`, `client:visible` (IntersectionObserver), `client:only` (no SSR,
  mount fresh). The intent gates **download**, not just hydration. Per-island
  **code-splitting** (one chunk per island, fetched only on the pages that render
  it) and an **auto-generated registry** from `island()` modules
  (`app/_islands.gen.ts`). Slot islands are **experimental** (the stable slot model
  is RSC).
- **Experimental — RSC build pipeline for standard targets.** Foundations for React
  Server Components on Cloudflare Workers / Vercel edge (no native runtime): the dual
  React graph via resolve conditions, `"use client"` → client-reference codegen,
  Flight → `<Document>` HTML, and per-route coexistence (`page.rsc.tsx`) with the
  SSR/island pipeline behind a path dispatcher. Opt-in; not yet wired as the
  deployed worker entry.
- **Experimental — `@junejs/i18n`, typed ICU messages (i18n phase 3).** A new
  opt-in package (Layer 2; locale routing is the in-box Layer 1). Author messages
  as ICU MessageFormat in `messages/<locale>.json` (or namespaced
  `messages/<locale>/<ns>.json` → `ns.key`); `june gen` compiles them to
  `app/_messages.ts` and a **typed `t`** whose key AND params are derived from the
  ICU AST — `t("cart.items", { n: number })`, where a wrong/missing param or
  unknown key is a compile error. CLDR plurals/select are correct per locale
  (`Intl.PluralRules`), and the **@formatjs parser runs only at build** — the
  request bundle ships the AST + a small evaluator, never a parser. `t` is
  ambient (reads `ctx.locale` off the request scope, no threading); `t.rich`
  renders embedded `<tag>`s to React nodes (`{ link: c => <a>{c}</a> }`); an
  island ships only the keys it uses via `pickMessages` + `clientTranslator`, so
  a page still ships zero message catalog. `@junejs/core` stays zero-dependency.

## [0.0.25] - 2026-06-16

### Added

- **Experimental — per-locale content collections (i18n phase 4).** A content
  collection can now be translated by locale: keep `content/<collection>/*.md` as
  the default-locale files (unchanged) and add `content/<collection>/<locale>/*.md`
  for variants — the content twin of the URL `default-unprefixed / locale-prefixed`
  split. The generated finder takes the locale (`post(slug, ctx.locale)`) and
  returns the variant when present, falling back to the default file otherwise (a
  dev-time warning flags a partial translation); a `posts(locale)` lister returns
  the collection localized. A collection with no `<locale>/` subdir emits exactly
  the previous shape, so single-locale apps are byte-identical. Pass
  `{ fallback: false }` to the finder for STRICT resolution — a missing variant
  returns null so a route can 404 rather than serve default-language content.

- **Experimental — hreflang + localized sitemap (i18n phase 4 SEO).** With `i18n`
  configured, every document head gets `rel="alternate" hreflang` links for its
  locale variants (incl. `x-default`, cross-origin absolute), and `/sitemap.xml`
  gains `xhtml:link` alternates per URL. These are the SEO CONTENT surface; the
  agent surfaces stay canonical single-language by design — a page's `.md`/`.json`
  follow its locale, but `llms.txt` / `/mcp` are not translated (tool contracts
  don't get translated). A new `examples/i18n` app dogfoods the whole stack.

### Changed

- **`@junejs/core` — cheaper segment-scoped active-link reconciliation.** The
  shell's `aria-current` hook now caches the shell-link set while the shell stays
  mounted instead of re-scanning the whole document (`querySelectorAll` +
  per-link `contains()`) on every soft navigation — an `O(all links)` per-nav cost
  on a large sidebar becomes a one-time scan reused across navigations. Behavior
  is unchanged (exact → `aria-current="page"`, ancestor → `"true"`, trailing
  slashes normalized). The active-link rule and its planned per-link declarative
  override (`data-june-active`) are documented in `docs/navigation-tiers.md`.

### Fixed

- **Content: a stray subdir can't become a phantom locale.** The content scanner
  now treats a `content/<collection>/<sub>/` directory as a locale bucket only
  when `<sub>` is a BCP-47-shaped tag (`de`, `fr`, `zh-TW` — not `images`,
  `drafts`, `assets`), so a misplaced folder no longer invents a ghost locale.

## [0.0.24] - 2026-06-16

### Fixed

- **Dev live-reload no longer saturates the browser's connection pool.** In MPA
  mode every navigation is a full reload that opens a fresh live-reload
  `EventSource`; the old connection was never closed, and since each held SSE
  consumes one of the browser's ~6 HTTP/1.1 slots per host, rapid navigation
  exhausted them — subsequent page loads stalled (pending) or 503'd. The
  injected reload client now closes its `EventSource` on `pagehide`, releasing
  the slot before the next page opens its own.

## [0.0.23] - 2026-06-16

### Added

- **Segment-scoped fragments — `<JuneOutlet>`.** A layout can opt into being a
  persistent shell: `export const segmentBoundary = true` and render
  `<JuneOutlet>` (`@junejs/core` / `@junejs/core/outlet`) around its `children`.
  With the opt-in client router on, a soft navigation then renders, sends, and
  morphs ONLY the content inside the outlet — the shell (sidebar/nav) is never
  re-rendered, re-serialized, or walked. For a large nested-layout site (e.g.
  docs with a big sidebar) this drops the per-navigation cost from O(shell) to
  O(content), without Flight/RSC (a granularity move, not a format one). The
  `segmentBoundary` export is a STATIC signal, so the server slices the layout
  chain without rendering the shell. Each shell has an identity KEY: the server
  stamps it on `[data-june-root]` (`data-june-shell`) and sends it as the soft-nav
  header, so the client morphs a content-only fragment into the outlet ONLY when
  it belongs to the shell currently mounted — a cross-shell navigation (docs →
  blog), or a layout that declared `segmentBoundary` but forgot `<JuneOutlet>`,
  hard-navigates instead of corrupting the page. The dev/HMR live-update path is
  shell-aware for the same reason. The shell's active-nav highlight is reconciled
  from `location.pathname` (exact → `aria-current="page"`, ancestor →
  `aria-current="true"`). Deepest boundary wins; a second boundary in one chain
  warns. A boundary layout must keep route-dependent context AT OR BELOW
  `<JuneOutlet>` (the shell isn't re-rendered on soft-nav). Whole-chain morph
  stays the default — existing sites are unaffected.

- **Experimental — locale routing (i18n phase 1).** Opt in with `i18n` in
  `june.config.ts` to light up host/path → locale resolution, `ctx.locale`, and
  `localeHref`; the resolved locale drives `<html lang>` / `dir` on every
  document. This is ROUTING ONLY — the message catalog is still future
  (`@junejs/i18n`), so treat it as the foundation, not a finished i18n story. Omit
  the config and June does no locale handling (byte-identical to before).

### Changed

- **`@junejs/core` — tunable View Transition duration.** Cross-document View
  Transitions now animate with a snappy **120 ms** cross-fade by default instead
  of the browser-default ~250 ms, which read as lag on a prerendered (instant)
  navigation — and dropped the hazy double-exposure mid-cross-fade. The
  `viewTransitions` config widens from `boolean` to `boolean | "instant" | number`:
  - `true` *(default)* — 120 ms cross-fade
  - a number — cross-fade duration in ms (`0` = instant cut)
  - `"instant"` — cross-document activation with no animation
  - `false` — no `@view-transition` rule at all

  `prefers-reduced-motion` still collapses to an instant cut. (Internally
  `VIEW_TRANSITION_CSS` becomes the `viewTransitionCss()` helper.)

### Docs

- **`docs/navigation-tiers.md`** (new) — the Tier 0/1/2 navigation strategy, and
  the orthogonal **format × granularity** axes (segment-scoped fragments are a
  granularity move on the HTML-morph track, not a Flight/RSC one).
- **`docs/model-eval-navigation.md`** (new) — a four-round model-robustness probe
  of the navigation design; records the failure modes and pins the in-flux
  platform facts (`no-store`/bfcache, cross-document View Transition dual opt-in).
- **`docs/runtime-convergence.md`** — added the format × granularity framing and a
  segment-scoped-fragment frontier item to the Route A plan.
- **Public docs** (`features-navigation`, `features-client-router`) — made the
  load-bearing browser behaviors explicit: bfcache + `no-store`, View Transition
  opt-in requirements, the `moveBefore` same-document boundary, and React-owned-DOM
  opacity.

[Unreleased]: https://github.com/junebuild/june/compare/v0.2.13...HEAD
[0.2.13]: https://github.com/junebuild/june/compare/v0.2.11...v0.2.13
[0.2.11]: https://github.com/junebuild/june/compare/v0.2.10...v0.2.11
[0.2.10]: https://github.com/junebuild/june/compare/v0.2.9...v0.2.10
[0.2.9]: https://github.com/junebuild/june/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/junebuild/june/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/junebuild/june/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/junebuild/june/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/junebuild/june/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/junebuild/june/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/junebuild/june/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/junebuild/june/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/junebuild/june/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/junebuild/june/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/junebuild/june/compare/v0.0.49...v0.1.0
[0.0.38]: https://github.com/junebuild/june/compare/v0.0.37...v0.0.38
[0.0.37]: https://github.com/junebuild/june/compare/v0.0.36...v0.0.37
[0.0.36]: https://github.com/junebuild/june/compare/v0.0.35...v0.0.36
[0.0.35]: https://github.com/junebuild/june/compare/v0.0.34...v0.0.35
[0.0.34]: https://github.com/junebuild/june/compare/v0.0.33...v0.0.34
[0.0.33]: https://github.com/junebuild/june/compare/v0.0.32...v0.0.33
[0.0.25]: https://github.com/junebuild/june/compare/v0.0.24...v0.0.25
[0.0.24]: https://github.com/junebuild/june/compare/v0.0.23...v0.0.24
[0.0.23]: https://github.com/junebuild/june/compare/v0.0.22...v0.0.23
