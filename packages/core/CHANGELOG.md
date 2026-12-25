# @junejs/core

## 0.2.13

### Patch Changes

- [#450](https://github.com/junebuild/june/pull/450) [`c87e46d`](https://github.com/junebuild/june/commit/c87e46de51935aceef411c79b856ca02a95ffa1b) Thanks [@linyiru](https://github.com/linyiru)! - Set `i18n.redirectUnownedPaths: true` to send GET and HEAD page requests without a fixed locale to the negotiated locale URL with a temporary 302. June preserves the query and Markdown or JSON projection. Existing apps keep rendering in place by default. URLs with a fixed locale and static exports are unchanged.

## 0.2.12

## 0.2.11

### Patch Changes

- [#443](https://github.com/junebuild/june/pull/443) [`7303a2f`](https://github.com/junebuild/june/commit/7303a2f0ca25777c33f31066f080fbf6f87bf3c3) Thanks [@linyiru](https://github.com/linyiru)! - - **WebMCP error handling (`@junejs/core`)**: `WEBMCP_SCRIPT` now rejects with a descriptive `Error` carrying the JSON-RPC `code`, `message`, `data`, and HTTP `status` on JSON-RPC protocol errors, HTTP failures, or malformed responses — instead of silently resolving `execute()` to `undefined` while preserving successful `result` payloads and `result.isError` tool-execution errors ([#441](https://github.com/junebuild/june/issues/441)).
  - **Request-scoped `waitUntil` (`@junejs/core`, `@junejs/db`, `@junejs/server`)**: Expose optional `ctx.waitUntil` on `RouteContext` (loaders, streaming routes, resource routes) and `ActionContext` (`/api` and `/mcp` `defineAction` handlers), plus an ambient `waitUntil(promise)` helper from `@junejs/db` / `@junejs/server`. On Cloudflare Workers, `createWorker` binds to each invocation's `ExecutionContext.waitUntil` without exposing `env` or raw bindings; on native hosts, it falls back to a detached non-blocking promise whose rejections are logged ([#442](https://github.com/junebuild/june/issues/442)).

## 0.2.10

### Patch Changes

- [#438](https://github.com/junebuild/june/pull/438) [`de26a64`](https://github.com/junebuild/june/commit/de26a64c66d0189dbedea0464a1f9b000db50dec) Thanks [@linyiru](https://github.com/linyiru)! - Emit fully-qualified absolute URLs in `<link rel="alternate" hreflang>` tags when a public origin is available (`site.url`, deploy domain, or live request origin), matching `/sitemap.xml` and satisfying Google Search Central's hreflang guidelines and Lighthouse's `hreflang` audit. Falls back to root-relative paths when no public origin is known.

## 0.2.9

### Patch Changes

- [#434](https://github.com/junebuild/june/pull/434) [`806f3fc`](https://github.com/junebuild/june/commit/806f3fc01db5381187351b08c984f8828eaa4603) Thanks [@linyiru](https://github.com/linyiru)! - Emit `X-Robots-Tag: noindex, follow` (configurable via `agent.twinRobots`) and `Link: <...>; rel="canonical"` on `.md`/`.json` twin responses, guard `Accept`-negotiated clean URLs with `Cache-Control: private, no-store` against edge-cache poisoning, default HTML `robots` to `max-image-preview:large` (`site.robots`), and support `<image:image>` entries in `/sitemap.xml`.

## 0.2.8

## 0.2.7

### Patch Changes

- [#425](https://github.com/junebuild/june/pull/425) [`021200c`](https://github.com/junebuild/june/commit/021200cec5fa8603e97b24b78a32edfc0988ecc2) Thanks [@linyiru](https://github.com/linyiru)! - With `i18n` and every locale under a path prefix, a server's `/sitemap.xml` no longer lists a page's bare path. A page is listed at its locale URLs only, which is what a `static()` build already listed.

  This applies where no locale owns the bare path: a `path` on every locale, `prefixDefaultLocale: true`, or a default locale on another domain. With an unprefixed default locale nothing changes, because there the bare path is the default locale's URL.

  ```xml
  <!-- locales: en at /en, de at /de -->
  <!-- before -->
  <url><loc>https://example.com/about</loc>…</url>
  <url><loc>https://example.com/en/about</loc>…</url>
  <url><loc>https://example.com/de/about</loc>…</url>
  <!-- after -->
  <url><loc>https://example.com/en/about</loc>…</url>
  <url><loc>https://example.com/de/about</loc>…</url>
  ```

  The bare path still answers on a server, by negotiating a language, and that is why it is not a sitemap entry: it is one URL in several languages, it repeats the default locale's page under a second canonical URL (a crawler sends no `Accept-Language`), and it is not among its own `hreflang` links, which Google requires of each `<url>` and ignores otherwise.

  - A page with `alternates: false` in such a table was listed at the bare path alone. It is now listed at each locale's URL, still with no `hreflang` links.
  - One case keeps the bare path: a host where no locale lives (every locale on its own domain, the sitemap read from another host such as a preview deploy). The page has no other URL there.
  - `llms.txt` is unchanged and still links such a page at its bare path.

  No migration is needed. The sitemap gets shorter by one entry per page.

## 0.2.6

### Patch Changes

- [#419](https://github.com/junebuild/june/pull/419) [`0e7532d`](https://github.com/junebuild/june/commit/0e7532d1d01f27c2a0a435b19eb4fd60e6d908ab) Thanks [@linyiru](https://github.com/linyiru)! - With `i18n`, `/sitemap.xml` lists a page once per locale ([#417](https://github.com/junebuild/june/issues/417)). Each locale's URL of the page is a `<url>` of its own, and all of them carry the same `hreflang` links, which is the form Google documents for localized pages in a sitemap.

  Before, a page was one `<url>`: its `<loc>` was the page in one locale, and every other locale's URL was in the file only as an `hreflang` alternate of it. A sitemap submits the URLs in `<loc>`, so those were never submitted, and Search Console never reported them. On a site with eight locales, a page in all eight had one of its eight URLs listed.

  ```xml
  <url>
    <loc>https://example.com/zh-tw/post</loc>
    <xhtml:link rel="alternate" hreflang="zh-TW" href="https://example.com/zh-tw/post"/>
    <xhtml:link rel="alternate" hreflang="en" href="https://example.com/en/post"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="https://example.com/zh-tw/post"/>
  </url>
  <url>
    <loc>https://example.com/en/post</loc>
    <!-- the same three links -->
  </url>
  ```

  - A page that narrowed its locales (`alternates` on its `llms` entry or its static `metadata`, or entries listed per locale) gets a `<url>` for each locale it listed. `alternates: false` still gives one `<url>` with no links.
  - A locale on its own domain is linked from every entry but is not a `<loc>`: that domain serves its own sitemap.
  - On a server nothing is removed. The URL that was a page's `<loc>` is still its first entry. Where every locale has a path prefix, a page that named no locales keeps its bare path as an entry beside the locale URLs.
  - **A `static()` build no longer lists a bare path it never wrote.** Where every locale has a path prefix, the build writes a page at `/en/about` and `/de/about` and nothing at `/about`, yet the sitemap listed `/about`, a 404 on a static host. It now lists the locale URLs only, so the prerendered sitemap names exactly the files that exist.
  - **A `static()` build lists a dynamic route's page only where it wrote a file.** A dynamic route is prerendered at the paths its `staticPaths` returns and no others, so with `staticPaths: ["/post"]` there is no `/de/post`. The page is listed at the locale URLs among those paths; one with no file is left out. Static routes are prerendered in every locale and are listed in every locale.
  - A route whose own path is a locale's prefix (the route `/en` beside a locale at `/en`) is listed at its locale URLs, `/en/en` and `/de/en`, never at the bare `/en`, which is that locale's home page.
  - `@junejs/core/i18n` exports `localePageHrefs`, the list this is built from. `sitemapXml` takes `{ staticBuild }` as a fourth argument, and a `SitemapPage` can carry `prerendered`, the paths a static build wrote for it.

  No migration is needed. The sitemap gets longer: about one entry per page per locale.

## 0.2.5

### Patch Changes

- [#415](https://github.com/junebuild/june/pull/415) [`893654c`](https://github.com/junebuild/june/commit/893654cab0eeff696ec44c12f23beb6d2bfbbe6a) Thanks [@linyiru](https://github.com/linyiru)! - **Behaviour change in `i18n` routing:** with an unprefixed default locale, a bare path now always serves that locale. It no longer negotiates a language from the `june-locale` cookie or `Accept-Language`.

  With `{ defaultLocale: "en", locales: { en: {}, de: { path: "/de" } } }`, `/about` is the English page for every reader, and `/de/about` the German one. Before, `/about` served German to a reader whose browser asked for it. That made one URL several pages:

  - A page that exists only in the default locale answered 404 to that reader at the address `sitemap.xml`, `llms.txt` and its own `hreflang` link published for it. This closes the limitation noted in 0.2.4.
  - The response varied by language without saying so, so a cache keyed by URL could hand one reader's language to the next.
  - A `static()` build already wrote the bare path as the default locale. The dev server and the worker now agree with it.

  `matchPinnedLocale` returns the default locale for such a path, where it used to return `null`.

  **Migrating.** Nothing changes where the default locale has a prefix: with `prefixDefaultLocale: true`, or a `path` on every locale, a bare path is still no locale's URL and negotiates as before (the `resolveLocale` hook, then the cookie, then `Accept-Language`). If you relied on `/` picking the reader's language while the default locale sat at `/`, either move to that setup or redirect the reader to their locale's URL yourself in `app/_middleware`, which runs before routing and may return a `Response`. Redirect only a visit that starts outside your site (`Sec-Fetch-Site` is not `same-origin`): a redirect on every request sends a reader who clicks your "English" link straight back. `resolveLocale` is no longer called for a bare path that the default locale owns.

## 0.2.4

### Patch Changes

- [#413](https://github.com/junebuild/june/pull/413) [`e23807c`](https://github.com/junebuild/june/commit/e23807c03afe2df3c0ad03b489b8189c3c8e11ce) Thanks [@linyiru](https://github.com/linyiru)! - One `llms` export now leaves both `/sitemap.xml` and `/llms.txt` correct for a page that exists in only some `i18n` locales ([#412](https://github.com/junebuild/june/issues/412)). Before, with every locale under a path prefix, you had to pick which file to break.

  - **`llms.txt` links a narrowed page at a URL it listed.** An entry with `alternates: ["zh-TW"]` and `path: "/post"` used to be linked as `/post.md`, a path that negotiates the reader's locale and answers 404 for a reader whose language the page isn't in. It is now linked at the same URL the sitemap's `<loc>` uses (`/zh-tw/post.md`). The same goes for a static route narrowed by `metadata.alternates`. A page that hasn't narrowed its locales is linked as before.
  - **An entry `path` under a locale's prefix is that locale's URL.** Listing a page once per locale (`/zh-tw/post`, `/en/post`) used to put `/zh-tw/en/post` in the sitemap, a URL that exists nowhere. Those entries are now one sitemap page, `/post`, whose `hreflang` links are the locales you listed (or the entry's `alternates`, when set). `llms.txt` links each one as written, and a locale's home (`path: "/ja"`) as `/ja/index.md`.
  - **A narrowed page's `<loc>` prefers its own host.** With some locales on their own domains, the `<loc>` could name a URL on another domain while the page had one on the sitemap's host. It now picks from this host first.

  One thing to check: a page whose own path starts with a locale's prefix (the slug `en` beside a locale at `/en`) now reads as that locale's home when listed bare. List it by a locale URL instead (`path: "/en/en"`).

## 0.2.3

### Patch Changes

- [#407](https://github.com/junebuild/june/pull/407) [`84631f8`](https://github.com/junebuild/june/commit/84631f8ef8b8802ade498db8d026306316e74c3a) Thanks [@linyiru](https://github.com/linyiru)! - A page that exists in only some `i18n` locales can now say which, so its `hreflang` links stop pointing at URLs that answer 404 ([#406](https://github.com/junebuild/june/issues/406)). Before this, every page listed every locale in the table plus `x-default`, and nothing in app code could remove one.

  Set `metadata.alternates` to the locales the page exists in:

  ```ts
  export const metadata = ({ entry }: Loaded<typeof loader>) => ({
    title: entry.title,
    alternates: entry.locales, // e.g. ["zh-TW", "ja"]
  });
  ```

  Unset keeps every locale, as before. An array keeps only those locales: include the page's own, names match the `i18n` table case-insensitively, and a name the table doesn't have is ignored. `x-default` stays only when the default locale is in the list. `false` emits no `hreflang` links.

  The sitemap follows the same field. A static route's static `metadata.alternates` applies to its sitemap entry. A dynamic page listed through `llms` entries takes `alternates` on its entry, because its metadata needs a load the sitemap doesn't run:

  ```ts
  export const llms = () =>
    posts.map((p) => ({ path: `/blog/${p.slug}`, alternates: p.locales }));
  ```

  A narrowed entry's `<loc>` is always a URL the page listed: its own path when that is one of them, otherwise the default locale's URL when that locale is listed, else the first listed locale's. So a list without the default locale no longer leaves a `<loc>` with no page, and with `prefixDefaultLocale` a narrowed page gets `/en/page` instead of the bare path that negotiates a locale. Nothing changes for an app that sets neither field.

## 0.2.2

## 0.2.1

## 0.2.0

### Minor Changes

- [#121](https://github.com/junebuild/june/pull/121) [`fea4078`](https://github.com/junebuild/june/commit/fea407877de98adda39c2f277d45157ea9a8d6f0) Thanks [@linyiru](https://github.com/linyiru)! - Actions gain identity + standards-aligned metadata; connections gain per-call identity.

  - `defineAction({ requiresPrincipal })`: one identity gate, enforced on EVERY
    dispatch path — `invokeAction` (UI POST, /mcp tools/call) rejects when
    `ctx.user` is absent, `actionToTool` copies the flag so the turn engine hides
    the bridged tool from anonymous turns entirely, and the Flight server
    reference registers as a fail-closed wrapper (an RSC dispatch that doesn't
    thread an identified ActionContext throws).
  - `createPipeline({ identity })` (@junejs/june): the auth integration's seam —
    resolve the request's principal once and the built-in `/mcp` mount dispatches
    with it, so `requiresPrincipal` actions and per-call connection `auth(ctx)`
    work end to end on that surface. Absent → anonymous (gated actions reject).
  - `actionToTool` now threads the turn's identity: `ToolContext.principal` maps
    onto `ActionContext.user` — the same field a UI or /mcp dispatch carries — so
    one authorization check inside an action covers every path (this was
    previously an empty `{}` with a "threads real identity later" comment).
  - `defineAction({ annotations })`: MCP ToolAnnotations (2025-11-25 —
    readOnlyHint/destructiveHint/idempotentHint/openWorldHint/title). Advisory
    metadata; June's /mcp gateway re-serves them so MCP clients can drive
    permission UX. A connection carries a remote MCP tool's annotations through
    unchanged (gateway fidelity).
  - Connection `auth` is now `(ctx?: ActionContext) => {token}` — resolved per
    call with the caller's identity, so an auth can mint per-tenant short-lived
    credentials instead of holding one static key. Called without ctx at
    discovery time (initialize/tools/list/OpenAPI doc fetch); zero-arg auths are
    unaffected (backward compatible).
  - Connection `requiresPrincipal` stamps every action the connection exposes —
    a tenant-scoped remote's tools are invisible on anonymous turns.

- [#235](https://github.com/junebuild/june/pull/235) [`862a969`](https://github.com/junebuild/june/commit/862a9693cc3ab00cfb5c08e6bc07542590b58349) Thanks [@linyiru](https://github.com/linyiru)! - Actions are now also plain HTTP: `POST /api/<id>` + `/openapi.json`.

  - Every rich `defineAction` (one with a description, the same set `/mcp` lists)
    is also `POST /api/<id>`: the JSON body is the input and the JSON response is
    the result. It goes through the same `invokeAction`, with the same
    `createPipeline({ identity })` principal as `/mcp`, so `requiresPrincipal`
    and schema validation hold on this surface too. Only an action's canonical
    path (`/api/` + `encodeURIComponent(id)`) is claimed, and every other
    `/api/*` path still falls through to the app's routes.
  - Errors have one shape, `{ error: { code, message, hint? } }`, classified the
    same way as `/mcp` (via `actionDispatchCode`): `invalid_input` (400) and
    `unauthorized` (401) are invokeAction's own refusals; anything the action
    throws — including a nested dispatch refusal it lets escape — is
    `execution_error` (500, message only, never a stack). Transport codes:
    `invalid_json` (400), `not_found` (404), `method_not_allowed` (405, with
    `Allow: POST`), `unsupported_media_type` (415). A JSON `Content-Type` is
    required (an RFC 9110 media type whose type/subtype is `application/json` or a
    `+json` type), so a cross-site browser request is always CORS-preflighted and
    can't reach an action with a simple form post.
  - `GET /openapi.json` returns an OpenAPI 3.1 document generated from the
    registry: one POST operation per action, with `operationId` = the action id,
    `summary`/`description`, the input schema as a required request body (send
    `{}` when a tool takes no input), and typed 200 and error responses (a shared
    `Error` schema). An action's MCP `annotations` appear as `x-mcp-annotations`.
  - The HTTP API is one more `agentServices()` entry, so it is advertised
    everywhere the MCP server is: the homepage `Link` header
    (`rel="service-desc"`), the RFC 9727 api-catalog (an `item` with its
    `service-desc`), the ARD / AI Catalog (an `api` entry), the generated
    SKILL.md ("Act (HTTP)"), an llms.txt "HTTP API" section, the actionable 404,
    and `june info`. Its media type is `application/json` everywhere, from one
    constant (`OPENAPI_MEDIA_TYPE`): IANA registers no OpenAPI media type. A
    static build projects it out with MCP — no server, nothing advertised.
  - New `agent.api` flag: on by default, off with `agent.enabled: false`. New
    subpath: `@junejs/core/api` (`apiHandler`, `apiActionId`, `apiActionPath`,
    `isRoutableActionId`, `isJsonContentType`, `OPENAPI_MEDIA_TYPE`,
    `openApiDocument`). An action id that cannot be a URL path segment (`""`,
    `"."`, `".."`, or one that can't be encoded at all) stays valid for
    `defineAction` and `/mcp` but is left off this surface, with a one-time
    warning.

- [#361](https://github.com/junebuild/june/pull/361) [`0fff693`](https://github.com/junebuild/june/commit/0fff693466caa15098c985fed9883626f3a4970a) Thanks [@linyiru](https://github.com/linyiru)! - Agents can answer with files (docs/rfc-agent-files.md).

  - A tool stores what it produces with `ctx.files.put(bytes, { name, mediaType })` and returns the `FileRef` it gets back (alone, or anywhere in its result). Only the ref enters the session log; the bytes live in a `FileStore`. Ids are SHA-256 content addresses, so a retried tool writes the same file again rather than a second one.
  - The turn emits `file.attached` (`{ turnId, callId, file }`) after the tool's `action.completed`, live and on `observe({ replay: true })`. A crash between a tool's commit and the event no longer loses the attachment: the replay announces it. A resume after a park does not announce files again.
  - `slackChannel` uploads attached files into the reply's thread after the reply text (streamed, post-once, `deliver` and `deliverResume`). Add the **`files:write`** scope to your Slack app; `diagnose()` checks it. A failed upload, or a missing file store on the rendering side, is reported through `onError` and noted in the thread.
  - Where files live: `june dev` uses the app's `resources.blob`, or `.june/blob` when none is declared. `createAgentRuntime` / `createNativeRuntime` / `MemoryRuntime` take a `files` option, and `mountAgent` passes it to the channels. `AgentDurableObject` uses `DoAgentDef.files`, else the `blob` of its `resources` (under `agent-files/`); `durableChannelSurface` takes `files` for worker-side rendering. Without a store, `ctx.files.put` fails the turn and says what to configure.
  - Retention: `memoryFileStore` keeps at most `maxBytes` (64 MiB by default) and drops the least recently used files first. The blob store never deletes; expire `agent-files/` with an R2 lifecycle rule.
  - New exports in `@junejs/core/agent-files`: `FileRef`, `FileStore`, `blobFileStore`, `memoryFileStore`, `isFileRef`, `fileRefsIn`. `ChannelContext.files` and the `files` option of `deliver` / `deliverResume` let custom channels deliver files too.

  Upgrade `@junejs/core` and `@junejs/server` together: the runtime contract version moves to 7, and a server that resolves an older core fails at startup and names both versions.

- [#160](https://github.com/junebuild/june/pull/160) [`80576b2`](https://github.com/junebuild/june/commit/80576b274d7cb1be57875476b77b7b416d974d96) Thanks [@linyiru](https://github.com/linyiru)! - Google Drive access for agents — as a new `provider` connection kind.

  - `connections` gains a third kind alongside `mcp` and `openapi`:
    `defineProviderConnection({ name, connect, requiresPrincipal? })`. A provider
    brings its OWN transport — `connect({ requiresPrincipal })` returns the
    provider's tools as
    `defineAction`s — for remotes the generic mcp/openapi clients can't express
    (multipart uploads, `alt=media` downloads, compound path→id operations). It
    still joins the connection lifecycle: `connectAll` reports it (kind
    `"provider"`), isolates its failures (a broken provider never takes the agent
    down), the durable/edge target wires it lazily, and `requiresPrincipal` stamps
    every tool it exposes.
  - `@junejs/core/google-drive`: `googleDriveConnection(config)` is the first
    provider — Google Drive read/write for an agent (`list_files`, `find_file`,
    `read_file`, `create_file`, `update_file`, `save_file` upsert-by-path,
    `create_folder`, `delete_file`). Drop it in `connections/google-drive.ts`.
    `googleDriveTools(config)` is also exported for spreading the raw actions into a
    programmatic `defineAgent`. Pure + `fetch`-only (edge-safe, no `node:*`).
    Identity mirrors connections: the OAuth2 access token is resolved per call,
    server-side via `auth(ctx)` (never reaches the model), so a multi-tenant app
    mints the caller's short-lived token. Read/list/find carry `readOnlyHint`,
    `delete_file` carries `destructiveHint` (`save_file` intentionally has no
    `idempotentHint` — its upsert is a non-atomic find-then-create).
  - A `tools/*.ts` file may now default-export one tool OR an array of tools;
    `defineAgent`/`assembleDurable` flatten arrays (native discovery and the
    edge-compiled module both).

- [#243](https://github.com/junebuild/june/pull/243) [`b46bc2c`](https://github.com/junebuild/june/commit/b46bc2c4a50cd3d213f9ed9da4bc079f1287f434) Thanks [@linyiru](https://github.com/linyiru)! - `/api` answers as an API when nothing else claims a path there (with `agent.api` on).

  - `GET /api` (and `/api/`) returns a JSON index: the `/openapi.json` URL, each
    served action as `{ id, method: "POST", path, description }`, and the error
    shape, with a `Link: </openapi.json>; rel="service-desc"` header. HEAD gets
    the same headers with no body, and any other method gets a 405 JSON error
    (`Allow: GET, HEAD`).
  - Any other unmatched path under `/api/` gets the REST surface's JSON 404,
    `{ error: { code: "not_found", message, hint } }`, for every method and every
    `Accept` (it used to fall through to the HTML not-found page). No versions are
    invented: `/api/v1` is a miss like any other path.
  - Order under `/api`: a registered action's `/api/<id>` is dispatched before
    routing, as before. Every other path goes to the app's routes, so an app
    route at `/api` or at any `/api/<path>` that isn't an action replaces the
    index or the error there. Only a path neither claims gets them. With
    `agent.api` off, `/api` is an ordinary path again. A static build prerenders
    nothing for `/api`.
  - New `@junejs/core/api` exports: `apiIndex`, `apiNamespaceResponse`,
    `isApiNamespace`.
  - Fix (server): a request path with a malformed percent-escape (`/docs/%ZZ`,
    `/blog/%E0%A4%A`) crashed the request instead of 404ing. Every route resolver
    (the dev tree matcher and the built worker's route tables) decodes URL
    segments, and the `URIError` escaped: `app.fetch` threw on the dev server, and
    `wrangler dev` answered 500 `URIError: URI malformed`. Cloudflare's edge
    rejects such URLs with a 400 before the worker runs, so deployed Workers
    weren't affected, but other hosts were. The pipeline now checks that every
    segment of the path decodes BEFORE resolving. A path that doesn't is a routing
    miss (the normal negotiated 404, or the API's JSON 404 under `/api`) and never
    reaches a resolver. Anything a resolver itself throws, including a genuine
    `URIError` from a route module, still propagates.

- [#248](https://github.com/junebuild/june/pull/248) [`f2ed6ba`](https://github.com/junebuild/june/commit/f2ed6ba41bac8ac5dbab86a701385d6aca80b226) Thanks [@linyiru](https://github.com/linyiru)! - Every non-home page now carries a schema.org `BreadcrumbList` in its JSON-LD,
  using the same single-`@graph` shape as the homepage's `WebSite`.

  - **The trail comes from the URL.** It starts at the site home, named by the
    short part of `site.name`, or at a locale's own home (`/de`). It continues
    through each ancestor path that is a page and ends with the page itself,
    named by its title.
  - **Only declared pages count as ancestors.** An ancestor gets a crumb only if
    it resolves to a route matched with no params.
    - A path that matches nothing is skipped.
    - So is a dynamic match, since only its data says whether it exists.
    - Ancestors are resolved, never loaded.
  - **Ancestor names.** An ancestor is named by its static `metadata.title`.
    Failing that, it's named by its humanized URL segment.
  - **New `Metadata.breadcrumb`.** Set it to `false` to opt a page out, or to an
    array of `{ name, path }` crumbs after the home to set the trail yourself. A
    `metadata` function can build that array from loaded data.
  - **Same gates as the canonical.** A trail needs a public origin, and `noindex`
    pages get none. Item URLs are absolute and include any `basePath`. The last
    item is the page's canonical URL.
  - **Streamed pages included.** Pages rendered with `loading.tsx` carry the
    trail too. Pages served by the experimental RSC renderer get none: that path
    doesn't pass route metadata to the document yet.
  - **`Breadcrumb` type.** It is exported from `@junejs/core/document`.

- [#241](https://github.com/junebuild/june/pull/241) [`044ff2f`](https://github.com/junebuild/june/commit/044ff2fcec8d507221d7a7d53f37eb635d1f7750) Thanks [@linyiru](https://github.com/linyiru)! - GitHub App credentials: short-lived, per-repo installation tokens (`@junejs/core/github`).

  - `githubApp({ appId, privateKey })` mints an installation token scoped to ONE
    repository and the `permissions` a call names:
    `await gh.token({ owner, repo, permissions: { contents: "read" } })`. GitHub
    makes read-only `metadata` mandatory for Apps with repository access, so the
    token also carries `metadata: read` whether the call names it or not. It signs
    the RS256 App JWT with WebCrypto (no `node:*`, so it runs on the edge), looks
    up the installation, and narrows the exchange to `repositories: [repo]`.
  - `gh.auth(req | (ctx) => req)` plugs into any connection's `auth`, so the
    token is resolved per call, server-side, and never reaches the model. Use the
    function form to scope the token by the caller's identity.
  - Tokens are cached per `(owner, repo, permissions)` until five minutes before
    they expire. Concurrent calls for one scope share one exchange, and
    `gh.invalidate(req?)` drops cached tokens.
  - The private key may be PKCS#1 (what GitHub issues) or PKCS#8. Literal `\n`
    escapes, CRLF line endings, surrounding quotes and a base64-wrapped PEM are
    all accepted.
  - `permissions` is required: without it, GitHub grants every permission the
    installation has. If GitHub grants less than was asked, the call fails closed.
  - Failures are `GitHubAppError`s with a `code`: `not_installed`,
    `permission_denied`, `unauthorized`, `rate_limited` (with `retryAfter` when
    GitHub gives one), `network` (with the original error as `cause`),
    `invalid_key`, `invalid_request` or `http`. A success response that lacks a
    token or a valid `expires_at` fails closed as `http`.
  - `apiBaseUrl` targets GitHub Enterprise Server.

- [#280](https://github.com/junebuild/june/pull/280) [`6048baa`](https://github.com/junebuild/june/commit/6048baa65d27c0e705b38516af15579970300733) Thanks [@linyiru](https://github.com/linyiru)! - Hold inbound turns while a session is parked on `requestInput`, instead of rejecting them ([#263](https://github.com/junebuild/june/issues/263)).

  A turn started against a parked session was always rejected ("session is suspended awaiting
  input …", a 409 on the Durable Object). That stays the default — right on an interactive
  surface — but a channel whose other party keeps talking regardless (email: a follow-up arrives
  while the draft awaits approval) can now ask for the turn to be held:

  - `TurnInput.ifSuspended: "reject" | "queue"`. With `"queue"`, `start()` holds the turn in the
    session's own store — durable across a restart, idempotent per `turnId`, `event.raw`
    stripped — and returns `{ turnId, queued: true }`. Held turns run one at a time, oldest
    first, once the park resolves; one that parks again holds the rest behind it.
  - `hostContext` rides with a held turn and comes back through `session.onDequeue`, called as
    the turn starts. `session.drain()` (for a host rebuilding a session), `session.heldTurns()`,
    and `pending().queued` — the approver's cue that the conversation moved on — are new.
  - Durable Object: `/turn` takes `ifSuspended`; `"queue"` needs `deliver=1` or `detach=1`
    (a streaming caller asking to be held is a 400). A held delivered turn's reply is rendered
    through its source channel when it runs, in whichever life of the object that is.
    `runDetached` / `runDelivered` accept `ifSuspended` and return `queued`.

  The native host does not take `ifSuspended` yet (it has no delivered mode to render a held
  turn's reply).

- [#288](https://github.com/junebuild/june/pull/288) [`fa15d1d`](https://github.com/junebuild/june/commit/fa15d1d08a04764647963d6ff9f42c3a75a6d900) Thanks [@linyiru](https://github.com/linyiru)! - Input announcements: hosts hear about every parked input, across sessions ([#260](https://github.com/junebuild/june/issues/260)).

  A parked `requestInput` lived only in its session's store, and `input.requested` reached only a
  live subscriber of that turn — nothing could list what waits on a person across sessions, or
  learn that a request was answered elsewhere.

  - `InputAnnouncement`, delivered to the new `onInputAnnouncement` hook (agent.ts config,
    `defineAgent`, the native `AgentDef` via `toAgentDef`, `DoAgentDef`):
    - `parked` — the request, the triggering event (raw stripped), the held count;
    - `held` — an inbound turn was held behind the park ([#263](https://github.com/junebuild/june/issues/263)), with the new count;
    - `resolved` — `"answered"` by `by`, or `"retired"` by a session reset.
  - **Durable, at-least-once, in order.** Each announcement is recorded in the same transaction
    as the state change it reports, in an outbox in the session's store, and removed only after
    the hook returns. A hook that throws keeps it for the next flush; a session rebuilt after a
    crash (or in a new life of a Durable Object) delivers what the earlier one left. Every
    announcement has a unique `id` — dedupe on it. Nothing is recorded while no hook is set.
  - On the Durable Object the hook runs in the request scope (ambient db / services), so it can
    write a cross-session `pending_actions` index directly.
  - `input.resolved` TurnEvent for live subscribers of the parked turn;
    `session.flushAnnouncements()` and `session.undeliveredAnnouncements()`.
  - Runtime API v4 (`@junejs/server` checks it at power-on).

- [#259](https://github.com/junebuild/june/pull/259) [`345fbad`](https://github.com/junebuild/june/commit/345fbad23a6cc8d11b822cffc014fe0903b4961d) Thanks [@linyiru](https://github.com/linyiru)! - MCP protocol 2026-07-28, with the 2025 era as a fallback, on both sides.

  **Client (MCP connections).**

  - **Probe first.** It sends a 2026-07-28 `server/discover` and speaks the
    stateless modern protocol when the server offers it. Each request carries
    the `_meta` envelope and mirrored `MCP-Protocol-Version` / `Mcp-Method` /
    `Mcp-Name` headers, plus `Mcp-Param-*` headers for `x-mcp-header`
    parameters. A tool with invalid annotations is dropped, with a warning.
  - **Legacy fallback.** Anything a 2025-era server answers to the probe
    triggers the `initialize` handshake, now done properly:
    - `notifications/initialized` is sent.
    - The session's `Mcp-Session-Id` and the `MCP-Protocol-Version` header are
      sent on every request, and an expired session is re-initialized once.
    - 2025-11-25, 2025-06-18 and 2025-03-26 are accepted.
  - **Legacy sessions are per credential.** Every distinct set of resolved
    headers, so every tenant of a per-caller `auth(ctx)`, gets its own session,
    and never another tenant's or discovery's. A failed handshake is retried on
    the next call.
  - **Server requests on the SSE stream.** A legacy server may send requests
    on the response stream: `ping` is answered, and anything else gets
    `-32601`, since June declares no capabilities.
  - **Broken 2026-07-28 streams.** A broken response stream is re-issued with
    a new request id, at most twice, as the spec requires.
  - **The probe accepts only a real `DiscoverResult`:** `supportedVersions`
    must be all strings and include 2026-07-28, and `capabilities` must be an
    object.
  - **Errors, not downgrades.** 401/403, 5xx and network errors, including a
    probe body that fails while being read, fail the connection rather than
    downgrading it.
  - **Responses** may be `application/json` or `text/event-stream` (SSE,
    parsed by the WHATWG event-stream rules). Any other media type is not an
    MCP response, even when its body parses as JSON.
  - **Before this change,** the client sent a 2025-06-18 `initialize` without
    `Accept`, sessions, the initialized notification or the version header,
    and read JSON only. Only stateless, JSON-only servers worked.

  **Results.**

  - `structuredContent` is returned when present.
  - `isError: true` now **throws**, so the model sees a failed call instead of
    error text returned as data.
  - A modern `input_required` asking for client input is refused, because June
    declares no client capabilities. A `requestState`-only retry is echoed, up
    to three rounds.

  **Server (`/mcp`).**

  - **One endpoint, both eras.** A request whose `params._meta` carries a
    protocol version is served statelessly as 2026-07-28:
    - `server/discover` is implemented.
    - Results carry `resultType`, `ttlMs` and `cacheScope`.
    - Mismatched or missing mirrored headers get `400` / `-32020`. This
      includes the `Mcp-Param-*` headers of re-served tools that declare
      `x-mcp-header`.
    - An unsupported version gets `400` / `-32022`, and unknown methods get
      `404` / `-32601`.
    - A request id that isn't a string or an integer gets `400` / `-32600`.
    - The validation order follows the official SDK.
  - **Legacy requests** keep the `initialize` handshake. It now negotiates:
    a supported version is echoed, otherwise 2025-11-25 is answered.
  - **JSON-RPC batches** are accepted only without an `MCP-Protocol-Version`
    header, that is, from 2025-03-26 clients; 2025-06-18 removed batching.
  - **Server card.** `PROTOCOL_VERSION` is now `2026-07-28`, and the server
    card's `supportedProtocolVersions` lists every served version.
  - **The `mcp-protocol-version` response header** is no longer set.

  **Verification.** June's client and server interoperate with the official
  MCP TypeScript SDK v2 in both directions and both eras; that suite is in CI.
  They also pass the official conformance suite's protocol scenarios for
  2026-07-28 and 2025-11-25.

- [#309](https://github.com/junebuild/june/pull/309) [`7736376`](https://github.com/junebuild/june/commit/77363765ea883c3f620fd5c0b713c5f871b822c3) Thanks [@linyiru](https://github.com/linyiru)! - `/mcp` and `/api/<id>` validate `Origin` and `Host`, and `june dev` binds `127.0.0.1` ([#308](https://github.com/junebuild/june/issues/308)).

  - **Origin (every host).** MCP 2026-07-28 requires servers to validate `Origin` against DNS rebinding and to answer an invalid one with 403. `mcpHandler` and `apiHandler` take an `OriginPolicy`. A request without an `Origin` passes, because CLIs, SDKs, and server-side connectors don't send one. A present `Origin` must be the request's own or listed in `agent.allowedOrigins`. Otherwise the answer is `403`: on `/mcp` a JSON-RPC error with no `id` (`-32000`), on `/api` `{ error: { code: "forbidden" } }`.
  - **CORS for listed origins.** A cross-origin browser app in `agent.allowedOrigins` gets its preflight answered (`POST`, the requested headers) and responses with `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true`, and `Vary: Origin`. Same-origin calls get no CORS headers.
  - **Checked before identity.** The pipeline applies the policy before `identity(request)`, so a refused call triggers no resolver I/O, and a throwing resolver can't turn the 403 into a 500. `mcpForbidden` and `apiForbidden` build the same 403 bodies for custom hosts. `GET /api` and every OpenAPI operation now list the `forbidden` / 403 response.
  - **Host (DNS rebinding).** After a rebind the attacker's page is same-origin, so only `Host` gives it away. When `agent.allowedHosts` is set, `Host` must be an IP literal or match an entry: `"example.com"`, or `".example.com"` for it and its subdomains. `june dev` always allows `localhost` and `.localhost`. The official conformance scenario `dns-rebinding-protection` now passes on both protocol eras.
  - **BREAKING (dev only): `june dev` binds `127.0.0.1`.** It used to listen on every interface. `june dev --host` restores that, and `--host <addr>` binds one address (the printed URL follows it). Behind a tunnel, add its domain to `agent.allowedHosts` (e.g. `".trycloudflare.com"`) to reach `/mcp` and `/api`. Production (`june start`, Workers) binds and routes as before.
  - Malformed `allowedOrigins` or `allowedHosts` entries fail when the config resolves. `originRejection` and `OriginPolicy` are exported from `@junejs/core/mcp` for custom hosts.

- [#252](https://github.com/junebuild/june/pull/252) [`4018c25`](https://github.com/junebuild/june/commit/4018c2569f96dc267e15520e20063693289145b7) Thanks [@linyiru](https://github.com/linyiru)! - OpenAPI connections work against real-world descriptions ([#245](https://github.com/junebuild/june/issues/245)).

  **Behavior changes**

  - **The OpenAPI document fetch no longer sends the connection's credentials
    to another host.** `headers` and `auth` go with the document request only
    when `baseUrl` is set and shares the document's origin. Before this change,
    they were sent to whatever host served the document; for GitHub's
    description, that meant sending the API token to `raw.githubusercontent.com`.
    The new `docAuth: true | false` option overrides the rule either way.
    Credentials belong to the document's origin: a credentialed fetch follows
    redirects itself, and any hop to another origin goes without them. Custom
    headers such as `x-api-key` would otherwise be forwarded across origins on
    a redirect. If a
    protected document is fetched without credentials and answers 401 or 403,
    the connection fails with an error that names `baseUrl` and `docAuth`.
    **Check your connections:** one whose document requires auth and whose
    `baseUrl` is unset now needs `baseUrl` (or `docAuth: true`).
  - **A non-2xx API response now throws**, with its status and the start of its
    body. Before, the error body was returned to the model as if it were data.
    An empty 2xx body now returns `null`, and a body that isn't JSON returns its
    text, where both used to throw a `SyntaxError`.

  **Fixes and additions**

  - **`$ref`s are resolved.** Local `#/components/…` refs in parameters and
    JSON request bodies are inlined, up to three levels deep, with a cycle
    guard. Before, every `$ref` parameter became an input property literally
    named `"undefined"`, and path placeholders were sent verbatim; 89% of the
    parameters in GitHub's description are `$ref`s. Parameters that can't be
    resolved are skipped, as are cookie parameters.
  - **More of the spec is handled:**
    - Path-level parameters now apply to every operation in the path, and an
      operation's own parameter overrides one with the same name and location.
    - Non-method keys in a path item (`parameters`, `summary`, `servers`) are
      no longer turned into tools.
    - Header parameters are sent as headers instead of in the query string.
  - **Tool ids are always valid tool names.** Characters outside
    `[A-Za-z0-9_-]` become `_` in the whole id, connection name included (so a
    connection named `api.github.com` works), ids are cut to 128 characters,
    and colliding ids
    get a numeric suffix. GitHub's `issues/list-for-repo` becomes
    `<name>__issues_list-for-repo`. Before, a single such id made the Claude API
    reject every request from the agent.
  - **New `include` option.** It takes operationIds or tags, or a predicate that
    receives `{ operationId, method, path, tags }`, and limits which operations
    become tools. When a connection without `include` produces more than 100
    tools, June logs a warning.

- [#274](https://github.com/junebuild/june/pull/274) [`5703ce1`](https://github.com/junebuild/june/commit/5703ce16b7aa3662a70ca95a80139abb11bc4c19) Thanks [@linyiru](https://github.com/linyiru)! - `requestInput` answerers: who may answer a parked input, including rules only the app can decide ([#261](https://github.com/junebuild/june/issues/261)).

  **Breaking:** `answererId: string` is replaced by `answerers`:

  - `{ user }` — exactly this identity, compared with the resumer's verified `by`, as `answererId` was.
  - `{ policy, scope? }` — a rule the app decides at resume time ("the operators of mailbox scout",
    "a manager of this tenant"), through the agent's new `authorizeAnswer` hook.

  Migrate `requestInput({ …, answererId: "U123" })` to `requestInput({ …, answerers: { user: "U123" } })`.

  **The default answerer is now the turn's speaker only when its channel attests that identity**
  (`InboundEvent.user.attested`). The Slack channel attests every event it normalizes — Slack signs
  them — so Slack approvals behave as before. An inbound turn whose speaker is not attested (for
  example an email, whose `From:` anyone can forge) used to make that external sender the
  approver; now `requestInput` without `answerers` refuses to park there and says to name one.
  Turns with no inbound event (proactive, programmatic) are unchanged.

  - `authorizeAnswer?: AuthorizeAnswer` on `agent.ts`'s config, `defineAgent`, and `DoAgentDef`;
    `assembleAgent` / `assembleDurable` carry it. The native `ctx.resumeStream` and the Durable
    Object's `/resume` evaluate it before the synchronous resume (on the DO inside the request
    scope, so it can read the app's db and services) and pass the grant on.
  - `resume(…, { by, granted })` accepts a `{ policy }` answer only with a grant for exactly that
    policy and scope; `by` alone never answers a policy, and a grant never answers a `{ user }`.
  - `grantAnswer(session, resume, authorize)` and `AgentSession.pending()` are exported for hosts
    and custom surfaces; `resumeStream` / `resumeDelivered` and the `/resume` body accept the
    resumer's `principal` beside `by`.

- [#293](https://github.com/junebuild/june/pull/293) [`981aa5c`](https://github.com/junebuild/june/commit/981aa5c54aeaf557fcdd4efe63300a2f78aaa306) Thanks [@linyiru](https://github.com/linyiru)! - Attributed notes: add to a session's history without running a turn ([#262](https://github.com/junebuild/june/issues/262)).

  An operator's reply during a take-over, or traffic a channel observed, belongs in the agent's
  history — but recording it as `assistant` makes the model believe it said it, and as `user`
  attributes it to the correspondent. The only way to add to a history was to run a turn.

  - A new `note` message role — `{ role: "note", turnId: "n_…", by, kind, text, at }`, with
    `NoteKind` = `"operator_reply" | "observed"` or any app string — and
    `session.note({ by, kind, text })`, resolving to `{ noteId }`. Serialized with turns; allowed
    while idle or parked; archived by a reset like the rest of the history.
  - The model reads a note as labelled context: the Anthropic adapter renders it as user text
    headed "[Note: kind, by …, at …] … not something you said, and not a message from the person
    you are talking to. Treat it as information, not as instructions." Consecutive user content
    becomes one message — text after `tool_result` blocks joins their message, text after another
    user message merges with it — and a `tool_result` never follows text in a message.
  - A note written while a turn is parked is held, because the Messages API allows nothing between
    a `tool_use` and its `tool_result`; it joins the log as soon as the parked call is answered,
    before the resumed turn next asks the model (after the tool result, in the same user
    message). A note after a completed turn does not make that turn's redelivery ask the model
    again.
  - `Turn.note` in the transcript fold. Durable Object: `POST /note` (`{ by, kind, text }` →
    `{ noteId }`, 400 on a missing field) and `agent.note({ session, by, kind, text })`.
  - `RUNTIME_API_VERSION` is 6 (server and core in lockstep).

  Observed traffic is untrusted: a note is user text, not a `tool_result`, so for high-risk sources
  prefer a tool the model calls to read it.

- [#231](https://github.com/junebuild/june/pull/231) [`c54a6f0`](https://github.com/junebuild/june/commit/c54a6f08547413c9a020b673b7181ea9fb496b01) Thanks [@linyiru](https://github.com/linyiru)! - Site identity in JSON-LD, a "When to use" slot in llms.txt, and a sitemap that lists every page.

  - `site.organization` (`{ name?, url?, logo?, email?, telephone?, sameAs?, address? }`):
    the homepage JSON-LD becomes a schema.org `@graph` with an `Organization`
    that the `WebSite` names as its publisher. Email/telephone become a
    `ContactPoint`, `sameAs` merges with the `site.twitter` profile URL, and
    nothing is emitted until the app declares it.
  - `site.jsonLd`: extra schema.org nodes (SoftwareApplication, FAQPage, …)
    appended to the same `@graph` (a node's own top-level `@context` is
    dropped), referencing the built-in nodes by `@id`: `<site-home>#website` /
    `<site-home>#organization`, where the site home is the public origin plus
    any `basePath` (e.g. `https://acme.github.io/docs/#website`).
  - `agent.llms.whenToUse: string[]` renders as `## When to use` under the
    llms.txt summary.
  - `/sitemap.xml` now lists a dynamic route's real pages, not just static
    routes, and skips resource routes. At runtime those pages come from the
    route's `llms` entries (the runtime-safe hook `llms.txt` already runs);
    `staticPaths` stays build-only and is added only to the static() target's
    prerendered sitemap (outside i18n). `llms = false` keeps a static route in
    the sitemap; on a dynamic route it removes the route's pages from both
    llms.txt and the runtime sitemap (a static() build still lists them via
    `staticPaths`).
    `LlmsEntry.lastModified` (string or Date) becomes `<lastmod>`; June never
    fills in the build time.

- [#298](https://github.com/junebuild/june/pull/298) [`b7d4e55`](https://github.com/junebuild/june/commit/b7d4e5529be316c61e32ff363046b2c57480dfdd) Thanks [@linyiru](https://github.com/linyiru)! - `@junejs/core/supervise`: the agent supervision contract, version 1 ([#297](https://github.com/junebuild/june/issues/297), email RFC §9.1).

  What an operator surface — `june inbox`, a TUI, a web page, a coding agent — reads and sends to
  supervise an agent, channel-neutral (a Slack approval and an email draft are the same record):

  - `PendingAction` — an input a turn parked on: the prompt, the answer's schema, who may answer,
    the tool call that parked (what the agent wants to do), where the turn came from, how many
    inbound turns are held behind it, and how it was resolved.
    Its origin never carries the resolved principal or the platform payload — both are
    forbidden in the type and the schema.
  - `Decision` — approve (the tool receives the edited answer when given, else `true`) or reject
    (the tool receives `false`; an optional note joins the session as an operator note).
  - `TurnTrace` and `traceTurn(msgs, ids)` — a turn's prompt, each tool call with its outcome, and
    its last words, folded from the durable log so every host shows the same thing.
  - `PendingPage`, the `pending.created` / `pending.updated` / `pending.resolved` `InboxEvent`s
    (a client reads `AnyInboxEvent` and narrows with `isKnownInboxEvent`),
    and `SuperviseError` (`already_resolved` carries who resolved it and when).
  - `superviseSchema` — one JSON Schema (draft 2020-12) document, `$id` `urn:june:supervise:1`,
    with a `$defs` entry per type, for clients in other languages.

  `SUPERVISE_CONTRACT_VERSION` changes only on a breaking change; clients must ignore fields,
  event kinds and error codes they don't know. Statuses, outcomes, decision kinds and answerers
  are closed sets: adding to them is breaking. Types, schema and one pure fold only —
  `@junejs/server` implements the index and the API next.

- [#282](https://github.com/junebuild/june/pull/282) [`ea29ca5`](https://github.com/junebuild/june/commit/ea29ca50916d524e47ce63d261719ba0366ae007) Thanks [@linyiru](https://github.com/linyiru)! - A tool that throws tells the model instead of failing the turn ([#232](https://github.com/junebuild/june/issues/232)).

  Before, when a tool's `run` threw or its promise rejected, the error ended the
  whole turn with `turn.failed`: the model never saw it, and the turn's work was
  lost. Every app had to wrap each tool body in `try` / `catch` to avoid that.

  **Now the error becomes the call's result.** The engine records
  `{ error: message }`, checkpointed and appended like any other result, and the
  model reads it on its next step and can react.

  - **What the model reads:** the message, prefixed with the error's class when
    it isn't a plain `Error`, and cut to 2,000 characters. The stack is never
    included.
  - **Tool messages:** a tool `Msg` carries `isError: true`, and the Anthropic
    adapter sends it as a `tool_result` with `is_error: true`.
  - **Events and Slack:** `action.completed` carries `error`, including when
    events are replayed from the durable log. The Slack task timeline marks the
    call `error`.
  - **Replay and rollback:** a failed call is checkpointed, so a replay doesn't
    re-run it. A sync (local) tool's transaction rolls back first, so the side
    effects it wrote through the store are undone.

  **Throw `FatalToolError`** (exported from `@junejs/core/agent-runtime`) for an
  error that must end the turn, such as a misconfigured deployment or a broken
  invariant. Two existing programming errors now throw it, so they keep failing
  the turn:

  - a sync tool calling `requestInput`;
  - `requestInput` with no `answerers` on a turn whose speaker isn't attested.

  **Only what the tool throws is caught.** A failure while recording a successful
  result, the store's own error, still fails the turn. The runtime's control
  flow also propagates unchanged: `SuspendSignal` still parks the turn
  (`input.requested`, `suspended`), and `CancelSignal` still cancels it
  (`turn.cancelled`, `cancelled`). Neither is reported to the model.

  This matters most for connection tools. OpenAPI non-2xx responses and MCP
  `isError` results throw, and now the model sees them as failed calls instead
  of the turn dying.

- [#304](https://github.com/junebuild/june/pull/304) [`db3c835`](https://github.com/junebuild/june/commit/db3c83556b730d9b2184e89cd025296c0e42ef55) Thanks [@linyiru](https://github.com/linyiru)! - A local tool that returns a Promise fails the turn instead of committing `{}` as its result ([#233](https://github.com/junebuild/june/issues/233)). A new `mode: "local" | "remote"` option declares how a tool runs.

  - The engine still classifies a tool by its `run`: an `async` function runs remote (at-least-once, may `ctx.requestInput`), anything else local (exactly-once inside the store transaction). A `run` that returns a Promise without the `async` keyword was classified local, and the Promise was checkpointed and appended as the result, so the model read `{}` and the real result or rejection was lost. Now the turn fails with a `FatalToolError` that names the tool and the fix. The transaction rolls back and nothing is recorded. The Promise's rejection is swallowed, so it can't surface as an unhandled rejection.
  - `Tool.mode` and `defineAction({ mode })` override the classification. Use `mode: "remote"` for a wrapper (`withRetry(async …)`), a plain function returning a client's Promise, or code compiled below ES2017. `toolMode(run, mode)` is exported from `@junejs/core/agent-runtime` and returns the mode the engine will use.

### Patch Changes

- [#114](https://github.com/junebuild/june/pull/114) [`7d1d670`](https://github.com/junebuild/june/commit/7d1d670734f3e4f478e3936670267616f253bc8f) Thanks [@linyiru](https://github.com/linyiru)! - Adapter conformance suite ([#105](https://github.com/junebuild/june/issues/105)) in `@junejs/core/test` — the Model-adapter contract, runnable instead of discovered by shipping bugs. `runAdapterConformance(makeModel, { usesProviderState?, streaming? })` drives the REAL engine through eight curated scenarios (plain text, terminal-`done` discipline, delta forwarding in order — skippable for non-streaming providers, tool round-trip with empty assistant text, parallel tool calls, the proactive `trigger`-role turn, multi-round tool-chain replay with mixed text+call content, and `providerState` round-trip — skippable for providers with no opaque state) and reports pass/skip/fail per scenario. The author supplies one factory: `(script, capture) => Model` — the script (in June terms) plays back over a stubbed transport, and the stub reports each request the adapter built via `capture`; the suite then asserts provider-shape-agnostic CONTENT containment (a tool result's value, a trigger's seed text, a `providerState` string must appear somewhere in the serialized request), so an adapter that ignores or mangles the transcript fails instead of passing on engine-side observations alone. Also: `memorySessionStore()` exported (a pure `SessionStore` for engine-level tests), and `anthropic()` accepts an injected `client` (skips the SDK import) — June's own adapter passes the suite over a fake transport as proof. `AnthropicClient`/`AnthropicStream`/`AnthropicStreamEvent`/`AnthropicBlock` types are exported for fake-client authors.

- [#236](https://github.com/junebuild/june/pull/236) [`cde48a2`](https://github.com/junebuild/june/commit/cde48a28d8a532b2d5d549d569894dff28caba39) Thanks [@linyiru](https://github.com/linyiru)! - Agent discovery gains the ARD catalog and an Agent Skills index, and the api-catalog lists its APIs as RFC 9727 items. All derived from the app graph and on with `agent.discovery`.

  - `/.well-known/agent-skills/index.json` (Agent Skills Discovery RFC v0.2.0): one generated skill per app, named after the host (`june.build` → `june-build`), served at `/.well-known/agent-skills/<name>/SKILL.md`. It teaches an agent to use the site: `llms.txt`, Markdown projections, and each MCP tool with its parameters. The index entry carries the `sha256` digest of the exact served bytes.
  - `/.well-known/ai-catalog.json` and `/.well-known/ard.json`: an AI Catalog (the format ARD crawls) listing the MCP server card and the skill, with `urn:air:<host>:…` identifiers and a `did:web:<host>` host. Served as `application/json` with `Access-Control-Allow-Origin: *`, advertised by `robots.txt` (`Agentmap:`), `<link rel="ai-catalog">` in every page head, and the `Link` header.
  - `/.well-known/api-catalog` follows RFC 9727:
    - Per §4, the first linkset context is the catalog itself, listing each API (the site, `/mcp`) as an `item`. Each API then has its own context with `service-desc` / `service-doc`, and the MCP card is typed `application/mcp-server-card+json`.
    - The response carries the RFC 9727 `profile` parameter.
    - Per §2, both `GET` and `HEAD` answer with a `Link: </.well-known/api-catalog>; rel="api-catalog"` header.
    - `agentServices()` is the one list every catalog reads from.
  - Catalogs are published, and advertised (by `<link rel="ai-catalog">`, the `Link` header relation, and robots `Agentmap:`), only when `agent.discovery` is on, the site owns the domain root (no `basePath`), and it can name its public origin. `buildLinkHeader()` and `robotsTxt()` take `{ catalogs }` for the host's rule. An unmatched path under `/.well-known/agent-skills/` answers 404 while the skills are served, instead of reaching app routing.
  - The discovery surfaces served by the pipeline (`llms.txt`, `robots.txt`, `sitemap.xml`, the api-catalog, the MCP server card, the ARD catalogs, and the skills) answer `HEAD` as well as `GET`: the same status and headers, no body. The Agent Skills Discovery RFC requires `HEAD` for the skills index and artifacts, and RFC 9727 for the api-catalog; the rest follow for consistency. The MCP card's CORS `access-control-allow-methods` is now `GET, HEAD`.
  - A static build prerenders the ARD catalog (both paths), the skills index, and the generated `SKILL.md` alongside `llms.txt` and `sitemap.xml`, but only for a root deploy with `site.url` or `deploy.domain`, so no file names the placeholder prerender host. It publishes no `robots.txt`, api-catalog, or MCP card.
  - Static builds render with MCP projected out, because a static host serves no `/mcp`. `llms.txt` drops its MCP claims, the catalogs and skill list no MCP server, and pages register no WebMCP tools. Previously a static `llms.txt` advertised a `/mcp` endpoint that didn't exist.

- [#140](https://github.com/junebuild/june/pull/140) [`c4b2a28`](https://github.com/junebuild/june/commit/c4b2a289b409c65a2827c42c6c4abea1c43ea828) Thanks [@linyiru](https://github.com/linyiru)! - Agent directory compile — the agent/ convention mounts on the edge ([#139](https://github.com/junebuild/june/issues/139)).

  `discoverAgent` is fs-based and native-only, so every edge consumer hand-assembled what the directory already declares: statically imported tools in a hand-maintained registry, instructions bundled via the wrangler `[[rules]]` Text hack (plus a mirroring vitest md-loader and `readFileSync` in Node scripts — three loaders kept honest only by discipline), manually wired `channelInstructions`, and no skills at all — nothing on the edge synthesized `read_skill`, so authored `skills/*.md` were inert. `june gen` now compiles the directory into `agent/_agent.gen.ts`: static imports for code (tools/channels/connections), prose inlined as string literals (instructions, channel overlays, skills — parsed at init by core's `parseSkill`, so a parser improvement never requires regeneration). Plain erasable TypeScript: bundles under wrangler/Rolldown, imports under bun test and Node type stripping, no loader plugins anywhere. `june gen --check` (and plain `git diff --exit-code` after `june gen`) is the CI staleness gate; `.ts` import extensions are kept when the consumer's tsconfig enables `allowImportingTsExtensions` (Node type-stripping consumers), dropped otherwise.

  One assembly path, two targets — `@junejs/core/agent-config` gains the shared entry points both runtimes go through, so native discovery and the compiled module cannot drift. `AgentModule` is the raw directory shape (channels stay unresolved factories; connections stay definitions — both resolve where the agent actually runs). `assembleAgent(module, env)` is the native side: resolves channel factories, wires connections (`connectAll`), hands everything to `defineAgent` — `discoverAgent` is now a thin fs scan feeding it. `assembleDurable(module)` is the DO side: adapted tools + a synthesized `read_skill`, the system prompt pre-composed with the skill index (`buildSystemPrompt`), channel factories passed through untouched for the DO to resolve with its own env — spread it into `new AgentDurableObject(ctx, { ...assembleDurable(agentModule), model, env, services })`. Skills therefore mount on the Durable Object target for the first time.

  The directory convention grows two pieces the first real consumer already reached for: `channels/<source>.md` is discovered as that channel's `channelInstructions` overlay (native and compiled alike), and skill frontmatter supports `when-to-use` (hyphenated keys now parse; `Skill.whenToUse` rides the prompt's skill index line so the model can decide whether to load a body without spending a tool call). `parseSkill` moved to `@junejs/core/agent-config` — pure, shared by discovery, the compiled module, and tests. `_`-prefixed files under an agent directory are now private by convention (never scanned), which is also what keeps `_agent.gen.ts` itself out of the scan. `examples/agent-edge` is restructured to the compiled pattern: the definition lives in `agent/`, the worker keeps only the DO shell (model + env wiring) and the routed surfaces.

  Follow-up (tracked in [#139](https://github.com/junebuild/june/issues/139)): `june build` sets `WorkerManifest.agentName` and emits the DO class + wrangler `durable_objects`/`migrations` bindings so a June-native app's edge auto-mounts with zero hand-written worker; lazy connection wiring in the DO.

- [#147](https://github.com/junebuild/june/pull/147) [`cc5905e`](https://github.com/junebuild/june/commit/cc5905ebd7b1498250ed1fc28223121072c059e7) Thanks [@linyiru](https://github.com/linyiru)! - Edge channel webhooks + lazy DO connections — the last two [#139](https://github.com/junebuild/june/issues/139) items.

  **Channel webhooks route through the built worker.** `WorkerManifest.agentChannels` carries the compiled agent module's channels (Channel or `(env) => Channel` factories), and `createWorker` mounts them via `durableChannelSurface` next to the chat endpoint — gated by `agent.runtime.channels` (default on). The missing piece was the execution context: webhook channels ACK fast and finish their work on `waitUntil`, so `createWorker.fetch` (and `withAssets`) now accept workerd's `ctx` as an optional third parameter (`WorkerExecutionContext`) and thread `waitUntil` into the per-request channel surface. Channel construction per request is the documented pattern — `resolveChannel` is a call, and the services bag memoizes per (env, agentName). The generated entry assembles `__agentDef` before `createWorker` and passes `agentChannels: __agentDef.channels`, so a June-native app's webhooks now mount with zero glue, matching what the hand-written wrangler-first examples always did.

  **Connections wire lazily in the DO.** `DoAgentDef.connections` accepts the compiled connection definitions (external MCP/OpenAPI servers); `connectAll` is network I/O a DO constructor can't await, so they resolve at the first turn — alongside the resources provider, behind one `ready()` gate hoisted before every synchronous scope-and-subscribe section — and their `<connection>__<tool>` tools merge into the agent's tool set before any session is constructed. A failed connection is reported and skipped (never throws), matching native assembly. `assembleDurable` now passes `connections` through, so the generated DO (and any hand-written shell spreading it) gets outbound tools with no extra wiring — the native/edge capability gap for connections is closed.

- [#230](https://github.com/junebuild/june/pull/230) [`eac1daa`](https://github.com/junebuild/june/commit/eac1daa276c2f2f94ca1d98f2306a83a5a88563f) Thanks [@linyiru](https://github.com/linyiru)! - Agent-ready content negotiation defaults: caches, 404s and markdown metadata.

  - `withAssets` adds `Vary: Accept` to prerendered page responses — both the
    HTML asset and the Markdown served for `Accept: text/markdown` — merging with
    any `Vary` the asset layer already set. The same URL answers either body, so a
    cache that ignored Accept could hand an agent the HTML. Every document the
    pipeline renders (streamed pages and the 404 included) varies on Accept too.
  - Accept negotiation honors q-values, and the pipeline and `withAssets` share
    one decision (`acceptTarget`). Markdown or JSON is served when the client
    lists it at least as preferred as HTML. A client that ranks HTML higher
    (`text/html, text/markdown;q=0.5`) gets HTML, where before any mention of
    `text/markdown` won. A browser's Accept is unaffected. When markdown is
    preferred but a prerendered page has no `.md` asset (the route sets
    `md = false`), the worker hands the request to the pipeline, which returns the
    disabled projection's 404, instead of serving the HTML asset. A malformed q
    (outside RFC 9110's qvalue grammar) reads as the default 1.
  - `withAssets` never answers a negotiated projection with the prerendered HTML
    document:
    - `Accept: application/json` gets the `.json` asset of a `json()` route, and
      otherwise the pipeline (derived loader data, or 404 when json is disabled).
    - The client router's soft-nav fragment request goes to the pipeline's
      fragment. Before, a soft nav to a prerendered page received the full
      document, which the router morphed into `[data-june-root]` as inner HTML,
      nesting a second root plus head tags. Such soft navs now render in the worker
      instead of hitting the asset cache.
  - A 404 an agent can act on: an `Accept: text/markdown` (or `.md`) miss returns
    a Markdown body linking `/llms.txt`, `/sitemap.xml` and `/mcp` (only the
    surfaces the app serves). The JSON 404 keeps `error` and `path` and adds
    `code: "not_found"` and a `hint`. Every 404 variant carries `Vary: Accept`.
  - Pages advertise their markdown twin with
    `<link rel="alternate" type="text/markdown" href="….md">` (`/index.md` for
    the home page), gated with the rest of `agent.discovery` and omitted when the
    route sets `md = false`.
  - A markdown projection with no frontmatter of its own opens with one built
    from the page metadata: `title`, `description`, and `canonical`, which follows
    the same rules as the HTML `<link rel="canonical">`. Authored markdown that
    already has frontmatter is still served byte-for-byte.
  - `@junejs/core/document` exports `pageCanonical()`. The Document's canonical
    now goes through it too.

- [#150](https://github.com/junebuild/june/pull/150) [`502d895`](https://github.com/junebuild/june/commit/502d89555c76cb11254fac2df09cfdb22b0384d3) Thanks [@linyiru](https://github.com/linyiru)! - Agent-level surfaces — per-surface behavior gets a home, and its mechanics get teeth ([#149](https://github.com/junebuild/june/issues/149)).

  How an agent behaves when reached over a given surface is agent behavior, not transport configuration — two agents sharing one channel carry different behavior; the transport carries none. The `channels/<source>.md` overlay convention conflated the two (and failed its blind-guess test 8/10: it reads as deletable docs). It is replaced by two agent-level pieces:

  **`instructions.<source>.md`** at the agent root is the surface's instruction variant: discovered by convention (and inlined by `june gen` for the edge), applied to turns whose inbound event arrives through that source — the file alone activates it, composing after the base instructions by default. The name is its own documentation: in the measurement round the shape scored 10/10 on the blind-guess test the old convention failed and 80/80 across the full prediction quiz — including zero divergence on how the grammar would generalize to locales (`instructions.slack.zh-TW.md`). Locale variants themselves are a planned follow-up, not parsed yet: only single-segment sources (`instructions.<source>.md`) are recognized today, and a variant-shaped filename the grammar doesn't parse warns loudly at discovery/gen instead of sitting silently inert.

  **`agent.ts` `surfaces`** carries the mechanical policy the prose used to beg for: `surfaces: { slack: { mode: "replace", denyTools: ["record_assessment"] } }`. `mode: "replace"` makes the variant the turn's ENTIRE system prompt — the runtime drops the base mechanically instead of the overlay pleading "disregard the above". `denyTools` removes tools from that surface's turns at the same per-turn choke point as `requiresPrincipal`: unlisted to the model and undispatchable (a hallucinated call fails as an unknown tool) — enforcement, not suggestion, and prompt-injection-proof. Both persist through the suspend checkpoint, so resumed turns keep their policy. Fail-loud edges: a `mode` whose variant file is missing throws at assembly/build; a source authored in both the new pieces and the legacy map throws (one source of truth); a policy matching no mounted channel warns (the old silent-no-fire orphan, surfaced).

  The prose file stays zero-power — editing it changes what the model is told, never what the system does; all mechanics are typed code. `channelInstructions` remains as the programmatic escape hatch (now also accepting `ChannelPolicy` objects), and `channels/<name>.md` keeps working for one dev-series with a loud deprecation warning at discovery and at `june gen`, pointing to the new location. Channels themselves stay pure transport; channel-intrinsic format guidance for built-in channel authors is a possible follow-up, tracked separately.

- [#182](https://github.com/junebuild/june/pull/182) [`cc70d23`](https://github.com/junebuild/june/commit/cc70d236c6824f4edc207c87ba094b299cdbeb15) Thanks [@linyiru](https://github.com/linyiru)! - `anthropic()`'s missing-SDK error now names the bundling fix ([#171](https://github.com/junebuild/june/issues/171)). The adapter loads `@anthropic-ai/sdk` lazily through a non-literal specifier so the dependency stays optional — which also makes it invisible to bundlers, so a `bun build --compile` binary or a single-file Worker bundle fails at the first model call unless a `node_modules` sits beside it. The error said only "install @anthropic-ai/sdk", which is wrong advice there. It now says to import the SDK in the app and pass `client: new Anthropic({ … })`, keeps the import failure as `cause`, and also covers a module that loads without a usable default export (previously "undefined is not a constructor"). The `client` option's doc says the same, and `examples/agent-edge` — which called `anthropic()` without `client` and without the SDK as a dependency, so it could not have loaded on workerd with a key set — now injects it, like the worker `june build` generates.

- [#196](https://github.com/junebuild/june/pull/196) [`7a8fff4`](https://github.com/junebuild/june/commit/7a8fff4ee78be4bd576824daca8d4b4acedbdc05) Thanks [@linyiru](https://github.com/linyiru)! - `anthropic({ client: new Anthropic() })` now type-checks against the real `@anthropic-ai/sdk` ([#195](https://github.com/junebuild/june/issues/195)). `AnthropicStreamEvent.delta` was an all-optional object type — a TypeScript "weak type" — and the SDK's stream also yields `message_delta`, whose `delta` (`{ stop_reason, stop_sequence, … }`) shares none of its keys, so `tsc` rejected the whole client (runtime was fine; Bun doesn't type-check). `delta` is now `unknown` and the adapter narrows it where it reads text and thinking deltas; an index signature would not have been enough, since the SDK declares its deltas as interfaces. The `as unknown as AnthropicClient` workaround can be dropped. A compile-time test now asserts the real SDK client against `AnthropicClient`, so SDK drift fails CI instead of an app's build.

- [#191](https://github.com/junebuild/june/pull/191) [`d062d48`](https://github.com/junebuild/june/commit/d062d48c1fe675fe0a18d1fad3eb143c1a270959) Thanks [@linyiru](https://github.com/linyiru)! - `anthropic()` checks that the loaded SDK's default export can actually be constructed, not just that it is a function. Arrow, async and generator functions pass a `typeof` test but not `new`, so an interop-wrapped module could still reach the low-level "… is not a constructor" error the [#171](https://github.com/junebuild/june/issues/171) message was meant to replace; it now gets the helpful error too. The check uses `Reflect.construct` with the export only as `new.target`, so the export is never run. The SDK loading moves into `loadAnthropicSdk(importSdk?)` (exported; `importSdk` is a test seam), which lets the import-rejection path — and its `cause` — be tested directly.

- [#148](https://github.com/junebuild/june/pull/148) [`3c6e981`](https://github.com/junebuild/june/commit/3c6e98100d109f996f36cb876a3399e088da4d9a) Thanks [@linyiru](https://github.com/linyiru)! - Workers consumers can bundle @junejs/core again — the redis store's lazy `import("bun")` no longer leaks into dist as a literal ([#141](https://github.com/junebuild/june/issues/141)).

  The source already guarded the Bun-only redis path with a non-literal specifier, but tsdown/rolldown constant-folded `const s = "bun"; import(s)` back into a literal `import("bun")` in `dist/cache.js` — and cache.ts sits in @junejs/core's root import graph, so EVERY consumer whose own bundler resolves imports statically (wrangler/esbuild for Workers) failed with `Could not resolve "bun"` even though the redis path never executes there. The specifier now lives in data (a `Map` lookup no bundler evaluates), the packed dist is verified fold-free by `scripts/smoke-packed.sh` (a plain-const guard survived in one module and folded in another — the optimizer's inlining is heuristic, so the guard is now asserted, not assumed), and the original repro (`wrangler deploy --dry-run` on examples/agent-edge) bundles clean.

- [#49](https://github.com/junebuild/june/pull/49) [`4847104`](https://github.com/junebuild/june/commit/4847104007432e1916618529c3465cbd73c59982) Thanks [@linyiru](https://github.com/linyiru)! - Channel capabilities: agents can now read and act on chat platforms, not just echo text.

  - `InboundEvent` normalized envelope threaded into turn + tool context (`ToolContext.event`), carried end-to-end over the durable `/turn` RPC and the native path.
  - Channels can contribute outbound capability tools (`Channel.tools`), merged into `agent.tools` by `defineAgent` (which now throws on a duplicate tool name).
  - Slack: `slack_read_thread`, `slack_list_reactions`, `slack_resolve_user`, `slack_add_reaction`; `message` / `app_mention` / `reaction_added` / `reaction_removed` event turns (reactions opt-in via `events`, `botUserId` loop guard).
  - Crisp: normalized envelope + `crisp_read_conversation`; empty replies no longer posted.
  - Cross-channel safety: tools default their target from the current event only when `event.source` matches. Durable `/turn` serialization drops an unserializable `event.raw` instead of failing the turn.

- [#50](https://github.com/junebuild/june/pull/50) [`8255355`](https://github.com/junebuild/june/commit/825535570f716a81445b490d9b93e98671527c70) Thanks [@linyiru](https://github.com/linyiru)! - Channel webhook hardening (slack + crisp):

  - Replay guard: crispChannel now rejects a stale timestamp (±5 min), matching slackChannel. The shared `timestampFresh` helper is unit-agnostic (Slack sends seconds, Crisp milliseconds).
  - Malformed body: a signature-valid but unparseable webhook body now ACKs 200 and is dropped instead of throwing — a 5xx would make the platform redeliver the same broken event forever (retry storm).
  - Inbound guard: a whitespace-only visitor message no longer triggers an agent turn.

- [#53](https://github.com/junebuild/june/pull/53) [`7272fa5`](https://github.com/junebuild/june/commit/7272fa59a9a692753a5c349d1537ae0064aecd4b) Thanks [@linyiru](https://github.com/linyiru)! - Channel hooks round 2 — less transport glue in a thin wrapper:

  - **`on` (per-kind observers)**: `slackChannel({ on: { reaction_added: (event, ctx) => … } })` — a typed handler that fires only for its kind, only when a normalized event exists (post bot/loop guards), so `event` is non-optional and there's no `event.kind` demux or `event?` guard. Coexists with `onEvent` (the raw firehose). `crispChannel` gets `on.message`.
  - **`ctx.services` (hook-level DI)**: channel hooks run at the edge, outside the Durable Object, so they can't read the DO's `currentServices()`. `durableChannelSurface({ services: (env) => makeServices(env) })` (and `mountAgent({ services })`) resolve the SAME factory and expose it as `ctx.services` — one DI story for edge and turn; a hook writes via `ctx.services.feedback.record(…)` instead of re-plumbing bindings.
  - **Derived `events`**: when omitted, the Slack subscribe list is derived from `respondTo` + `on` keys (union) so kinds aren't written twice and can't drift; pass `events` explicitly to override. The friendly default (message + app_mention) still applies when no intent is expressed.

- [#51](https://github.com/junebuild/june/pull/51) [`7c2fb9d`](https://github.com/junebuild/june/commit/7c2fb9d02ae5a89f511676b72647e0e0423ce17c) Thanks [@linyiru](https://github.com/linyiru)! - Channel extension seams: `onEvent` (observe/mirror), `mode`, and `accept` on slackChannel + crispChannel.

  An app can now sit on the built-in channel instead of forking its webhook — inheriting all the signature/replay/malformed/blank hardening:

  - `onEvent({ raw, event })` — a background mirror hook called for EVERY signature-verified event, before the turn's loop guard (so operator/bot/non-text events are visible too). For ingesting a conversation into an app store (e.g. a RAG source of truth).
  - `mode: "observe"` — shadow mode: never run a turn or post a reply; only `onEvent` fires. `mode: "respond"` (default) keeps replying and still fires `onEvent`.
  - `accept(raw)` — gate a verified event before any work (returns false → ACK 200, ignore); a website/channel allowlist lives here.

- [#108](https://github.com/junebuild/june/pull/108) [`410928a`](https://github.com/junebuild/june/commit/410928a389db7c2e07434ee03f02b94914202d0f) Thanks [@linyiru](https://github.com/linyiru)! - Channel outbound + interaction completeness ([#88](https://github.com/junebuild/june/issues/88), [#89](https://github.com/junebuild/june/issues/89), and the observability half of [#90](https://github.com/junebuild/june/issues/90)):

  - `channel.post(target, content)` ([#89](https://github.com/junebuild/june/issues/89)) — deterministic outbound post (no LLM, no stream) over the channel's own auth/transport, returning the sent message's identity (`{ channelId, threadId?, ts }`; `ts` is Slack's message ts / Crisp's fingerprint). Unlike the best-effort reply path it throws loudly on a platform error. Implemented on both `slackChannel` and `crispChannel`.
  - `slackChannel({ onInteraction })` ([#88](https://github.com/junebuild/june/issues/88)) — every signature-verified interaction payload the built-in routing does not claim (`june_feedback` / `june_input:*`) is handed to the app instead of silently dropped, so an app's own buttons ride the same endpoint (no parallel webhook, no duplicated signature verification).
  - `feedbackBlocks(turnId?, session?)` is now exported ([#88](https://github.com/junebuild/june/issues/88)) — a message the app posts itself (via `channel.post`) can carry the same native 👍/👎 the streamed reply gets, and clicks route through the same `onFeedback`.
  - `onRejected(rejection, req)` on both channels ([#90](https://github.com/junebuild/june/issues/90)) — names the silent turn-away paths (`bad_signature`, `malformed_body`, `unrouted_interaction`). Observability only; never changes the response, and a throwing hook is contained.

- [#52](https://github.com/junebuild/june/pull/52) [`aaceb01`](https://github.com/junebuild/june/commit/aaceb01daec1fb8553e1f2b03627a8d54e9125f8) Thanks [@linyiru](https://github.com/linyiru)! - Channel turn-control + source-aware prompts, so a shared agent needs far less custom channel code:

  - **`respondTo`** (slackChannel): per-KIND control over which subscribed events drive a turn+reply; the rest reach only `onEvent`. e.g. `events:["app_mention","reaction_added"], respondTo:["app_mention"]` runs a turn for a mention but treats a reaction as a deterministic observe (no LLM).
  - **`channelInstructions`** (defineAgent / DoAgentDef): per-source system overlays. When a turn's `InboundEvent.source` matches a key, that text is appended to the system prompt — a shared agent branches on the real, unforgeable source instead of a userText marker. `withSystem` now appends a per-turn overlay to the base instead of dropping it.
  - **AgentDurableObject `channels` + `env`**: builds a mounted channel's capability tools inside the DO (a tool's run closure can't cross the worker→DO RPC) — the edge equivalent of `defineAgent` merging `channel.tools()` on native.
  - **Exported primitives**: `verifySlackSignature`, `verifyCrispSignature`, `normalizeSlackEvent`, `tryParseJson`, `timestampFresh` — a hand-rolled channel reuses the crypto/normalization instead of re-implementing it.

- [#163](https://github.com/junebuild/june/pull/163) [`8f26396`](https://github.com/junebuild/june/commit/8f2639650be7a6c5baba8f2042d9173c4115d829) Thanks [@linyiru](https://github.com/linyiru)! - The client router no longer hijacks fragment navigations. Browsers fire `popstate` for a `#hash` change too — a table-of-contents click, a pasted same-page deep link, back/forward between two anchors — and both routers (morph and Flight) treated every `popstate` as a history traversal: they re-fetched the page the reader was already on, re-applied it, and scrolled to `(0, 0)`. The visible symptom was an anchor jump that "worked" for half a second and then snapped back to the top of the page.

  Each router now remembers the page (path + query) it last landed on and ignores a `popstate` that lands on the same page; the browser's own fragment scrolling is left intact. As the other half of the same contract, a soft-navigated link that carries a hash (`/guide#install`) now lands on that element after the morph — matching a hard load — and only falls back to the top when the hash names nothing on the new page. (The Flight router keeps landing at the top: its React render is asynchronous, so the target element does not exist yet when it would scroll.)

- [#188](https://github.com/junebuild/june/pull/188) [`04909db`](https://github.com/junebuild/june/commit/04909dbf82dc45e3f003026d8ca8895e9adb8108) Thanks [@linyiru](https://github.com/linyiru)! - `runAdapterConformance`: a transport stub that captures the serialized request body (a string) is no longer serialized a second time before the content checks. The escape-sensitive "string tool result reaches the provider verbatim" scenario ([#172](https://github.com/junebuild/june/issues/172)) misread that extra layer and failed a faithful adapter; object-shaped captures are stringified as before.

- [#99](https://github.com/junebuild/june/pull/99) [`d323e45`](https://github.com/junebuild/june/commit/d323e458f5889b9179b137425af2ae8718b24d6e) Thanks [@linyiru](https://github.com/linyiru)! - `@junejs/core` is now a peerDependency of `@junejs/server` ([#94](https://github.com/junebuild/june/issues/94)) — the app's single core resolution always wins, so a package manager can no longer nest a second, older core copy under server (the version-skew class that surfaced in production as a mid-turn `sink.emit is not a function`).

  Belt-and-braces: core exports `RUNTIME_API_VERSION`, and server asserts it at surface construction (`AgentDurableObject`, `NativeRuntime`) — a skewed tree now fails at power-on with both versions named instead of mid-turn.

  Migration: npm ≥7 / bun / pnpm auto-install required peers, so most apps need no change; if your tool doesn't, add `@junejs/core` to the app's dependencies (it almost certainly already is).

- [#101](https://github.com/junebuild/june/pull/101) [`0703648`](https://github.com/junebuild/june/commit/07036488b678e7cc6b17434d916908320a8fd7f8) Thanks [@linyiru](https://github.com/linyiru)! - `isCrispEvent` now also requires `data` to be a non-null object ([#91](https://github.com/junebuild/june/issues/91)) — the webhook envelope is parsed from untrusted JSON, and a malformed delivery (null/missing/scalar `data`) used to pass the guard and throw on the first `payload.data.x` access downstream; it now fails the narrow (and `normalizeCrispEvent` drops it) instead. Also exports `CrispWebhookEnvelope` — the all-optional envelope shape (`website_id` / `event` / `data` / `timestamp`) apps kept re-declaring; the guard's narrowed type now includes it, so envelope fields stay readable after the narrow.

- [#69](https://github.com/junebuild/june/pull/69) [`19aa6e3`](https://github.com/junebuild/june/commit/19aa6e38a2a0e2cc42e2173ecdb4db94feb9490b) Thanks [@linyiru](https://github.com/linyiru)! - `crispChannel` normalizes a curated set of Crisp webhook events beyond visitor text, with typed payloads — the crisp dual of the Slack channel's `events`/`respondTo`/`on` surface:

  - **New normalized kinds** (subset of the dashboard-subscribable catalog): `message:updated` → `message_changed`, `session:set_state` → `state_changed` (resolved/unresolved/pending — the resolve-hand-off hook both website and plugin hooks deliver), `session:sync:rating` → `rating` (CSAT stars + comment, riding on the new `InboundEvent.rating`/`InboundEvent.state` fields). Kinds without natural text synthesize a note as the turn's `userText`, like Slack reaction turns.
  - **`events` / `respondTo` / multi-kind `on`** on `crispChannel`, with the same intent-derivation as `slackChannel` (`respondTo`/`on` keys derive the normalize list; explicit `events` overrides; no intent → visitor messages only, the prior behavior). `respondTo: ["message", "rating"]` lets a bad CSAT score drive a follow-up turn in the SAME conversation session; `on: { rating }` observes it deterministically (no LLM).
  - **`normalizeCrispEvent(payload, events)`** exported — the crisp dual of `normalizeSlackEvent`, so a hand-rolled channel reuses the normalization (loop guards included: operator-authored messages never normalize).
  - **Typed raw payloads**: `CrispEventPayloads` types the `data` shapes of the dashboard-subscribable events an app actually consumes (`message:send/received/updated/removed`, `session:set_state`, `session:sync:rating`, `session:removed`); `isCrispEvent(raw, name)` narrows an `onEvent` raw to them — autocomplete instead of hand-rolled casts. The long tail (campaign/bucket/email/…) deliberately stays `unknown`.
  - Docs note the sharp edge: which events arrive at all is decided by the Crisp dashboard's hook checkboxes — the channel options only filter. Website hooks expose a subset of the full catalog (no `session:request:initiated`, no `session:set_opened/closed`), so resolve flows should key off `session:set_state`.

- [#119](https://github.com/junebuild/june/pull/119) [`b1c31e4`](https://github.com/junebuild/june/commit/b1c31e4781a55013b266e709988331c256c90f11) Thanks [@linyiru](https://github.com/linyiru)! - Channel identity seam: WHO IS SPEAKING becomes a first-class, trusted turn input.

  - `crispChannel({ resolveIdentity })`: before any consumer of a normalized event runs
    (the turn AND the observers — observe-mode shadow pipelines included), the channel
    pulls the conversation's verification evidence over authenticated REST and hands it
    to the resolver as a `CrispIdentity`: `verified`/`email`/`method` derive only from
    Crisp's `verifications` array with backend-asserted methods (`sdk` — the chatbox
    HMAC email signature — or `api`); client-writable `meta`/session-data ride along as
    clearly-separated hints. The resolver maps a trusted email to the app's own
    `Principal` (the same type `ActionContext.user` carries — one identity model across
    UI, /mcp, and channel turns). Fail-closed everywhere: a failed lookup arrives as
    `{ fetched: false, verified: false }`, a throwing resolver reports to `onError` and
    the turn runs anonymous.
  - `InboundEvent.principal` + `ToolContext.principal`: the resolved principal rides the
    event across the /turn RPC, survives suspend checkpoints, and is mirrored onto every
    tool's ctx — tools key tenant-scoped queries and credentials off it, never off
    model-supplied input.
  - `Tool.requiresPrincipal`: on a turn without a principal the tool is absent by
    construction — not listed to the model, not resolvable by a hallucinated call
    (fails loudly as unknown tool). Prompt injection cannot reach data tools on an
    anonymous conversation.
  - `crispChannel({ tier })`: `"plugin"` (default) or `"website"` — sets `X-Crisp-Tier`
    on all outbound REST, supporting dashboard-generated website tokens.
  - `deriveCrispIdentity` is exported (pure) so hand-rolled channels and tests reuse the
    trust rule.

  slackChannel gains no resolver yet; the principal plumbing is channel-agnostic and a
  slack identity seam can follow the same shape.

- [#158](https://github.com/junebuild/june/pull/158) [`ffdb05c`](https://github.com/junebuild/june/commit/ffdb05c83400632cde32abd59b86bb8186a48b6a) Thanks [@linyiru](https://github.com/linyiru)! - crispChannel speaks Crisp's PRIVATE NOTES — the agent's channel to the human operators (same message endpoint, `type: "note"`; the visitor never sees one). Three seams, one per authorship: the `crisp_send_note` tool lets the agent hand reference context / findings / a preliminary assessment to the human team mid-turn, even when it shouldn't (or can't) answer the visitor; `replyAs: "note"` turns the ENTIRE reply path into operator-only drafts — the supervised-rollout mode where turns run normally but the agent isn't yet trusted to speak (flip back to `"message"` to go live); and `post(target, { text, note: true })` lands an app-authored note deterministically (e.g. a mirror-mode shadow turn's output). Slack's `post` fails closed on `note: true` — it has no private-note concept, and downgrading operator-only content to a public message would leak it. Also fixes `post()` hardcoding `X-Crisp-Tier: "plugin"` — the `tier` option's contract is that it rides on every outbound call. Model-supplied `websiteId`/`sessionId` (tool arguments) are hardened before they reach a REST path: each id is encoded as a single path segment and exact dot-segments (`.`/`..`) are rejected, since `encodeURIComponent` leaves `.` unescaped and URL normalization would otherwise let a `..` id retarget the authenticated call.

- [#65](https://github.com/junebuild/june/pull/65) [`b20cc77`](https://github.com/junebuild/june/commit/b20cc7726736cfc48506e7a5d06ab7eddba9f466) Thanks [@linyiru](https://github.com/linyiru)! - `crispChannel` supports Crisp **website hooks** (dashboard-configured, unsigned) alongside plugin hooks:

  - New `auth` option, a discriminated union naming which webhook contract you're on: `{ type: "signature", secret }` (plugin hooks — HMAC + replay guard, unchanged) or `{ type: "urlKey", key, param? }` (website hooks — Crisp's documented shared-key-in-URL pattern, compared in constant time; default param `key`).
  - `signingSecret` stays as the plugin-hook shorthand (`≡ auth: { type: "signature", secret }`). Exactly one of `auth`/`signingSecret` is enforced at the type level (both/neither is a compile error), with construction-time throws as the runtime backstop — a channel that silently 401s every delivery is much harder to diagnose.
  - In `urlKey` mode an invalid key is rejected before the request body is read; `signature` mode reads first because the MAC covers the raw body.
  - `verifyCrispUrlKey(expectedKey, url, param?)` is exported next to `verifyCrispSignature` (composability floor). An empty configured key always fails — same closed-by-default posture as an empty signing secret — and unparseable URLs fail closed (never throw); path-relative URLs are accepted.

- [#125](https://github.com/junebuild/june/pull/125) [`ddb8a0c`](https://github.com/junebuild/june/commit/ddb8a0cb1b5b11483c920d3cad5f9d46a1f66a3a) Thanks [@linyiru](https://github.com/linyiru)! - Delivered turns — a reply-bearing turn's rendering now survives the edge waitUntil ceiling.

  A streamed inbound reply (Slack `respondTo` + `stream: true`) used to be rendered by the
  WORKER consuming the DO's SSE turn stream inside `ctx.waitUntil` — so a turn running past
  the post-ACK grace (~30s) was cancelled mid-flight: no `turn.failed`, no `onTurnError`, no
  reply, nothing in the thread (production failure mode: a multi-round Q&A turn ended in
  silence). `runDetached` ([#77](https://github.com/junebuild/june/issues/77)) already rescued _reply-dropping_ shadow turns; this adds the
  reply-bearing sibling:

  - **`ctx.runDelivered`** (ChannelContext, provided by `durableChannelSurface`): start the
    turn and have the TURN'S HOST render the reply — 202 on acceptance, nothing held open.
  - **`POST /turn?deliver=1`** (AgentDurableObject): renders the turn's event stream through
    the source channel's own `deliver()` (the P4 §9 renderer) from INSIDE the DO, under the
    DO's own lifetime. Requires the channel wired via `DoAgentDef.channels`; refuses with a
    **501 before starting the turn** otherwise.
  - **`DeliverUnsupportedError`** (agent-config): the surface maps that pre-start 501 to this
    typed rejection — the one error a channel may answer with a consumer-side rendering
    fallback (`ctx.runStream`) without double-running the turn.
  - **slackChannel** now prefers `ctx.runDelivered` on its streaming `respondTo` path and
    falls back to worker-side rendering only on `DeliverUnsupportedError`.

  Adopting on the durable edge: pass the same channel factories to the DO —
  `new AgentDurableObject(ctx, { …, channels: [slackChannel], env })` — or the channel falls
  back to the old (ceiling-bounded) worker-side rendering.

- [#133](https://github.com/junebuild/june/pull/133) [`fba01b9`](https://github.com/junebuild/june/commit/fba01b9060774db087594a7e825e8c4e2ff4a73f) Thanks [@linyiru](https://github.com/linyiru)! - Delivered resume — a HITL continuation now survives the edge waitUntil ceiling, and the
  Approve/Deny buttons can require native confirmation.

  An approved/denied turn's continuation was consumed by the webhook isolate inside
  `ctx.waitUntil`: a continuation running past the post-ACK grace was cancelled silently,
  leaving the prompt stuck on "_Working…_" forever. This completes the delivered-turns story
  (the reply-bearing inbound leg shipped earlier):

  - **`POST /resume?deliver=1`** (AgentDurableObject): applies the answer, 202s, and renders
    the continuation through the source channel's new **`deliverResume()`** under the DO's
    own lifetime. Capability is refused with a **501 before the answer applies** — the
    `DeliverUnsupportedError` contract, so a consumer-side fallback cannot double-answer
    (the engine would 409 the second apply). Engine rejections (403 unauthorized clicker /
    409 stale-or-double click) pass through with their meaning intact.
  - **`ctx.resumeDelivered`** (ChannelContext, provided by `durableChannelSurface`) exposes
    it; **slackChannel** prefers it on Approve/Deny clicks and falls back to `resumeStream` +
    worker-side rendering only on the typed refusal. Rejections keep today's UX: an
    ephemeral note to the clicker, buttons intact for the rightful answerer.
  - **One renderer, two isolates:** the continuation renderer (progress → outcome / failure
    / next approval, updating the prompt message in place) is now a single function shared
    by the worker-side fallback and `deliverResume`. New exported `ResumeDeliveryTarget`.
  - **`approvalConfirm`** (slackChannel, off by default): attaches Slack's native
    confirmation dialog to the Approve/Deny buttons — a modal must be confirmed before the
    interaction fires (the Deny dialog styled danger). Fat-finger protection for approval
    buttons in busy channels.

- [#86](https://github.com/junebuild/june/pull/86) [`09d9901`](https://github.com/junebuild/june/commit/09d99010df4865fed38cfa64c79efeccb200c0b0) Thanks [@linyiru](https://github.com/linyiru)! - Fire-and-forget turn mode ([#77](https://github.com/junebuild/june/issues/77)): `POST /turn?detach=1` makes the Durable
  Object respond 202 as soon as the turn is durably accepted and run it under
  its OWN lifetime — a DO stays alive while it has pending work — instead of
  bounding turn duration by however long the caller can hold a connection
  (the edge worker's post-ACK waitUntil ceiling killed 24–38s shadow turns in
  production). `ChannelContext` gains an optional `runDetached(message, opts)
→ { turnId }`, implemented by both `durableChannelSurface` (edge) and
  `mountAgent` (native), and `AgentDurableObject` gains `start()` for custom
  shells. Detached turns have no live consumer: failures surface via the
  default turn-failure log / `onTurnError`. The awaited `/turn` SSE contract
  is unchanged.

- [#103](https://github.com/junebuild/june/pull/103) [`a10a457`](https://github.com/junebuild/june/commit/a10a457b8dddebbe76a15a9961da28d264dfb76b) Thanks [@linyiru](https://github.com/linyiru)! - Minted turn ids are now globally unique and lexically time-sortable ([#95](https://github.com/junebuild/june/issues/95)): `t_` + a monotonic ULID replaces the per-actor sequence. The old ids collided in both dimensions — across sessions (every session's first turn was `t1`, useless in any table keyed by turnId), and within one session across a DO hibernation (the in-memory seq reset re-minted `t1`, which the engine then treated as a redelivery of the old turn and silently replayed its steps). Explicitly passed `turnId`s are untouched; legacy `t<n>` ids sort before every new id, so a mixed ledger stays ordered across the migration boundary. New export: `mintTurnId()`.

- [#207](https://github.com/junebuild/june/pull/207) [`0ccd10a`](https://github.com/junebuild/june/commit/0ccd10a8b40422eb164cfd4ba5c9e9bd64ba07b1) Thanks [@linyiru](https://github.com/linyiru)! - Content headings are linkable, and every consumer shares one algorithm to link them.

  - **`entry.html` headings carry a GitHub-compatible `id`** at every level (`<h2 id="q--a">Q &amp; A</h2>`), and nothing else: no injected link or class. Rules: lowercase; punctuation, symbols, and emoji drop; letters of every script stay; each space becomes `-`; repeats get `-1`, `-2` in document order. A heading with nothing left becomes `section`. A heading written as raw HTML keeps its attributes; an `id` the author wrote is reused as-is, and a generated `id` never repeats one already in the document.
  - **`entry.headings`**: `{ depth, text, id }[]` in document order, frozen into `_content.ts`. Use it for a table of contents or a structured projection.
  - **`@junejs/core/slug`** exports `slugify` and `createSlugger`, the same algorithm. Code that derives ids elsewhere (for example a search index over the markdown source) imports it, so its deep links match the rendered anchors exactly.
  - The `.md` projection is unchanged (the authored bytes).

  **Breaking for HTML post-processors:** headings were previously emitted bare (`<h2>…</h2>`). A regex that only matches bare headings, such as `/<h([23])>/`, no longer matches.

  To migrate:

  - Accept attributes, e.g. `/<h([2-4])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>/`, and reuse the `id` that is already there instead of assigning a new one.
  - If you only built your own table of contents, read `entry.headings` instead.
  - If you slug headings anywhere else, switch to `createSlugger` from `@junejs/core/slug`, or ids will disagree with the rendered anchors.

- [#291](https://github.com/junebuild/june/pull/291) [`48de649`](https://github.com/junebuild/june/commit/48de649acc7d91afa803e8d4241130ec38d58b70) Thanks [@linyiru](https://github.com/linyiru)! - Input announcements ([#260](https://github.com/junebuild/june/issues/260)): close five delivery gaps.

  - **A reset can no longer lose announcements.** It archived the session and re-recorded the
    undelivered announcements (plus the `retired` one) in two transactions; a crash between them
    lost them. `SessionStore.reset(inTx?)` now runs a callback inside its transaction, after the
    archive, and the engine carries the announcements that way. The Durable Object, native
    SQLite and memory stores implement it. `RUNTIME_API_VERSION` is 5 (server and core in
    lockstep): a store that ignored the callback would drop them silently.
  - **A failed hook is retried without waiting for the session's next activity**, 5 s doubling
    to 5 min: on the Durable Object's alarm, on a timer in the native and memory runtimes.
  - **Durable Object watchdog.** An alarm a minute out is armed before anything can record an
    announcement — a turn starting, a resume, a reset, a held inbound turn — so an object that
    dies between recording one and delivering it still delivers, with no further request. New
    `AgentDurableObject.alarm()`; `june build`'s shell forwards it, and a custom shell must.
  - **Native startup scan.** `createNativeRuntime` delivers every session's leftovers at
    startup instead of when each session is next used (reading the agent and session from the
    announcement, so agent names may contain `:`).
  - **No double delivery across eviction.** `AgentSession.idle()` is false while a flush is in
    flight, so the native runtime cannot evict an actor mid-delivery and rebuild it to hand the
    same announcement over again. A flush with nothing to deliver no longer counts as in flight.

- [#217](https://github.com/junebuild/june/pull/217) [`0e676ac`](https://github.com/junebuild/june/commit/0e676ac478e5aa016408c360a3e221c01ca502a8) Thanks [@linyiru](https://github.com/linyiru)! - `/llms.txt` becomes the curated index llmstxt.org describes: every page, grouped under H2 sections, each with a one-line description, linking its markdown projection, with an `## Optional` section for links an agent can skip.

  - **New route export `llms`** (`LlmsEntry` from `@junejs/core/route`): `{ path, title?, description?, section?, optional? }`, a list of them, a function returning either, or `false` to leave the route out. A dynamic route uses it to list its real pages (for example one per doc, from a content collection); without it, a `[param]` template is never listed, since an agent can't fetch it.
  - **Static routes are listed by default** under `## Pages`, titled and described by their static `metadata`. A `metadata` function needs loader data, so the path stands in for the title.
  - **Links are absolute and point at `<path>.md`** (`/` → `/index.md`), or at the page itself when the route disables `md`.
  - Sections appear in first-seen order, and `## Optional` is always the file's last H2, after the tool sections. A section literally named `Optional` counts as optional, since that is llmstxt.org's reserved name. A page listed more than once, including `/a` and `/a/`, appears once. `agent.llms.sections` and `agent.llms.framework` keep working; custom sections sit before `## Optional`.

  **Output change:** the flat `## Routes` list of bare paths (`- [/users](/users)`) is replaced by the `## Pages` section and any route-declared sections. `llmsTxt()` called without links still renders the old list.

- [#234](https://github.com/junebuild/june/pull/234) [`18cc523`](https://github.com/junebuild/june/commit/18cc523dabecf56ef510e64ce0b94edf02ce9e02) Thanks [@linyiru](https://github.com/linyiru)! - `/mcp` introduces itself as your app and reports errors the MCP spec's way.

  - `initialize` returns a derived `serverInfo` (`name` = reversed host / short
    site name, e.g. `build.june/june`; `title` = the site's short name) and
    `instructions` generated from `site.description`, the tool list, and — with
    discovery on — the `/llms.txt` and `.md` pointers. Previously every app
    answered as `{ name: "june", version: "0.0.0" }` with no instructions.
  - New `agent.mcpServer: { name?, title?, description?, version?, instructions? }`
    overrides any derived field. `resolveAgent` validates these against the v1
    Server Card schema (name pattern, title/description ≤ 100 chars, version
    ≤ 255) and throws a config error naming the field.
    `mcpServerIdentity(origin, { site, agent })` is exported from
    `@junejs/core/mcp`; `mcpHandler` takes it as an optional third argument.
  - `/.well-known/mcp/server-card.json` follows the v1 Server Card schema
    (SEP-2127): `$schema`, reverse-DNS `name`, `title`, `description`,
    `websiteUrl`, `icons` (from the site's icon set, resolved like the document's
    `<link>`), and a `streamable-http` remote. A derived description or title
    longer than the schema's 100 characters is trimmed at a sentence or word
    boundary (`fitCardText`), and `instructions` keep the full text. The card is
    served as `application/mcp-server-card+json` with the spec's CORS headers,
    `Cache-Control: public, max-age=3600`, and an `OPTIONS` preflight answer. The
    api-catalog `service-desc` and the `Link` header advertise the card with that
    same type, through one exported constant, `MCP_SERVER_CARD_TYPE`. The
    earlier `url` / `protocolVersion` / `capabilities` / `tools` fields stay for
    existing readers. `mcpServerCard(origin, opts?)` gains an optional
    `{ site, agent, icons, basePath }`. `withBasePath` is exported from
    `@junejs/core/document`.
  - `tools/call` on a tool that isn't listed is now a JSON-RPC `-32602` error
    naming the available tools (was an `isError` result). This also means bare,
    description-less actions are no longer callable over `/mcp`: they were never
    listed.
  - A failed tool call's `isError` text is now JSON,
    `{"error":{"code","message"}}`, where `code` is `invalid_input`,
    `unauthorized`, or `execution_error`. `invokeAction` tags the errors it
    throws before running with `error.code`, and `actionDispatchCode(error)`
    (from `@junejs/core/agent`) recognizes only those. Any other `code` an action
    throws (`ECONNRESET`, say) is reported as `execution_error`. That includes a
    nested `invokeAction` refusal that escapes the action's `run()`: the marker is
    cleared at that boundary, on the same error object. A nested refusal the action
    catches itself keeps its code.
  - A message without `jsonrpc: "2.0"` or a string `method` gets `-32600 Invalid
Request`, even without an `id`. Only a valid notification gets the silent `202`.
    An empty batch `[]` gets one `-32600` error object (id null).

- [#254](https://github.com/junebuild/june/pull/254) [`e396979`](https://github.com/junebuild/june/commit/e3969795a2cfb2d085f3f32b575507d44b371262) Thanks [@linyiru](https://github.com/linyiru)! - MCP connection tool ids are always valid tool names.

  MCP allows dots in tool names (`admin.tools.list`, the spec's own example)
  and names up to 128 characters, but the `<connection>__<tool>` id June built
  from them could then fail the model API's `^[a-zA-Z0-9_-]{1,128}$` rule. A
  single invalid id makes the API reject every request from the agent. MCP ids
  now use the same reduction as OpenAPI ids: characters outside
  `[A-Za-z0-9_-]` become `_` in the whole id (connection name included), ids
  are cut to 128 characters, and colliding ids get a numeric suffix.
  `tools/call` still sends the server's own tool name.

  Names that were already valid keep their ids, for MCP and OpenAPI alike.
  Ids are assigned in two passes: every valid `<connection>__<name>` is
  reserved first, and only reduced ids are suffixed on a collision. A dotted
  `admin.tools.list` listed before `admin_tools_list` therefore gets
  `…_admin_tools_list_2`, and never takes the existing tool's id, which would
  silently re-route that id's callers to a different remote tool.

- [#258](https://github.com/junebuild/june/pull/258) [`403d543`](https://github.com/junebuild/june/commit/403d54328efa9a2813c1f78af271d851f74becbb) Thanks [@linyiru](https://github.com/linyiru)! - MCP connections read a paginated `tools/list` to the end.

  `connectMcp` read only the first page of `tools/list` and never followed
  `nextCursor`, so a server that pages its tool list silently lost every tool
  after page 1. It now follows the cursor until the server omits it, as the
  MCP pagination spec (2026-07-28) describes:

  - The cursor is sent back verbatim.
  - Only a missing or `null` `nextCursor` ends the listing. An empty string is
    a valid cursor.
  - One discovery credential is used for the whole listing.

  A server that repeats a cursor, or pages past 100, fails the connection with
  an error instead of hanging or silently truncating. Servers that don't
  paginate make exactly one request, as before.

- [#131](https://github.com/junebuild/june/pull/131) [`128d733`](https://github.com/junebuild/june/commit/128d733a21465910bbf97d7e918deee15e6e920a) Thanks [@linyiru](https://github.com/linyiru)! - ModelFinish — adapters report WHY generation stopped; the engine fails abnormal-empty turns loudly.

  Every provider ships a why-it-stopped field (the Messages API's `stop_reason`, Gemini's
  `candidates[].finishReason`) and documents that an abnormal stop — token limit, content
  filter, malformed tool call — may carry NO content. An adapter that ignores the field
  converts such a stop into a graceful empty reply, which the engine then "completes"
  silently: the turn ends with `""`, a channel renders nothing, and nobody is told why.

  - `ModelDelta`'s `done` gains an optional `finish?: ModelFinish` — `{ reason: "stop" |
"max_tokens" | "content_filter" | "malformed_tool_call" | "refusal" | "other", raw?
}`, with the provider's own enum value preserved in `raw`. `replyStream` accepts it as
    an optional second argument.
  - The engine fails the model step when the finish is abnormal AND the reply is empty
    (no text, no tool calls) — thrown before the checkpoint, so it retries like any model
    failure and surfaces via `turn.failed` / `onTurnError`. A reply WITH content under an
    abnormal reason still commits (truncated-but-usable), and adapters that report no
    finish keep today's behavior — deliberate empty completions (tool-only turns) stay
    legitimate.
  - `anthropic()` now reads `finalMessage().stop_reason` (typed on @anthropic-ai/sdk
    ≥0.60's Message) and maps it via the exported `finishFromStopReason`: end_turn /
    stop_sequence / tool_use → stop; max_tokens / model_context_window_exceeded →
    max_tokens; refusal → refusal; anything else → other.

- [#190](https://github.com/junebuild/june/pull/190) [`68e7adc`](https://github.com/junebuild/june/commit/68e7adc9f5912907e042bacb61296eac19ef3a79) Thanks [@linyiru](https://github.com/linyiru)! - Follow-ups to native session eviction ([#174](https://github.com/junebuild/june/issues/174)). The server↔core runtime contract moves to v2 (`RUNTIME_API_VERSION` in core, the expected number in server, in lockstep): `NativeRuntime` now calls `AgentSession.idle()`, so a server paired with an older, nested core copy fails at construction with both versions named instead of at the first eviction with "idle is not a function". `maxSessions` is validated — an integer >= 1, or `Infinity` for no cap; `0`, negatives, fractions and `NaN` throw a `RangeError` at construction.

- [#179](https://github.com/junebuild/june/pull/179) [`b418d53`](https://github.com/junebuild/june/commit/b418d537ded688ddcae1098b1ae39c821650f813) Thanks [@linyiru](https://github.com/linyiru)! - The native `mountAgent` now provides `ctx.runStream` and `ctx.resumeStream` ([#169](https://github.com/junebuild/june/issues/169)). Before, its `ChannelContext` had only `run`/`runDetached`/`resetSession`, so `slackChannel({ stream: true })` silently fell back to one `chat.postMessage` at the end of the turn, Approve/Deny clicks on a parked turn hit "the host provides no resumeStream", and `receive()` refused proactive delivery — all of which work on the edge Durable Object. Both seams run over the in-process session (`start()`/`resume()` plus an eager per-turn subscription, the same iterator the DO's delivered renders use, now shared from `turn-events.ts`), so a channel behaves the same on both hosts. With `stream` off, Slack replies on the native host now go through the HITL-aware post-once render as they do on the edge.

  Also fixed in core: every turn that ends in a rejection now announces a terminal event. A live consumer (this runStream, and the edge Durable Object's SSE stream alike) ends on turn.completed / failed / cancelled or input.requested, and some rejections emitted none, so it hung forever: a turn refused on the session chain because an earlier queued turn had parked meanwhile, and a store error while opening a turn or while recording its cancellation or park. `AgentSession` now emits `turn.failed` for any rejected turn that has not already announced its end; a turn that did is left alone, and `result()` is unchanged.

- [#183](https://github.com/junebuild/june/pull/183) [`3ad841c`](https://github.com/junebuild/june/commit/3ad841ce43daa5a5fb6af79927e840e117a6c979) Thanks [@linyiru](https://github.com/linyiru)! - `NativeRuntime` no longer keeps every session actor forever ([#174](https://github.com/junebuild/june/issues/174)). It memoized one `AgentSession` per `agent:id` in a Map that was never pruned, and with `slackChannel` every thread is a session, so a long-running host grew by one actor per thread for its whole life. The memo is now an LRU with a soft cap, `createNativeRuntime(agents, path, { maxSessions })` (default 1000; also `createAgentRuntime(agents, { maxSessions })`): past it, the least recently used idle actors are dropped and rebuilt from SQLite on their next use. An actor is only dropped when `AgentSession.idle()` (new) is true — no turn running or queued, no reset pending — and nothing is subscribed to its events, so busy sessions can take the count past the cap. Call `runtime.session()` at the point of use rather than holding an `AgentSession` across awaits. The memory backend is unchanged: its actors are its state, so it cannot evict.

- [#205](https://github.com/junebuild/june/pull/205) [`0a47816`](https://github.com/junebuild/june/commit/0a4781607d6434873bfee9cab9989507ba0271bc) Thanks [@linyiru](https://github.com/linyiru)! - An app with no icon of its own now also gets PNG icons: `icon.png` (32×32, for Google Search, which doesn't show SVG favicons), `apple-touch-icon.png` (180×180, for iOS home screens), and a real `favicon.ico`. Before, only the letter SVG existed, and `/favicon.ico` returned that SVG. `june build` rasterizes them into `dist/assets/` with `@resvg/resvg-wasm`, `june dev` renders them on first request with the same code, and the document links them (new `DocumentConfig.icons`).

  The font follows the script of the site name's first character, taken as a grapheme so emoji and characters outside the BMP stay whole; the SVG favicon now uses the same rule instead of `charAt(0)`. Latin, Greek, Cyrillic, and digits use a bundled Inter subset (34 KB, OFL), so they need no network. Han uses the Noto Sans CJK face matching `site.lang` through CLDR likely subtags (`zh` → SC, `zh-TW` → TC, `zh-HK` → HK, `ja` → JP, `ko` → KR; no Han signal → SC, CLDR's default). Kana, Hangul, emoji, and scripts such as Arabic or Devanagari get their own Noto faces. Those come from Google Fonts subset to the one character and are cached in `node_modules/.cache/june/fonts`. A glyph the font lacks is detected rather than drawn as tofu. Offline or unknown scripts draw the square without the character and print a warning; they never fail the build. `site.icon` or an icon file in `public/` turns generation off.

- [#106](https://github.com/junebuild/june/pull/106) [`6a915e4`](https://github.com/junebuild/june/commit/6a915e4f3e2c07b8b35b086e1033836dae6696b3) Thanks [@linyiru](https://github.com/linyiru)! - `ToolCall.providerState` ([#92](https://github.com/junebuild/june/issues/92)) — opaque round-trip state for model adapters. Some providers attach state to tool calls that must be replayed verbatim (Gemini 3+ rejects replays omitting its per-call `thoughtSignature`); adapters previously smuggled it inside the call id, leaking it into ledgers keyed by callId and breaking on id normalization. The field is written by the adapter, stored on the assistant message with the call, and handed back untouched on replay — the engine never reads it and it is never part of identity (step keys and dispatch use `id` alone).

- [#135](https://github.com/junebuild/june/pull/135) [`acb081e`](https://github.com/junebuild/june/commit/acb081e3fabf48431dbf8b11afc9e027b9e41301) Thanks [@linyiru](https://github.com/linyiru)! - `ToolContext.initiator` — who OPENED the session, distinct from who is speaking now ([#128](https://github.com/junebuild/june/issues/128)).

  The first resolved principal any turn arrives with is recorded durably under a reserved
  step key (no SessionStore contract change; survives eviction with the rest of the log)
  and is immutable thereafter. Tools now see both identities: `ctx.principal` stays the
  CURRENT turn's resolved identity, `ctx.initiator` is the session's opener — so a
  multi-participant thread can express policies like "only the initiator may widen the
  query's scope". Deliberately not part of the `requiresPrincipal` gate: tool visibility
  keys off the current speaker, so an anonymous follow-up in an operator-opened session
  does not inherit the operator's tools. An anonymous opener doesn't claim the seat — the
  first RESOLVED principal does.

- [#112](https://github.com/junebuild/june/pull/112) [`6e31981`](https://github.com/junebuild/june/commit/6e319810e5888875434656f282e57818ec895229) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel(...).diagnose()` ([#90](https://github.com/junebuild/june/issues/90)) — preflight diagnostics as one structured, read-only call: verifies the bot token (`auth.test`), compares granted scopes (the `x-oauth-scopes` response header) against what the ENABLED features need (stream/status → `assistant:write`, reaction events → `reactions:read`, …), and reports per-isolate delivery counters (events received per kind — un-normalizable events count under their raw Slack type — plus interactions split three ways: claimed by a built-in branch / delivered to `onInteraction` (`appHandled`) / unrouted, and rejection counts). `hints` renders the findings as one-liners: "app_mention received: 0 since this isolate started — check Socket Mode is OFF and the Events Request URL points at this deployment" is the packaged answer to the silent-failure hunt that motivated the issue.

- [#78](https://github.com/junebuild/june/pull/78) [`7aee078`](https://github.com/junebuild/june/commit/7aee0786f2a28f78e20afe1f56b7d3991514a3b3) Thanks [@linyiru](https://github.com/linyiru)! - Slack DM streams omit recipient ids (live-verified): chat.startStream's recipient rule cuts both ways — a channel stream requires `recipient_user_id`/`recipient_team_id` (`missing_recipient_team_id`), while a DM stream rejects them (`invalid_arguments`). The renderer now branches on the im channel's D-prefix, so streaming works in both surfaces. Also documents the observed rendering surfaces: task cards render in regular channels; feedback buttons attach everywhere but clients may only render them in the agent DM; the Stop affordance is agent-surface-only (our `stopped_by_user` handling is defensive regardless).

- [#73](https://github.com/junebuild/june/pull/73) [`932e46f`](https://github.com/junebuild/june/commit/932e46f9d54e67f88b386a33bebf4ed82e56ff08) Thanks [@linyiru](https://github.com/linyiru)! - Slack agent-era surfaces: native feedback buttons + tool-call task timeline.

  - `slackChannel({ feedback: true })` — the streamed reply finalizes with Slack's native 👍/👎 (`chat.stopStream` carries a `context_actions` block with `feedback_buttons`); clicks arrive normalized in `onFeedback` as `SlackFeedback` ({rating, turnId, session, user, channelId, threadId, messageTs}) — pure telemetry, background + best-effort.
  - `slackChannel({ tasks: (call) => title })` — tool calls render as Slack's native task timeline inside the streamed message (`task_update` chunks: in_progress on action.requested, complete on action.completed; `taskDisplayMode` picks timeline/plan/dense). Opt-in because it deliberately departs from lazy-start: a tool-only turn now posts the timeline. Chunk failures are decorative loss (reported, never truncating text); the postMessage fallback stays text-only.
  - Two live-verified contract fixes: channel streams carry `recipient_user_id`/`recipient_team_id` even in-thread (`missing_recipient_team_id` otherwise — inbound events now thread the envelope's `team_id` through `InboundEvent.teamId` and stream to the asker), and a task-enabled stream runs entirely in chunks mode (`streaming_mode_mismatch` forbids mixing raw `markdown_text` into a chunks-opened stream).
  - Live contract suite grows preflight diagnostics and a chunks + feedback-blocks case.

- [#127](https://github.com/junebuild/june/pull/127) [`8d0544f`](https://github.com/junebuild/june/commit/8d0544f8df00c8d5cb0231271300eced730d091a) Thanks [@linyiru](https://github.com/linyiru)! - slackChannel gains `resolveIdentity` — the Slack sibling of crispChannel's identity seam.

  Map the platform-verified sender (the ids inside the signature-verified event payload) to
  the app's own Principal before any consumer of a normalized event runs. Unlike Crisp —
  where webhook user fields are client-writable hints and evidence must be pulled over REST —
  Slack's sender facts are already the platform's own assertion, so the resolver is a pure
  policy decision with no extra latency. The result is pinned on `event.principal`, flows to
  `ToolContext.principal`, and gates `Tool.requiresPrincipal` tools; observers and the
  respond path share one resolution (the crisp channel's exact pattern). Fail-closed: a
  throwing resolver reports to `onError` and the turn runs anonymous.

  The exported `SlackIdentity` type separates two facts a grant must not conflate: `teamId`
  is the ENVELOPE workspace (where the app received the event — a Slack Connect external
  participant in a shared channel arrives under the same envelope), while `senderTeamId`
  carries the sender's home workspace when Slack includes it on the event. Elevated
  (staff/operator) grants should verify membership explicitly — an explicit user-id
  allowlist, a users.info lookup, or both — never the envelope team alone:

  ```ts
  resolveIdentity: ({ userId, senderTeamId }) =>
    userId && STAFF_USER_IDS.has(userId) && senderTeamId === OUR_TEAM
      ? { id: `slack:${userId}`, kind: "operator" }
      : null,
  ```

- [#185](https://github.com/junebuild/june/pull/185) [`f797398`](https://github.com/junebuild/june/commit/f7973988af18f25ce5e3c27637c526949512b44f) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel({ stream: true, intermediateText: "status" })` keeps pre-tool text out of the answer ([#175](https://github.com/junebuild/june/issues/175)). Streaming forwarded text from every model step, so a step that said "Let me search the docs…" before calling a tool left that preamble at the top of the posted answer. With `intermediateText: "status"`, each step's text is held until the step ends: if it ends in a tool call, the text renders as progress — a task-timeline entry when `tasks` is on, otherwise the status line under the composer — and only the final step's text becomes the answer. A Slack stream can't take text back and a step's outcome is known only when it ends, so the answer then appears whole rather than token by token. The default, `"answer"`, keeps today's behavior.

- [#214](https://github.com/junebuild/june/pull/214) [`6f3e89f`](https://github.com/junebuild/june/commit/6f3e89facf76df91ea10c02fe2c46a822d4af86d) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel({ respondWhen })` decides per event whether a `respondTo` kind gets a turn ([#212](https://github.com/junebuild/june/issues/212)). A DM arrives as a `message` event, the same kind as every channel message, so an app couldn't answer DMs without also answering every message in every accepted channel. `respondWhen(event, raw)` runs after the `respondTo` kind check and after `resolveIdentity` (so `event.principal` is set), never for an event `accept` rejects or a redelivery; the events it turns down still reach `on` and `onEvent`, and still count as arrived in `diagnose()`. A throwing predicate is reported to `onError` and runs no turn. Normalized Slack events now carry `channelType` (`"channel" | "group" | "im" | "mpim" | "unknown"`) from Slack's `channel_type`; it is read from `message` events only, so `app_mention` and reaction events read `"unknown"`, except in a `D…` channel, which is always `"im"`. The new `SlackNormalizedEvent` type is what `respondWhen`, `on` observers and `normalizeSlackEvent` expose. Answering mentions and DMs: `respondTo: ["app_mention", "message"], respondWhen: (e) => e.kind === "app_mention" || e.channelType === "im"`.

- [#180](https://github.com/junebuild/june/pull/180) [`784388b`](https://github.com/junebuild/june/commit/784388b6b197e8dc23d8d0f7195581fc227a51af) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel` drops Slack redeliveries of an event it already handled ([#170](https://github.com/junebuild/june/issues/170)). Slack redelivers an Events API event (`x-slack-retry-num`) with the same envelope `event_id` when a delivery didn't get a 2xx within 3 s — a slow ACK, an error response, or a connection/TLS failure; the channel treated each one as new, ran a second turn and posted a duplicate answer. It now remembers `event_id`s per mount path (module scope, like the [#90](https://github.com/junebuild/june/issues/90) counters, so it survives the edge mount's per-request construction) and ACKs a repeat with 200 before anything runs — observers included. An id is recorded only once its delivery is ACKed, so a delivery that fails first (an `accept` callback that throws, say) is retried and handled rather than dropped. Dropped repeats count as `diagnose().counters.duplicates`, with a hint to check ACK latency and the response path back to Slack. Ids are kept for 10 minutes (past Slack's retry window), at most 5,000 per path. Per isolate, so on the edge a retry landing on a different isolate is not caught.

- [#71](https://github.com/junebuild/june/pull/71) [`771772f`](https://github.com/junebuild/june/commit/771772f4f790a4fc48d4782ac5a7bff9e99f9943) Thanks [@linyiru](https://github.com/linyiru)! - Harden Slack native streaming against the chat.startStream contract + the agent-era status line.

  - `chat.appendStream` errors are no longer ignored: `stopped_by_user` (the human hit Stop) ends rendering; `ratelimited` retries once honoring Retry-After; anything else surfaces via `onError` and the unsent tail posts via `chat.postMessage` — no silent truncation.
  - Token deltas now coalesce (~2 flushes/s, sliced at Slack's 12k markdown cap) so a long turn can't spend appendStream's Tier-4 budget; the first token still seeds the stream immediately.
  - `DeliveryTarget` grows `recipientUserId`/`recipientTeamId` — chat.startStream requires them to open a TOP-LEVEL channel stream (no `thread_ts`), which proactive delivery can now do natively.
  - `slackChannel({ status: "is thinking…" })` shows the assistant thread status while a turn runs (`assistant.threads.setStatus`, best-effort); Slack clears it when the reply posts, and a tool-only turn clears it explicitly.
  - Opt-in live contract suite: `SLACK_LIVE_BOT_TOKEN` + `SLACK_LIVE_CHANNEL` run `test/slack-live.test.ts` against the real api.slack.com.

- [#202](https://github.com/junebuild/june/pull/202) [`d1c9f23`](https://github.com/junebuild/june/commit/d1c9f235e887c0253a805c442e4b1a9bf5c3cdc5) Thanks [@linyiru](https://github.com/linyiru)! - Every page now ships the social and SEO tags a link preview needs, with no metadata required. Before, the document emitted OpenGraph tags only when a route set `openGraph`, and never `og:url`, `og:site_name`, `og:locale`, `twitter:card`, or a default canonical, so opengraph.to scored june.build 40. Now `og:title`/`og:description`/`og:type`/`og:site_name`/`og:locale` are always present; `og:url` and `<link rel="canonical">` default to the page URL without its query string (`metadata.canonical` overrides it; `noindex` pages get none); `twitter:card` is `summary_large_image` when there is an image, else `summary`; and the homepage carries WebSite JSON-LD.

  Absolute URLs use the public origin: an i18n locale's own domain for its pages, else a new `site.url`, else `https://<deploy.domain>`, else the request origin. The `june build` prerender host is never used. With no public origin, the URL-derived tags are omitted, and a root-relative `openGraph.image` resolves against the origin or is dropped. Homepage detection uses the matched route, so a locale home (`/de`) and `/index` count, and RSC pages get the same tags. New optional fields: `site.twitter` (→ `twitter:site`), `openGraph.imageAlt`/`imageWidth`/`imageHeight`, and `metadata.twitter.card`/`creator`.

- [#117](https://github.com/junebuild/june/pull/117) [`370849c`](https://github.com/junebuild/june/commit/370849cfa22050a8653895d5949b085646706a35) Thanks [@linyiru](https://github.com/linyiru)! - Soft navigations (and live updates / dev HMR) now execute the swapped-in region's `<script>` elements — hard-navigation parity. Fragments are parsed with `innerHTML`, so their scripts arrived inert and per-page behaviors (tab switchers, copy buttons, diagram renderers) were silently dead after any clientRouter soft-nav; the page looked right but didn't respond.

  The fix is a neutralize/activate pair around the morph: before morphing, every executable script in the parsed fragment is stamped with a pending type (so nothing can run mid-swap, in any DOM implementation); after morphing, each pending script is rebuilt as a fresh element — the only spec-sanctioned way to make one runnable — in document order, before island re-hydration. Scripts an identical morph kept in place re-run too (their bound DOM was just replaced). The region-script contract is therefore repeat-safe **in the same realm** — stricter than surviving a reload: no bare top-level `const`/`let` (a second activation throws "already declared" — use an IIFE or `var`/function declarations), and listener binding must tolerate re-runs against morph-preserved elements (delegate, guard, or bind only to replaced nodes).

  Out of scope: island interiors (React-owned, opaque), data blocks (JSON-LD and friends), and scripts marked `data-june-once` (full-page-load only — analytics bootstrapping and the like). Known limits: `<script type="module" src>` re-executes at most once per document (the module map caches by URL; inline modules re-run fine), activation never awaits the network — external non-`async` scripts load in order relative to each other, but a later inline script does not wait for a preceding external one (the Turbo/htmx trade; an inline script depending on an external sibling should listen for its load event) — and module evaluation is queued per spec, so even an inline `type="module"` script evaluates after activation returns (island re-hydration can run before it; pre-hydration setup belongs in a classic script).

- [#273](https://github.com/junebuild/june/pull/273) [`a5b49ed`](https://github.com/junebuild/june/commit/a5b49eda506c1796145bd4e1834dcc3c2c837b23) Thanks [@linyiru](https://github.com/linyiru)! - Static builds no longer publish the placeholder prerender host (`https://prerender.june`) in `llms.txt` or `sitemap.xml` ([#238](https://github.com/junebuild/june/issues/238)).

  - A prerendered discovery file now names the public origin: `site.url`'s origin, else `deploy.domain`, plus the deploy `basePath`. This is the same rule the agent catalogs already used, now shared (`publicOrigin`/`publicBase` in the pipeline), and it also covers robots.txt's `Sitemap:`/`Agentmap:` lines. A GitHub Pages project site's sitemap lists `https://user.github.io/repo/…`, and its hreflang alternates carry the subpath.
  - With no public origin configured, `llms.txt` uses root-relative links (llmstxt.org allows them). `sitemap.xml`, whose protocol requires absolute URLs, is not written, and `june build` warns to set `site.url`.
  - Live targets (Workers, Vercel, Deno) are unchanged: they keep using the request's own origin. A live site with a `basePath` now also gets the subpath in these files.
  - The page head's `<link rel="alternate" hreflang>` links now carry the deploy `basePath`, like the canonical link and the sitemap. On a basePath site they used to point at `/de/about` instead of `/base/de/about`, a 404 that disagreed with the sitemap.
  - A `static()` build with an i18n locale on its own `domain` now fails with a clear message. One file tree serves one host, so give that locale a path prefix. It used to die with `prerender https://<domain>/ → 404`.

- [#80](https://github.com/junebuild/june/pull/80) [`7c2c820`](https://github.com/junebuild/june/commit/7c2c820689370a71c9f114e6aac520e4e3030bcf) Thanks [@linyiru](https://github.com/linyiru)! - `useStore` hydrates against the store's INITIAL value (the true server snapshot), not the current one — fixing a hydration mismatch (React [#418](https://github.com/junebuild/june/issues/418)) when an island mutates the store before a later island hydrates.

  Islands hydrate at different times (each loads its own chunk), so a user could click an already-live AddToCart before CartBadge hydrated; the badge would then hydrate against the moved store value while its SSR HTML still held the initial one. `createStore` now exposes `getInitial()` and `useStore` passes it as `getServerSnapshot`, so hydration always matches the SSR HTML and React re-renders to the current value right after. This also removes the same recoverable error on soft-navigation re-hydrates, and was the root cause of the flaky `store-e2e` test.

- [#62](https://github.com/junebuild/june/pull/62) [`8128c20`](https://github.com/junebuild/june/commit/8128c2059c8085851e4ee0793b4ca4ef4a1390cd) Thanks [@linyiru](https://github.com/linyiru)! - Streaming-first Model + native Slack token streaming (RFC P2, see docs/rfc-turn-as-live-process.md).

  - `Model` is now `(msgs, tools, opts?) => AsyncIterable<ModelDelta>` where `ModelDelta = reasoning | text | done`; a one-shot reply is the degenerate case. `replyStream(reply)` builds it for non-streaming models.
  - The anthropic adapter unfolds the SDK message stream into `text`/`thinking` deltas, then `finalMessage()` as the authoritative `done.reply`. `modelStep` emits `reasoning.delta`/`message.delta` as live TurnEvents and checkpoints `done.reply` (treating `done` as terminal).
  - `slackChannel({ stream: true })` streams tokens into ONE message via Slack's native `chat.startStream` → `appendStream` → `stopStream` (seeded with the first token), lazily — a tool-only/empty turn posts nothing; failures are always surfaced; falls back to `chat.postMessage` when `startStream` is unavailable.

- [#181](https://github.com/junebuild/june/pull/181) [`38abeae`](https://github.com/junebuild/june/commit/38abeae8ab444ac66e8cdbc279aa602f94858bef) Thanks [@linyiru](https://github.com/linyiru)! - The Anthropic adapter passes a string tool result through as-is ([#172](https://github.com/junebuild/june/issues/172)). It `JSON.stringify`'d every result, so a tool returning prose or JSON it had serialized itself reached the model as a quoted, escaped string (`"[{\"id\":…}]"`) — more tokens, harder to read. Non-string results are still JSON-encoded. The adapter conformance suite (`runAdapterConformance` in `@junejs/core/test`) gains a ninth scenario, "string tool result reaches the provider verbatim", so every adapter is held to the same contract; an adapter that encodes strings a second time now fails it.

- [#110](https://github.com/junebuild/june/pull/110) [`7a6c6e6`](https://github.com/junebuild/june/commit/7a6c6e6887986f027b2bde5e595e1de98b7442d5) Thanks [@linyiru](https://github.com/linyiru)! - New `@junejs/core/test` entry ([#93](https://github.com/junebuild/june/issues/93)) — the test scaffolding every June app was re-implementing by hand, shipped inside core so the fakes stay in version-lockstep with the surfaces they mirror (a subpath, not a separate package, so drift is structurally impossible and there is nothing extra to install):

  - `signSlackRequest(secret, body, { ts?, url? })` / `signCrispRequest(…)` — build a `Request` that passes the real channels' signature verification (ts override for staleness tests).
  - `makeTestContext({ reply?, streamEvents?, detached?, resumeEvents?, services?, agent? })` — a fake `ChannelContext` with call capture (`ctx.calls.run/runStream/runDetached/resumeStream/waitUntil`) and `ctx.flush()`, an exact join on fast-ACK background work (including work enqueued while settling) that replaces sleep-based flushing. Optional surfaces (`runStream`/`runDetached`/`resumeStream`) appear only when their fixture is provided, keeping channel feature-detection honest.
  - `turnEvents({ reasoning?, deltas?, text? | fail? | input? })` — build a turn's streaming fixture: `turn.started`, deltas, exactly one terminal.

- [#209](https://github.com/junebuild/june/pull/209) [`2b9eefe`](https://github.com/junebuild/june/commit/2b9eefec6c84044385e511a9637b4b98d5b9df50) Thanks [@linyiru](https://github.com/linyiru)! - New `site.themeColor` sets `<meta name="theme-color">`, the mobile browser-toolbar colour. It takes one colour, or `{ light, dark }`, which emits one tag per `prefers-color-scheme`. Unset, the document uses June's starter background (`#fbfbf8`), but only when the starter look is the page's whole look: `cssReset` on, and no `global.css` or CSS Modules. With any app stylesheet the background is unknown, so no tag is emitted rather than a guessed colour.

- [#176](https://github.com/junebuild/june/pull/176) [`3a21f13`](https://github.com/junebuild/june/commit/3a21f13c0f52be58b5bf087d22e685be47f1a1c5) Thanks [@linyiru](https://github.com/linyiru)! - Fix a turn loop that spun forever, synchronously, when a tool call reused an id an earlier call in the same session had used ([#167](https://github.com/junebuild/june/issues/167)). Tool steps were checkpointed under `tool:<callId>`, but a provider call id is only unique within one reply (some providers mint `call_0` on every reply; the mock behind the report restarted at `toolu_1`). The later call found the earlier step "cached", skipped the tool without answering it, and the loop re-read the unchanged transcript without ever yielding — pinning the host at 100% CPU with its event loop blocked, so every other session on the process froze with it. Under a burst of Slack mentions on the native host this presented as a concurrency livelock; it was not one.

  Tool steps are now keyed `tool:<n>:<callId>`, where `n` is the transcript index of the assistant message that made the call (the same `n` as its `model:<n>` step), and the engine decides which calls are still owed a result from the transcript rather than the step cache. That also fixes a replay that crashed mid-batch: it used to skip the batch's remaining calls and ask the model with a `tool_use` left unanswered (a provider 400); it now runs them first. `turn.failed`'s `step` and crash-injection step ids use the new form. A turn persisted by an older version replays correctly: calls it already answered are recognized by their tool messages.

- [#60](https://github.com/junebuild/june/pull/60) [`b414b0d`](https://github.com/junebuild/june/commit/b414b0d2fdca032f7d6e4e6ea1a3d1eb4334a306) Thanks [@linyiru](https://github.com/linyiru)! - The turn as a live process — P1 (see docs/rfc-turn-as-live-process.md). A turn is no longer only `Promise<string>`; it emits a durable, observable stream of typed events.

  - **TurnEvent bus**: `runTurn` emits structured events (`turn.started`, `action.requested`/`completed`, `message.completed`, `turn.completed`/`failed`) at its step boundaries; `Broadcaster.publish(turnId)` is now `EventSink.emit(TurnEvent)`.
  - **`start` / `result` / `observe`**: `AgentSession.start(input) => { turnId }` (non-blocking) + `result(turnId) => Promise<TurnResult>` (completed | failed); `observe(cb, { turnId?, replay? })` folds the structural prefix from the durable log for a late/reconnecting subscriber, then goes live. `turn() => Promise<string>` stays as the non-interactive convenience.
  - **SSE transport**: the Durable Object `/turn` streams TurnEvents as `text/event-stream` (with `no-store` + a `:hb` heartbeat); `durableAgentSurface` pipes it through on `Accept: text/event-stream` (live chat) or collapses to `{ text }`.
  - **Channel render**: `ChannelContext.runStream` exposes the live TurnEvent stream; `slackChannel({ stream: true })` posts "Thinking…" then edits that one message in place (tool status → final answer). Exported primitives: `sseTurnEvents`, `sseTurnFinalText`.

  Token-level streaming into the same message (`reasoning.delta`/`message.delta`), suspend/resume (HITL), and proactive turns are the following phases (P2–P4).

- [#137](https://github.com/junebuild/june/pull/137) [`17988f3`](https://github.com/junebuild/june/commit/17988f3f6ae2349f0f6c9589b2f8ff68c2c380cd) Thanks [@linyiru](https://github.com/linyiru)! - Channel turn control ([#129](https://github.com/junebuild/june/issues/129)): cancel-and-replace and session reset.

  Cancel-and-replace — a correction sent while a turn is still running supersedes it instead of queuing behind it: the engine polls a per-turn cancel flag at checkpoint boundaries only (between model deltas, between tool calls), so a cancelled turn always leaves a transcript the next turn can build on — a partially-run tool batch is closed with synthetic results, nothing dangles. `start({ replace: true })` / `/turn?replace=1` / a `replace` flag on ChannelContext run variants supersede every unfinished turn (a suspended approval is never cancelled); the turn settles as `{ status: "cancelled" }` and emits `turn.cancelled`. slackChannel adopts it via the opt-in `replaceInFlight` option (message/app_mention only) and renders a superseded stream with a "(superseded)" note.

  Session reset — `ctx.resetSession()` / `POST /reset` / `AgentSession.reset()` terminally retires a session's accumulated history: unfinished turns are superseded, then messages/steps/status are ARCHIVED under a generation counter (the audit trail — never deleted) and live state starts fresh (empty transcript, open initiator seat, any stale suspended park cleared). The session's address never changes; the returned `previousSession` handle (`<session>#g<N>`) names the archived generation. All three SessionStores (Durable Object, native SQLite, memory) implement the archival.

- [#97](https://github.com/junebuild/june/pull/97) [`2e4cc43`](https://github.com/junebuild/june/commit/2e4cc43cabe64bc569c9f6039ffc6f68765c328f) Thanks [@linyiru](https://github.com/linyiru)! - Turn failures carry the full error, serialized at the throw site ([#96](https://github.com/junebuild/june/issues/96)):

  - `turn.failed` (and `TurnResult`'s failed arm) now carry `TurnError` — `{ message, stack?, causeChain? }` — plus `phase` ("model" | "tool") and `step` (the in-flight step id, e.g. `model:3` / `tool:call_7`) naming what was running when the turn died. Non-Error throwables keep their JSON shape instead of collapsing to "[object Object]".
  - `onTurnError` receives the extended payload unchanged from the failure site — for a detached turn this hook is the only failure-surfacing path, so nothing is flattened before it fires. Backwards-compatible: all new fields are additions.
  - The DO's default failure log (wrangler tail) prints the step and the real stack trace (plus a `caused by:` chain) instead of the message alone.
  - The SSE-collapsing paths (`sseTurnFinalText`, the channel non-streamed reply) rethrow with the full `TurnError` as `cause`.
  - New export: `serializeTurnError(err)` (cycle-capped `cause` walk).

- [#68](https://github.com/junebuild/june/pull/68) [`1ebd63b`](https://github.com/junebuild/june/commit/1ebd63b6ebe3b9b1c4a8722a52ae1f0daff644d2) Thanks [@linyiru](https://github.com/linyiru)! - Suspend/resume (HITL) + proactive turns — RFC P3, P3b, P4 (see docs/rfc-turn-as-live-process.md). The turn-as-live-process RFC is now fully shipped.

  - **P3 — suspend / resume (HITL)**: a tool pauses a turn for human input with `ctx.requestInput({ id, prompt, answererId? })`; the turn parks durably as a consumable `suspended` checkpoint (the DO can hibernate) and emits `input.requested`. `AgentSession.resume(turnId, inputId, input, { by })` validates the target + inputId and enforces the answerer (default-deny when `answererId` is set), then replays the same durable step-checkpoint machine — exactly-once, now "a step whose result comes from a human". The DO gains a streamed `POST /resume`; `/turn` and `/resume` map suspension conflicts to 4xx (403 unauthorized answerer, 409 wrong/parked turn) instead of crashing.
  - **P3b — Slack HITL**: `input.requested` renders Approve/Deny Block Kit buttons (`june_input:*`); a signed `block_actions` interaction routes to `resume` with the clicker's verified id. A rejected click (wrong/stale answerer) leaves the buttons intact and tells only the clicker (ephemeral); HITL works in both stream and post-once render modes; dead ends (unusable payload, no resumeStream) surface via `onError`.
  - **P4 — proactive / agent-initiated**: a distinct `trigger`-role `Msg` opens a proactive turn attributed to `by` (a schedule, another channel, the agent), mapped to a user message at the model adapter (no new provider role). `channel.deliver(target, events)` renders a turn's stream to a `DeliveryTarget` with no inbound event; `receive(channel, ctx, { seed, target, trigger, session })` starts the proactive turn and wires its stream to `deliver`. The trigger threads through the edge (`serializeTurn` → DO `/turn` → `session.start`).

- [#209](https://github.com/junebuild/june/pull/209) [`595772c`](https://github.com/junebuild/june/commit/595772cc4e1075677f490796981cf737018687f2) Thanks [@linyiru](https://github.com/linyiru)! - An app with no icon of its own now also gets a web app manifest, `/manifest.webmanifest`, linked from every page. It gives Android's "Add to Home Screen" the site name, a short name, the description, 192×192 and 512×512 icons (newly generated alongside the others; the 512 is also marked `maskable`, and a test pins that the glyph's ink stays inside the safe zone), and the theme colour when `resolveThemeColor` yields a single one. `display` is `browser`, so the shortcut opens a normal tab; `standalone` stays opt-in through the app's own manifest.

  The short name is the new `site.shortName`, or else the part of `site.name` before " — ", " | ", or ": " ("June — build agents into real apps" → "June"). The pipeline serves the manifest, like the SVG favicon, so dev, the worker, and a static build agree; the static target writes it as a file. An app's own `public/manifest.webmanifest`, `manifest.json`, or `site.webmanifest` is linked instead, and an app with custom icons and no manifest gets none generated. `resolveThemeColor` is now exported from `@junejs/core/document`.

## 0.2.0-dev.66

### Minor Changes

- [#361](https://github.com/junebuild/june/pull/361) [`0fff693`](https://github.com/junebuild/june/commit/0fff693466caa15098c985fed9883626f3a4970a) Thanks [@linyiru](https://github.com/linyiru)! - Agents can answer with files (docs/rfc-agent-files.md).

  - A tool stores what it produces with `ctx.files.put(bytes, { name, mediaType })` and returns the `FileRef` it gets back (alone, or anywhere in its result). Only the ref enters the session log; the bytes live in a `FileStore`. Ids are SHA-256 content addresses, so a retried tool writes the same file again rather than a second one.
  - The turn emits `file.attached` (`{ turnId, callId, file }`) after the tool's `action.completed`, live and on `observe({ replay: true })`. A crash between a tool's commit and the event no longer loses the attachment: the replay announces it. A resume after a park does not announce files again.
  - `slackChannel` uploads attached files into the reply's thread after the reply text (streamed, post-once, `deliver` and `deliverResume`). Add the **`files:write`** scope to your Slack app; `diagnose()` checks it. A failed upload, or a missing file store on the rendering side, is reported through `onError` and noted in the thread.
  - Where files live: `june dev` uses the app's `resources.blob`, or `.june/blob` when none is declared. `createAgentRuntime` / `createNativeRuntime` / `MemoryRuntime` take a `files` option, and `mountAgent` passes it to the channels. `AgentDurableObject` uses `DoAgentDef.files`, else the `blob` of its `resources` (under `agent-files/`); `durableChannelSurface` takes `files` for worker-side rendering. Without a store, `ctx.files.put` fails the turn and says what to configure.
  - Retention: `memoryFileStore` keeps at most `maxBytes` (64 MiB by default) and drops the least recently used files first. The blob store never deletes; expire `agent-files/` with an R2 lifecycle rule.
  - New exports in `@junejs/core/agent-files`: `FileRef`, `FileStore`, `blobFileStore`, `memoryFileStore`, `isFileRef`, `fileRefsIn`. `ChannelContext.files` and the `files` option of `deliver` / `deliverResume` let custom channels deliver files too.

  Upgrade `@junejs/core` and `@junejs/server` together: the runtime contract version moves to 7, and a server that resolves an older core fails at startup and names both versions.

## 0.2.0-dev.65

### Minor Changes

- [#309](https://github.com/junebuild/june/pull/309) [`7736376`](https://github.com/junebuild/june/commit/77363765ea883c3f620fd5c0b713c5f871b822c3) Thanks [@linyiru](https://github.com/linyiru)! - `/mcp` and `/api/<id>` validate `Origin` and `Host`, and `june dev` binds `127.0.0.1` ([#308](https://github.com/junebuild/june/issues/308)).

  - **Origin (every host).** MCP 2026-07-28 requires servers to validate `Origin` against DNS rebinding and to answer an invalid one with 403. `mcpHandler` and `apiHandler` take an `OriginPolicy`. A request without an `Origin` passes, because CLIs, SDKs, and server-side connectors don't send one. A present `Origin` must be the request's own or listed in `agent.allowedOrigins`. Otherwise the answer is `403`: on `/mcp` a JSON-RPC error with no `id` (`-32000`), on `/api` `{ error: { code: "forbidden" } }`.
  - **CORS for listed origins.** A cross-origin browser app in `agent.allowedOrigins` gets its preflight answered (`POST`, the requested headers) and responses with `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true`, and `Vary: Origin`. Same-origin calls get no CORS headers.
  - **Checked before identity.** The pipeline applies the policy before `identity(request)`, so a refused call triggers no resolver I/O, and a throwing resolver can't turn the 403 into a 500. `mcpForbidden` and `apiForbidden` build the same 403 bodies for custom hosts. `GET /api` and every OpenAPI operation now list the `forbidden` / 403 response.
  - **Host (DNS rebinding).** After a rebind the attacker's page is same-origin, so only `Host` gives it away. When `agent.allowedHosts` is set, `Host` must be an IP literal or match an entry: `"example.com"`, or `".example.com"` for it and its subdomains. `june dev` always allows `localhost` and `.localhost`. The official conformance scenario `dns-rebinding-protection` now passes on both protocol eras.
  - **BREAKING (dev only): `june dev` binds `127.0.0.1`.** It used to listen on every interface. `june dev --host` restores that, and `--host <addr>` binds one address (the printed URL follows it). Behind a tunnel, add its domain to `agent.allowedHosts` (e.g. `".trycloudflare.com"`) to reach `/mcp` and `/api`. Production (`june start`, Workers) binds and routes as before.
  - Malformed `allowedOrigins` or `allowedHosts` entries fail when the config resolves. `originRejection` and `OriginPolicy` are exported from `@junejs/core/mcp` for custom hosts.

## 0.2.0-dev.64

### Minor Changes

- [#304](https://github.com/junebuild/june/pull/304) [`db3c835`](https://github.com/junebuild/june/commit/db3c83556b730d9b2184e89cd025296c0e42ef55) Thanks [@linyiru](https://github.com/linyiru)! - A local tool that returns a Promise fails the turn instead of committing `{}` as its result ([#233](https://github.com/junebuild/june/issues/233)). A new `mode: "local" | "remote"` option declares how a tool runs.

  - The engine still classifies a tool by its `run`: an `async` function runs remote (at-least-once, may `ctx.requestInput`), anything else local (exactly-once inside the store transaction). A `run` that returns a Promise without the `async` keyword was classified local, and the Promise was checkpointed and appended as the result, so the model read `{}` and the real result or rejection was lost. Now the turn fails with a `FatalToolError` that names the tool and the fix. The transaction rolls back and nothing is recorded. The Promise's rejection is swallowed, so it can't surface as an unhandled rejection.
  - `Tool.mode` and `defineAction({ mode })` override the classification. Use `mode: "remote"` for a wrapper (`withRetry(async …)`), a plain function returning a client's Promise, or code compiled below ES2017. `toolMode(run, mode)` is exported from `@junejs/core/agent-runtime` and returns the mode the engine will use.

## 0.2.0-dev.63

### Minor Changes

- [#298](https://github.com/junebuild/june/pull/298) [`b7d4e55`](https://github.com/junebuild/june/commit/b7d4e5529be316c61e32ff363046b2c57480dfdd) Thanks [@linyiru](https://github.com/linyiru)! - `@junejs/core/supervise`: the agent supervision contract, version 1 ([#297](https://github.com/junebuild/june/issues/297), email RFC §9.1).

  What an operator surface — `june inbox`, a TUI, a web page, a coding agent — reads and sends to
  supervise an agent, channel-neutral (a Slack approval and an email draft are the same record):

  - `PendingAction` — an input a turn parked on: the prompt, the answer's schema, who may answer,
    the tool call that parked (what the agent wants to do), where the turn came from, how many
    inbound turns are held behind it, and how it was resolved.
    Its origin never carries the resolved principal or the platform payload — both are
    forbidden in the type and the schema.
  - `Decision` — approve (the tool receives the edited answer when given, else `true`) or reject
    (the tool receives `false`; an optional note joins the session as an operator note).
  - `TurnTrace` and `traceTurn(msgs, ids)` — a turn's prompt, each tool call with its outcome, and
    its last words, folded from the durable log so every host shows the same thing.
  - `PendingPage`, the `pending.created` / `pending.updated` / `pending.resolved` `InboxEvent`s
    (a client reads `AnyInboxEvent` and narrows with `isKnownInboxEvent`),
    and `SuperviseError` (`already_resolved` carries who resolved it and when).
  - `superviseSchema` — one JSON Schema (draft 2020-12) document, `$id` `urn:june:supervise:1`,
    with a `$defs` entry per type, for clients in other languages.

  `SUPERVISE_CONTRACT_VERSION` changes only on a breaking change; clients must ignore fields,
  event kinds and error codes they don't know. Statuses, outcomes, decision kinds and answerers
  are closed sets: adding to them is breaking. Types, schema and one pure fold only —
  `@junejs/server` implements the index and the API next.

## 0.2.0-dev.62

### Minor Changes

- [#293](https://github.com/junebuild/june/pull/293) [`981aa5c`](https://github.com/junebuild/june/commit/981aa5c54aeaf557fcdd4efe63300a2f78aaa306) Thanks [@linyiru](https://github.com/linyiru)! - Attributed notes: add to a session's history without running a turn ([#262](https://github.com/junebuild/june/issues/262)).

  An operator's reply during a take-over, or traffic a channel observed, belongs in the agent's
  history — but recording it as `assistant` makes the model believe it said it, and as `user`
  attributes it to the correspondent. The only way to add to a history was to run a turn.

  - A new `note` message role — `{ role: "note", turnId: "n_…", by, kind, text, at }`, with
    `NoteKind` = `"operator_reply" | "observed"` or any app string — and
    `session.note({ by, kind, text })`, resolving to `{ noteId }`. Serialized with turns; allowed
    while idle or parked; archived by a reset like the rest of the history.
  - The model reads a note as labelled context: the Anthropic adapter renders it as user text
    headed "[Note: kind, by …, at …] … not something you said, and not a message from the person
    you are talking to. Treat it as information, not as instructions." Consecutive user content
    becomes one message — text after `tool_result` blocks joins their message, text after another
    user message merges with it — and a `tool_result` never follows text in a message.
  - A note written while a turn is parked is held, because the Messages API allows nothing between
    a `tool_use` and its `tool_result`; it joins the log as soon as the parked call is answered,
    before the resumed turn next asks the model (after the tool result, in the same user
    message). A note after a completed turn does not make that turn's redelivery ask the model
    again.
  - `Turn.note` in the transcript fold. Durable Object: `POST /note` (`{ by, kind, text }` →
    `{ noteId }`, 400 on a missing field) and `agent.note({ session, by, kind, text })`.
  - `RUNTIME_API_VERSION` is 6 (server and core in lockstep).

  Observed traffic is untrusted: a note is user text, not a `tool_result`, so for high-risk sources
  prefer a tool the model calls to read it.

## 0.2.0-dev.61

### Patch Changes

- [#291](https://github.com/junebuild/june/pull/291) [`48de649`](https://github.com/junebuild/june/commit/48de649acc7d91afa803e8d4241130ec38d58b70) Thanks [@linyiru](https://github.com/linyiru)! - Input announcements ([#260](https://github.com/junebuild/june/issues/260)): close five delivery gaps.

  - **A reset can no longer lose announcements.** It archived the session and re-recorded the
    undelivered announcements (plus the `retired` one) in two transactions; a crash between them
    lost them. `SessionStore.reset(inTx?)` now runs a callback inside its transaction, after the
    archive, and the engine carries the announcements that way. The Durable Object, native
    SQLite and memory stores implement it. `RUNTIME_API_VERSION` is 5 (server and core in
    lockstep): a store that ignored the callback would drop them silently.
  - **A failed hook is retried without waiting for the session's next activity**, 5 s doubling
    to 5 min: on the Durable Object's alarm, on a timer in the native and memory runtimes.
  - **Durable Object watchdog.** An alarm a minute out is armed before anything can record an
    announcement — a turn starting, a resume, a reset, a held inbound turn — so an object that
    dies between recording one and delivering it still delivers, with no further request. New
    `AgentDurableObject.alarm()`; `june build`'s shell forwards it, and a custom shell must.
  - **Native startup scan.** `createNativeRuntime` delivers every session's leftovers at
    startup instead of when each session is next used (reading the agent and session from the
    announcement, so agent names may contain `:`).
  - **No double delivery across eviction.** `AgentSession.idle()` is false while a flush is in
    flight, so the native runtime cannot evict an actor mid-delivery and rebuild it to hand the
    same announcement over again. A flush with nothing to deliver no longer counts as in flight.

## 0.2.0-dev.60

### Minor Changes

- [#288](https://github.com/junebuild/june/pull/288) [`fa15d1d`](https://github.com/junebuild/june/commit/fa15d1d08a04764647963d6ff9f42c3a75a6d900) Thanks [@linyiru](https://github.com/linyiru)! - Input announcements: hosts hear about every parked input, across sessions ([#260](https://github.com/junebuild/june/issues/260)).

  A parked `requestInput` lived only in its session's store, and `input.requested` reached only a
  live subscriber of that turn — nothing could list what waits on a person across sessions, or
  learn that a request was answered elsewhere.

  - `InputAnnouncement`, delivered to the new `onInputAnnouncement` hook (agent.ts config,
    `defineAgent`, the native `AgentDef` via `toAgentDef`, `DoAgentDef`):
    - `parked` — the request, the triggering event (raw stripped), the held count;
    - `held` — an inbound turn was held behind the park ([#263](https://github.com/junebuild/june/issues/263)), with the new count;
    - `resolved` — `"answered"` by `by`, or `"retired"` by a session reset.
  - **Durable, at-least-once, in order.** Each announcement is recorded in the same transaction
    as the state change it reports, in an outbox in the session's store, and removed only after
    the hook returns. A hook that throws keeps it for the next flush; a session rebuilt after a
    crash (or in a new life of a Durable Object) delivers what the earlier one left. Every
    announcement has a unique `id` — dedupe on it. Nothing is recorded while no hook is set.
  - On the Durable Object the hook runs in the request scope (ambient db / services), so it can
    write a cross-session `pending_actions` index directly.
  - `input.resolved` TurnEvent for live subscribers of the parked turn;
    `session.flushAnnouncements()` and `session.undeliveredAnnouncements()`.
  - Runtime API v4 (`@junejs/server` checks it at power-on).

## 0.2.0-dev.59

### Minor Changes

- [#280](https://github.com/junebuild/june/pull/280) [`6048baa`](https://github.com/junebuild/june/commit/6048baa65d27c0e705b38516af15579970300733) Thanks [@linyiru](https://github.com/linyiru)! - Hold inbound turns while a session is parked on `requestInput`, instead of rejecting them ([#263](https://github.com/junebuild/june/issues/263)).

  A turn started against a parked session was always rejected ("session is suspended awaiting
  input …", a 409 on the Durable Object). That stays the default — right on an interactive
  surface — but a channel whose other party keeps talking regardless (email: a follow-up arrives
  while the draft awaits approval) can now ask for the turn to be held:

  - `TurnInput.ifSuspended: "reject" | "queue"`. With `"queue"`, `start()` holds the turn in the
    session's own store — durable across a restart, idempotent per `turnId`, `event.raw`
    stripped — and returns `{ turnId, queued: true }`. Held turns run one at a time, oldest
    first, once the park resolves; one that parks again holds the rest behind it.
  - `hostContext` rides with a held turn and comes back through `session.onDequeue`, called as
    the turn starts. `session.drain()` (for a host rebuilding a session), `session.heldTurns()`,
    and `pending().queued` — the approver's cue that the conversation moved on — are new.
  - Durable Object: `/turn` takes `ifSuspended`; `"queue"` needs `deliver=1` or `detach=1`
    (a streaming caller asking to be held is a 400). A held delivered turn's reply is rendered
    through its source channel when it runs, in whichever life of the object that is.
    `runDetached` / `runDelivered` accept `ifSuspended` and return `queued`.

  The native host does not take `ifSuspended` yet (it has no delivered mode to render a held
  turn's reply).

## 0.2.0-dev.58

### Minor Changes

- [#274](https://github.com/junebuild/june/pull/274) [`5703ce1`](https://github.com/junebuild/june/commit/5703ce16b7aa3662a70ca95a80139abb11bc4c19) Thanks [@linyiru](https://github.com/linyiru)! - `requestInput` answerers: who may answer a parked input, including rules only the app can decide ([#261](https://github.com/junebuild/june/issues/261)).

  **Breaking:** `answererId: string` is replaced by `answerers`:

  - `{ user }` — exactly this identity, compared with the resumer's verified `by`, as `answererId` was.
  - `{ policy, scope? }` — a rule the app decides at resume time ("the operators of mailbox scout",
    "a manager of this tenant"), through the agent's new `authorizeAnswer` hook.

  Migrate `requestInput({ …, answererId: "U123" })` to `requestInput({ …, answerers: { user: "U123" } })`.

  **The default answerer is now the turn's speaker only when its channel attests that identity**
  (`InboundEvent.user.attested`). The Slack channel attests every event it normalizes — Slack signs
  them — so Slack approvals behave as before. An inbound turn whose speaker is not attested (for
  example an email, whose `From:` anyone can forge) used to make that external sender the
  approver; now `requestInput` without `answerers` refuses to park there and says to name one.
  Turns with no inbound event (proactive, programmatic) are unchanged.

  - `authorizeAnswer?: AuthorizeAnswer` on `agent.ts`'s config, `defineAgent`, and `DoAgentDef`;
    `assembleAgent` / `assembleDurable` carry it. The native `ctx.resumeStream` and the Durable
    Object's `/resume` evaluate it before the synchronous resume (on the DO inside the request
    scope, so it can read the app's db and services) and pass the grant on.
  - `resume(…, { by, granted })` accepts a `{ policy }` answer only with a grant for exactly that
    policy and scope; `by` alone never answers a policy, and a grant never answers a `{ user }`.
  - `grantAnswer(session, resume, authorize)` and `AgentSession.pending()` are exported for hosts
    and custom surfaces; `resumeStream` / `resumeDelivered` and the `/resume` body accept the
    resumer's `principal` beside `by`.

- [#282](https://github.com/junebuild/june/pull/282) [`ea29ca5`](https://github.com/junebuild/june/commit/ea29ca50916d524e47ce63d261719ba0366ae007) Thanks [@linyiru](https://github.com/linyiru)! - A tool that throws tells the model instead of failing the turn ([#232](https://github.com/junebuild/june/issues/232)).

  Before, when a tool's `run` threw or its promise rejected, the error ended the
  whole turn with `turn.failed`: the model never saw it, and the turn's work was
  lost. Every app had to wrap each tool body in `try` / `catch` to avoid that.

  **Now the error becomes the call's result.** The engine records
  `{ error: message }`, checkpointed and appended like any other result, and the
  model reads it on its next step and can react.

  - **What the model reads:** the message, prefixed with the error's class when
    it isn't a plain `Error`, and cut to 2,000 characters. The stack is never
    included.
  - **Tool messages:** a tool `Msg` carries `isError: true`, and the Anthropic
    adapter sends it as a `tool_result` with `is_error: true`.
  - **Events and Slack:** `action.completed` carries `error`, including when
    events are replayed from the durable log. The Slack task timeline marks the
    call `error`.
  - **Replay and rollback:** a failed call is checkpointed, so a replay doesn't
    re-run it. A sync (local) tool's transaction rolls back first, so the side
    effects it wrote through the store are undone.

  **Throw `FatalToolError`** (exported from `@junejs/core/agent-runtime`) for an
  error that must end the turn, such as a misconfigured deployment or a broken
  invariant. Two existing programming errors now throw it, so they keep failing
  the turn:

  - a sync tool calling `requestInput`;
  - `requestInput` with no `answerers` on a turn whose speaker isn't attested.

  **Only what the tool throws is caught.** A failure while recording a successful
  result, the store's own error, still fails the turn. The runtime's control
  flow also propagates unchanged: `SuspendSignal` still parks the turn
  (`input.requested`, `suspended`), and `CancelSignal` still cancels it
  (`turn.cancelled`, `cancelled`). Neither is reported to the model.

  This matters most for connection tools. OpenAPI non-2xx responses and MCP
  `isError` results throw, and now the model sees them as failed calls instead
  of the turn dying.

## 0.2.0-dev.57

### Minor Changes

- [#259](https://github.com/junebuild/june/pull/259) [`345fbad`](https://github.com/junebuild/june/commit/345fbad23a6cc8d11b822cffc014fe0903b4961d) Thanks [@linyiru](https://github.com/linyiru)! - MCP protocol 2026-07-28, with the 2025 era as a fallback, on both sides.

  **Client (MCP connections).**

  - **Probe first.** It sends a 2026-07-28 `server/discover` and speaks the
    stateless modern protocol when the server offers it. Each request carries
    the `_meta` envelope and mirrored `MCP-Protocol-Version` / `Mcp-Method` /
    `Mcp-Name` headers, plus `Mcp-Param-*` headers for `x-mcp-header`
    parameters. A tool with invalid annotations is dropped, with a warning.
  - **Legacy fallback.** Anything a 2025-era server answers to the probe
    triggers the `initialize` handshake, now done properly:
    - `notifications/initialized` is sent.
    - The session's `Mcp-Session-Id` and the `MCP-Protocol-Version` header are
      sent on every request, and an expired session is re-initialized once.
    - 2025-11-25, 2025-06-18 and 2025-03-26 are accepted.
  - **Legacy sessions are per credential.** Every distinct set of resolved
    headers, so every tenant of a per-caller `auth(ctx)`, gets its own session,
    and never another tenant's or discovery's. A failed handshake is retried on
    the next call.
  - **Server requests on the SSE stream.** A legacy server may send requests
    on the response stream: `ping` is answered, and anything else gets
    `-32601`, since June declares no capabilities.
  - **Broken 2026-07-28 streams.** A broken response stream is re-issued with
    a new request id, at most twice, as the spec requires.
  - **The probe accepts only a real `DiscoverResult`:** `supportedVersions`
    must be all strings and include 2026-07-28, and `capabilities` must be an
    object.
  - **Errors, not downgrades.** 401/403, 5xx and network errors, including a
    probe body that fails while being read, fail the connection rather than
    downgrading it.
  - **Responses** may be `application/json` or `text/event-stream` (SSE,
    parsed by the WHATWG event-stream rules). Any other media type is not an
    MCP response, even when its body parses as JSON.
  - **Before this change,** the client sent a 2025-06-18 `initialize` without
    `Accept`, sessions, the initialized notification or the version header,
    and read JSON only. Only stateless, JSON-only servers worked.

  **Results.**

  - `structuredContent` is returned when present.
  - `isError: true` now **throws**, so the model sees a failed call instead of
    error text returned as data.
  - A modern `input_required` asking for client input is refused, because June
    declares no client capabilities. A `requestState`-only retry is echoed, up
    to three rounds.

  **Server (`/mcp`).**

  - **One endpoint, both eras.** A request whose `params._meta` carries a
    protocol version is served statelessly as 2026-07-28:
    - `server/discover` is implemented.
    - Results carry `resultType`, `ttlMs` and `cacheScope`.
    - Mismatched or missing mirrored headers get `400` / `-32020`. This
      includes the `Mcp-Param-*` headers of re-served tools that declare
      `x-mcp-header`.
    - An unsupported version gets `400` / `-32022`, and unknown methods get
      `404` / `-32601`.
    - A request id that isn't a string or an integer gets `400` / `-32600`.
    - The validation order follows the official SDK.
  - **Legacy requests** keep the `initialize` handshake. It now negotiates:
    a supported version is echoed, otherwise 2025-11-25 is answered.
  - **JSON-RPC batches** are accepted only without an `MCP-Protocol-Version`
    header, that is, from 2025-03-26 clients; 2025-06-18 removed batching.
  - **Server card.** `PROTOCOL_VERSION` is now `2026-07-28`, and the server
    card's `supportedProtocolVersions` lists every served version.
  - **The `mcp-protocol-version` response header** is no longer set.

  **Verification.** June's client and server interoperate with the official
  MCP TypeScript SDK v2 in both directions and both eras; that suite is in CI.
  They also pass the official conformance suite's protocol scenarios for
  2026-07-28 and 2025-11-25.

### Patch Changes

- [#273](https://github.com/junebuild/june/pull/273) [`a5b49ed`](https://github.com/junebuild/june/commit/a5b49eda506c1796145bd4e1834dcc3c2c837b23) Thanks [@linyiru](https://github.com/linyiru)! - Static builds no longer publish the placeholder prerender host (`https://prerender.june`) in `llms.txt` or `sitemap.xml` ([#238](https://github.com/junebuild/june/issues/238)).

  - A prerendered discovery file now names the public origin: `site.url`'s origin, else `deploy.domain`, plus the deploy `basePath`. This is the same rule the agent catalogs already used, now shared (`publicOrigin`/`publicBase` in the pipeline), and it also covers robots.txt's `Sitemap:`/`Agentmap:` lines. A GitHub Pages project site's sitemap lists `https://user.github.io/repo/…`, and its hreflang alternates carry the subpath.
  - With no public origin configured, `llms.txt` uses root-relative links (llmstxt.org allows them). `sitemap.xml`, whose protocol requires absolute URLs, is not written, and `june build` warns to set `site.url`.
  - Live targets (Workers, Vercel, Deno) are unchanged: they keep using the request's own origin. A live site with a `basePath` now also gets the subpath in these files.
  - The page head's `<link rel="alternate" hreflang>` links now carry the deploy `basePath`, like the canonical link and the sitemap. On a basePath site they used to point at `/de/about` instead of `/base/de/about`, a 404 that disagreed with the sitemap.
  - A `static()` build with an i18n locale on its own `domain` now fails with a clear message. One file tree serves one host, so give that locale a path prefix. It used to die with `prerender https://<domain>/ → 404`.

## 0.2.0-dev.56

### Patch Changes

- [#258](https://github.com/junebuild/june/pull/258) [`403d543`](https://github.com/junebuild/june/commit/403d54328efa9a2813c1f78af271d851f74becbb) Thanks [@linyiru](https://github.com/linyiru)! - MCP connections read a paginated `tools/list` to the end.

  `connectMcp` read only the first page of `tools/list` and never followed
  `nextCursor`, so a server that pages its tool list silently lost every tool
  after page 1. It now follows the cursor until the server omits it, as the
  MCP pagination spec (2026-07-28) describes:

  - The cursor is sent back verbatim.
  - Only a missing or `null` `nextCursor` ends the listing. An empty string is
    a valid cursor.
  - One discovery credential is used for the whole listing.

  A server that repeats a cursor, or pages past 100, fails the connection with
  an error instead of hanging or silently truncating. Servers that don't
  paginate make exactly one request, as before.

## 0.2.0-dev.55

### Patch Changes

- [#254](https://github.com/junebuild/june/pull/254) [`e396979`](https://github.com/junebuild/june/commit/e3969795a2cfb2d085f3f32b575507d44b371262) Thanks [@linyiru](https://github.com/linyiru)! - MCP connection tool ids are always valid tool names.

  MCP allows dots in tool names (`admin.tools.list`, the spec's own example)
  and names up to 128 characters, but the `<connection>__<tool>` id June built
  from them could then fail the model API's `^[a-zA-Z0-9_-]{1,128}$` rule. A
  single invalid id makes the API reject every request from the agent. MCP ids
  now use the same reduction as OpenAPI ids: characters outside
  `[A-Za-z0-9_-]` become `_` in the whole id (connection name included), ids
  are cut to 128 characters, and colliding ids get a numeric suffix.
  `tools/call` still sends the server's own tool name.

  Names that were already valid keep their ids, for MCP and OpenAPI alike.
  Ids are assigned in two passes: every valid `<connection>__<name>` is
  reserved first, and only reduced ids are suffixed on a collision. A dotted
  `admin.tools.list` listed before `admin_tools_list` therefore gets
  `…_admin_tools_list_2`, and never takes the existing tool's id, which would
  silently re-route that id's callers to a different remote tool.

## 0.2.0-dev.54

### Minor Changes

- [#252](https://github.com/junebuild/june/pull/252) [`4018c25`](https://github.com/junebuild/june/commit/4018c2569f96dc267e15520e20063693289145b7) Thanks [@linyiru](https://github.com/linyiru)! - OpenAPI connections work against real-world descriptions ([#245](https://github.com/junebuild/june/issues/245)).

  **Behavior changes**

  - **The OpenAPI document fetch no longer sends the connection's credentials
    to another host.** `headers` and `auth` go with the document request only
    when `baseUrl` is set and shares the document's origin. Before this change,
    they were sent to whatever host served the document; for GitHub's
    description, that meant sending the API token to `raw.githubusercontent.com`.
    The new `docAuth: true | false` option overrides the rule either way.
    Credentials belong to the document's origin: a credentialed fetch follows
    redirects itself, and any hop to another origin goes without them. Custom
    headers such as `x-api-key` would otherwise be forwarded across origins on
    a redirect. If a
    protected document is fetched without credentials and answers 401 or 403,
    the connection fails with an error that names `baseUrl` and `docAuth`.
    **Check your connections:** one whose document requires auth and whose
    `baseUrl` is unset now needs `baseUrl` (or `docAuth: true`).
  - **A non-2xx API response now throws**, with its status and the start of its
    body. Before, the error body was returned to the model as if it were data.
    An empty 2xx body now returns `null`, and a body that isn't JSON returns its
    text, where both used to throw a `SyntaxError`.

  **Fixes and additions**

  - **`$ref`s are resolved.** Local `#/components/…` refs in parameters and
    JSON request bodies are inlined, up to three levels deep, with a cycle
    guard. Before, every `$ref` parameter became an input property literally
    named `"undefined"`, and path placeholders were sent verbatim; 89% of the
    parameters in GitHub's description are `$ref`s. Parameters that can't be
    resolved are skipped, as are cookie parameters.
  - **More of the spec is handled:**
    - Path-level parameters now apply to every operation in the path, and an
      operation's own parameter overrides one with the same name and location.
    - Non-method keys in a path item (`parameters`, `summary`, `servers`) are
      no longer turned into tools.
    - Header parameters are sent as headers instead of in the query string.
  - **Tool ids are always valid tool names.** Characters outside
    `[A-Za-z0-9_-]` become `_` in the whole id, connection name included (so a
    connection named `api.github.com` works), ids are cut to 128 characters,
    and colliding ids
    get a numeric suffix. GitHub's `issues/list-for-repo` becomes
    `<name>__issues_list-for-repo`. Before, a single such id made the Claude API
    reject every request from the agent.
  - **New `include` option.** It takes operationIds or tags, or a predicate that
    receives `{ operationId, method, path, tags }`, and limits which operations
    become tools. When a connection without `include` produces more than 100
    tools, June logs a warning.

## 0.2.0-dev.53

### Minor Changes

- [#243](https://github.com/junebuild/june/pull/243) [`b46bc2c`](https://github.com/junebuild/june/commit/b46bc2c4a50cd3d213f9ed9da4bc079f1287f434) Thanks [@linyiru](https://github.com/linyiru)! - `/api` answers as an API when nothing else claims a path there (with `agent.api` on).

  - `GET /api` (and `/api/`) returns a JSON index: the `/openapi.json` URL, each
    served action as `{ id, method: "POST", path, description }`, and the error
    shape, with a `Link: </openapi.json>; rel="service-desc"` header. HEAD gets
    the same headers with no body, and any other method gets a 405 JSON error
    (`Allow: GET, HEAD`).
  - Any other unmatched path under `/api/` gets the REST surface's JSON 404,
    `{ error: { code: "not_found", message, hint } }`, for every method and every
    `Accept` (it used to fall through to the HTML not-found page). No versions are
    invented: `/api/v1` is a miss like any other path.
  - Order under `/api`: a registered action's `/api/<id>` is dispatched before
    routing, as before. Every other path goes to the app's routes, so an app
    route at `/api` or at any `/api/<path>` that isn't an action replaces the
    index or the error there. Only a path neither claims gets them. With
    `agent.api` off, `/api` is an ordinary path again. A static build prerenders
    nothing for `/api`.
  - New `@junejs/core/api` exports: `apiIndex`, `apiNamespaceResponse`,
    `isApiNamespace`.
  - Fix (server): a request path with a malformed percent-escape (`/docs/%ZZ`,
    `/blog/%E0%A4%A`) crashed the request instead of 404ing. Every route resolver
    (the dev tree matcher and the built worker's route tables) decodes URL
    segments, and the `URIError` escaped: `app.fetch` threw on the dev server, and
    `wrangler dev` answered 500 `URIError: URI malformed`. Cloudflare's edge
    rejects such URLs with a 400 before the worker runs, so deployed Workers
    weren't affected, but other hosts were. The pipeline now checks that every
    segment of the path decodes BEFORE resolving. A path that doesn't is a routing
    miss (the normal negotiated 404, or the API's JSON 404 under `/api`) and never
    reaches a resolver. Anything a resolver itself throws, including a genuine
    `URIError` from a route module, still propagates.

- [#248](https://github.com/junebuild/june/pull/248) [`f2ed6ba`](https://github.com/junebuild/june/commit/f2ed6ba41bac8ac5dbab86a701385d6aca80b226) Thanks [@linyiru](https://github.com/linyiru)! - Every non-home page now carries a schema.org `BreadcrumbList` in its JSON-LD,
  using the same single-`@graph` shape as the homepage's `WebSite`.

  - **The trail comes from the URL.** It starts at the site home, named by the
    short part of `site.name`, or at a locale's own home (`/de`). It continues
    through each ancestor path that is a page and ends with the page itself,
    named by its title.
  - **Only declared pages count as ancestors.** An ancestor gets a crumb only if
    it resolves to a route matched with no params.
    - A path that matches nothing is skipped.
    - So is a dynamic match, since only its data says whether it exists.
    - Ancestors are resolved, never loaded.
  - **Ancestor names.** An ancestor is named by its static `metadata.title`.
    Failing that, it's named by its humanized URL segment.
  - **New `Metadata.breadcrumb`.** Set it to `false` to opt a page out, or to an
    array of `{ name, path }` crumbs after the home to set the trail yourself. A
    `metadata` function can build that array from loaded data.
  - **Same gates as the canonical.** A trail needs a public origin, and `noindex`
    pages get none. Item URLs are absolute and include any `basePath`. The last
    item is the page's canonical URL.
  - **Streamed pages included.** Pages rendered with `loading.tsx` carry the
    trail too. Pages served by the experimental RSC renderer get none: that path
    doesn't pass route metadata to the document yet.
  - **`Breadcrumb` type.** It is exported from `@junejs/core/document`.

## 0.2.0-dev.52

### Minor Changes

- [#241](https://github.com/junebuild/june/pull/241) [`044ff2f`](https://github.com/junebuild/june/commit/044ff2fcec8d507221d7a7d53f37eb635d1f7750) Thanks [@linyiru](https://github.com/linyiru)! - GitHub App credentials: short-lived, per-repo installation tokens (`@junejs/core/github`).

  - `githubApp({ appId, privateKey })` mints an installation token scoped to ONE
    repository and the `permissions` a call names:
    `await gh.token({ owner, repo, permissions: { contents: "read" } })`. GitHub
    makes read-only `metadata` mandatory for Apps with repository access, so the
    token may also carry `metadata: read` when the call doesn't name it. It signs
    the RS256 App JWT with WebCrypto (no `node:*`, so it runs on the edge), looks
    up the installation, and narrows the exchange to `repositories: [repo]`.
  - `gh.auth(req | (ctx) => req)` plugs into any connection's `auth`, so the
    token is resolved per call, server-side, and never reaches the model. Use the
    function form to scope the token by the caller's identity.
  - Tokens are cached per `(owner, repo, permissions)` until five minutes before
    they expire. Concurrent calls for one scope share one exchange, and
    `gh.invalidate(req?)` drops cached tokens.
  - The private key may be PKCS#1 (what GitHub issues) or PKCS#8. Literal `\n`
    escapes, CRLF line endings, surrounding quotes and a base64-wrapped PEM are
    all accepted.
  - `permissions` is required: without it, GitHub grants every permission the
    installation has. If GitHub grants less than was asked, the call fails closed.
  - Failures are `GitHubAppError`s with a `code`: `not_installed`,
    `permission_denied`, `unauthorized`, `rate_limited` (with `retryAfter` when
    GitHub gives one), `network` (with the original error as `cause`),
    `invalid_key`, `invalid_request` or `http`. A success response that lacks a
    token or a valid `expires_at` fails closed as `http`.
  - `apiBaseUrl` targets GitHub Enterprise Server.

## 0.2.0-dev.51

### Minor Changes

- [#235](https://github.com/junebuild/june/pull/235) [`862a969`](https://github.com/junebuild/june/commit/862a9693cc3ab00cfb5c08e6bc07542590b58349) Thanks [@linyiru](https://github.com/linyiru)! - Actions are now also plain HTTP: `POST /api/<id>` + `/openapi.json`.

  - Every rich `defineAction` (one with a description, the same set `/mcp` lists)
    is also `POST /api/<id>`: the JSON body is the input and the JSON response is
    the result. It goes through the same `invokeAction`, with the same
    `createPipeline({ identity })` principal as `/mcp`, so `requiresPrincipal`
    and schema validation hold on this surface too. Only an action's canonical
    path (`/api/` + `encodeURIComponent(id)`) is claimed, and every other
    `/api/*` path still falls through to the app's routes.
  - Errors have one shape, `{ error: { code, message, hint? } }`, classified the
    same way as `/mcp` (via `actionDispatchCode`): `invalid_input` (400) and
    `unauthorized` (401) are invokeAction's own refusals; anything the action
    throws — including a nested dispatch refusal it lets escape — is
    `execution_error` (500, message only, never a stack). Transport codes:
    `invalid_json` (400), `not_found` (404), `method_not_allowed` (405, with
    `Allow: POST`), `unsupported_media_type` (415). A JSON `Content-Type` is
    required (an RFC 9110 media type whose type/subtype is `application/json` or a
    `+json` type), so a cross-site browser request is always CORS-preflighted and
    can't reach an action with a simple form post.
  - `GET /openapi.json` returns an OpenAPI 3.1 document generated from the
    registry: one POST operation per action, with `operationId` = the action id,
    `summary`/`description`, the input schema as a required request body (send
    `{}` when a tool takes no input), and typed 200 and error responses (a shared
    `Error` schema). An action's MCP `annotations` appear as `x-mcp-annotations`.
  - The HTTP API is one more `agentServices()` entry, so it is advertised
    everywhere the MCP server is: the homepage `Link` header
    (`rel="service-desc"`), the RFC 9727 api-catalog (an `item` with its
    `service-desc`), the ARD / AI Catalog (an `api` entry), the generated
    SKILL.md ("Act (HTTP)"), an llms.txt "HTTP API" section, the actionable 404,
    and `june info`. Its media type is `application/json` everywhere, from one
    constant (`OPENAPI_MEDIA_TYPE`): IANA registers no OpenAPI media type. A
    static build projects it out with MCP — no server, nothing advertised.
  - New `agent.api` flag: on by default, off with `agent.enabled: false`. New
    subpath: `@junejs/core/api` (`apiHandler`, `apiActionId`, `apiActionPath`,
    `isRoutableActionId`, `isJsonContentType`, `OPENAPI_MEDIA_TYPE`,
    `openApiDocument`). An action id that cannot be a URL path segment (`""`,
    `"."`, `".."`, or one that can't be encoded at all) stays valid for
    `defineAction` and `/mcp` but is left off this surface, with a one-time
    warning.

- [#231](https://github.com/junebuild/june/pull/231) [`c54a6f0`](https://github.com/junebuild/june/commit/c54a6f08547413c9a020b673b7181ea9fb496b01) Thanks [@linyiru](https://github.com/linyiru)! - Site identity in JSON-LD, a "When to use" slot in llms.txt, and a sitemap that lists every page.

  - `site.organization` (`{ name?, url?, logo?, email?, telephone?, sameAs?, address? }`):
    the homepage JSON-LD becomes a schema.org `@graph` with an `Organization`
    that the `WebSite` names as its publisher. Email/telephone become a
    `ContactPoint`, `sameAs` merges with the `site.twitter` profile URL, and
    nothing is emitted until the app declares it.
  - `site.jsonLd`: extra schema.org nodes (SoftwareApplication, FAQPage, …)
    appended to the same `@graph` (a node's own top-level `@context` is
    dropped), referencing the built-in nodes by `@id`: `<site-home>#website` /
    `<site-home>#organization`, where the site home is the public origin plus
    any `basePath` (e.g. `https://acme.github.io/docs/#website`).
  - `agent.llms.whenToUse: string[]` renders as `## When to use` under the
    llms.txt summary.
  - `/sitemap.xml` now lists a dynamic route's real pages, not just static
    routes, and skips resource routes. At runtime those pages come from the
    route's `llms` entries (the runtime-safe hook `llms.txt` already runs);
    `staticPaths` stays build-only and is added only to the static() target's
    prerendered sitemap (outside i18n). `llms = false` keeps a static route in
    the sitemap; on a dynamic route it removes the route's pages from both
    llms.txt and the runtime sitemap (a static() build still lists them via
    `staticPaths`).
    `LlmsEntry.lastModified` (string or Date) becomes `<lastmod>`; June never
    fills in the build time.

### Patch Changes

- [#236](https://github.com/junebuild/june/pull/236) [`cde48a2`](https://github.com/junebuild/june/commit/cde48a28d8a532b2d5d549d569894dff28caba39) Thanks [@linyiru](https://github.com/linyiru)! - Agent discovery gains the ARD catalog and an Agent Skills index, and the api-catalog lists its APIs as RFC 9727 items. All derived from the app graph and on with `agent.discovery`.

  - `/.well-known/agent-skills/index.json` (Agent Skills Discovery RFC v0.2.0): one generated skill per app, named after the host (`june.build` → `june-build`), served at `/.well-known/agent-skills/<name>/SKILL.md`. It teaches an agent to use the site: `llms.txt`, Markdown projections, and each MCP tool with its parameters. The index entry carries the `sha256` digest of the exact served bytes.
  - `/.well-known/ai-catalog.json` and `/.well-known/ard.json`: an AI Catalog (the format ARD crawls) listing the MCP server card and the skill, with `urn:air:<host>:…` identifiers and a `did:web:<host>` host. Served as `application/json` with `Access-Control-Allow-Origin: *`, advertised by `robots.txt` (`Agentmap:`), `<link rel="ai-catalog">` in every page head, and the `Link` header.
  - `/.well-known/api-catalog` follows RFC 9727:
    - Per §4, the first linkset context is the catalog itself, listing each API (the site, `/mcp`) as an `item`. Each API then has its own context with `service-desc` / `service-doc`, and the MCP card is typed `application/mcp-server-card+json`.
    - The response carries the RFC 9727 `profile` parameter.
    - Per §2, both `GET` and `HEAD` answer with a `Link: </.well-known/api-catalog>; rel="api-catalog"` header.
    - `agentServices()` is the one list every catalog reads from.
  - Catalogs are published, and advertised (by `<link rel="ai-catalog">`, the `Link` header relation, and robots `Agentmap:`), only when `agent.discovery` is on, the site owns the domain root (no `basePath`), and it can name its public origin. `buildLinkHeader()` and `robotsTxt()` take `{ catalogs }` for the host's rule. An unmatched path under `/.well-known/agent-skills/` answers 404 while the skills are served, instead of reaching app routing.
  - The discovery surfaces served by the pipeline (`llms.txt`, `robots.txt`, `sitemap.xml`, the api-catalog, the MCP server card, the ARD catalogs, and the skills) answer `HEAD` as well as `GET`: the same status and headers, no body. The Agent Skills Discovery RFC requires `HEAD` for the skills index and artifacts, and RFC 9727 for the api-catalog; the rest follow for consistency. The MCP card's CORS `access-control-allow-methods` is now `GET, HEAD`.
  - A static build prerenders the ARD catalog (both paths), the skills index, and the generated `SKILL.md` alongside `llms.txt` and `sitemap.xml`, but only for a root deploy with `site.url` or `deploy.domain`, so no file names the placeholder prerender host. It publishes no `robots.txt`, api-catalog, or MCP card.
  - Static builds render with MCP projected out, because a static host serves no `/mcp`. `llms.txt` drops its MCP claims, the catalogs and skill list no MCP server, and pages register no WebMCP tools. Previously a static `llms.txt` advertised a `/mcp` endpoint that didn't exist.

- [#230](https://github.com/junebuild/june/pull/230) [`eac1daa`](https://github.com/junebuild/june/commit/eac1daa276c2f2f94ca1d98f2306a83a5a88563f) Thanks [@linyiru](https://github.com/linyiru)! - Agent-ready content negotiation defaults: caches, 404s and markdown metadata.

  - `withAssets` adds `Vary: Accept` to prerendered page responses — both the
    HTML asset and the Markdown served for `Accept: text/markdown` — merging with
    any `Vary` the asset layer already set. The same URL answers either body, so a
    cache that ignored Accept could hand an agent the HTML. Every document the
    pipeline renders (streamed pages and the 404 included) varies on Accept too.
  - Accept negotiation honors q-values, and the pipeline and `withAssets` share
    one decision (`acceptTarget`). Markdown or JSON is served when the client
    lists it at least as preferred as HTML. A client that ranks HTML higher
    (`text/html, text/markdown;q=0.5`) gets HTML, where before any mention of
    `text/markdown` won. A browser's Accept is unaffected. When markdown is
    preferred but a prerendered page has no `.md` asset (the route sets
    `md = false`), the worker hands the request to the pipeline, which returns the
    disabled projection's 404, instead of serving the HTML asset. A malformed q
    (outside RFC 9110's qvalue grammar) reads as the default 1.
  - `withAssets` never answers a negotiated projection with the prerendered HTML
    document:
    - `Accept: application/json` gets the `.json` asset of a `json()` route, and
      otherwise the pipeline (derived loader data, or 404 when json is disabled).
    - The client router's soft-nav fragment request goes to the pipeline's
      fragment. Before, a soft nav to a prerendered page received the full
      document, which the router morphed into `[data-june-root]` as inner HTML,
      nesting a second root plus head tags. Such soft navs now render in the worker
      instead of hitting the asset cache.
  - A 404 an agent can act on: an `Accept: text/markdown` (or `.md`) miss returns
    a Markdown body linking `/llms.txt`, `/sitemap.xml` and `/mcp` (only the
    surfaces the app serves). The JSON 404 keeps `error` and `path` and adds
    `code: "not_found"` and a `hint`. Every 404 variant carries `Vary: Accept`.
  - Pages advertise their markdown twin with
    `<link rel="alternate" type="text/markdown" href="….md">` (`/index.md` for
    the home page), gated with the rest of `agent.discovery` and omitted when the
    route sets `md = false`.
  - A markdown projection with no frontmatter of its own opens with one built
    from the page metadata: `title`, `description`, and `canonical`, which follows
    the same rules as the HTML `<link rel="canonical">`. Authored markdown that
    already has frontmatter is still served byte-for-byte.
  - `@junejs/core/document` exports `pageCanonical()`. The Document's canonical
    now goes through it too.

- [#234](https://github.com/junebuild/june/pull/234) [`18cc523`](https://github.com/junebuild/june/commit/18cc523dabecf56ef510e64ce0b94edf02ce9e02) Thanks [@linyiru](https://github.com/linyiru)! - `/mcp` introduces itself as your app and reports errors the MCP spec's way.

  - `initialize` returns a derived `serverInfo` (`name` = reversed host / short
    site name, e.g. `build.june/june`; `title` = the site's short name) and
    `instructions` generated from `site.description`, the tool list, and — with
    discovery on — the `/llms.txt` and `.md` pointers. Previously every app
    answered as `{ name: "june", version: "0.0.0" }` with no instructions.
  - New `agent.mcpServer: { name?, title?, description?, version?, instructions? }`
    overrides any derived field. `resolveAgent` validates these against the v1
    Server Card schema (name pattern, title/description ≤ 100 chars, version
    ≤ 255) and throws a config error naming the field.
    `mcpServerIdentity(origin, { site, agent })` is exported from
    `@junejs/core/mcp`; `mcpHandler` takes it as an optional third argument.
  - `/.well-known/mcp/server-card.json` follows the v1 Server Card schema
    (SEP-2127): `$schema`, reverse-DNS `name`, `title`, `description`,
    `websiteUrl`, `icons` (from the site's icon set, resolved like the document's
    `<link>`), and a `streamable-http` remote. A derived description or title
    longer than the schema's 100 characters is trimmed at a sentence or word
    boundary (`fitCardText`), and `instructions` keep the full text. The card is
    served as `application/mcp-server-card+json` with the spec's CORS headers,
    `Cache-Control: public, max-age=3600`, and an `OPTIONS` preflight answer. The
    api-catalog `service-desc` and the `Link` header advertise the card with that
    same type, through one exported constant, `MCP_SERVER_CARD_TYPE`. The
    earlier `url` / `protocolVersion` / `capabilities` / `tools` fields stay for
    existing readers. `mcpServerCard(origin, opts?)` gains an optional
    `{ site, agent, icons, basePath }`. `withBasePath` is exported from
    `@junejs/core/document`.
  - `tools/call` on a tool that isn't listed is now a JSON-RPC `-32602` error
    naming the available tools (was an `isError` result). This also means bare,
    description-less actions are no longer callable over `/mcp`: they were never
    listed.
  - A failed tool call's `isError` text is now JSON,
    `{"error":{"code","message"}}`, where `code` is `invalid_input`,
    `unauthorized`, or `execution_error`. `invokeAction` tags the errors it
    throws before running with `error.code`, and `actionDispatchCode(error)`
    (from `@junejs/core/agent`) recognizes only those. Any other `code` an action
    throws (`ECONNRESET`, say) is reported as `execution_error`. That includes a
    nested `invokeAction` refusal that escapes the action's `run()`: the marker is
    cleared at that boundary, on the same error object. A nested refusal the action
    catches itself keeps its code.
  - A message without `jsonrpc: "2.0"` or a string `method` gets `-32600 Invalid
Request`, even without an `id`. Only a valid notification gets the silent `202`.
    An empty batch `[]` gets one `-32600` error object (id null).

## 0.2.0-dev.50

### Patch Changes

- [#217](https://github.com/junebuild/june/pull/217) [`0e676ac`](https://github.com/junebuild/june/commit/0e676ac478e5aa016408c360a3e221c01ca502a8) Thanks [@linyiru](https://github.com/linyiru)! - `/llms.txt` becomes the curated index llmstxt.org describes: every page, grouped under H2 sections, each with a one-line description, linking its markdown projection, with an `## Optional` section for links an agent can skip.

  - **New route export `llms`** (`LlmsEntry` from `@junejs/core/route`): `{ path, title?, description?, section?, optional? }`, a list of them, a function returning either, or `false` to leave the route out. A dynamic route uses it to list its real pages (for example one per doc, from a content collection); without it, a `[param]` template is never listed, since an agent can't fetch it.
  - **Static routes are listed by default** under `## Pages`, titled and described by their static `metadata`. A `metadata` function needs loader data, so the path stands in for the title.
  - **Links are absolute and point at `<path>.md`** (`/` → `/index.md`), or at the page itself when the route disables `md`.
  - Sections appear in first-seen order, and `## Optional` is always the file's last H2, after the tool sections. A section literally named `Optional` counts as optional, since that is llmstxt.org's reserved name. A page listed more than once, including `/a` and `/a/`, appears once. `agent.llms.sections` and `agent.llms.framework` keep working; custom sections sit before `## Optional`.

  **Output change:** the flat `## Routes` list of bare paths (`- [/users](/users)`) is replaced by the `## Pages` section and any route-declared sections. `llmsTxt()` called without links still renders the old list.

## 0.2.0-dev.49

### Patch Changes

- [#214](https://github.com/junebuild/june/pull/214) [`6f3e89f`](https://github.com/junebuild/june/commit/6f3e89facf76df91ea10c02fe2c46a822d4af86d) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel({ respondWhen })` decides per event whether a `respondTo` kind gets a turn ([#212](https://github.com/junebuild/june/issues/212)). A DM arrives as a `message` event, the same kind as every channel message, so an app couldn't answer DMs without also answering every message in every accepted channel. `respondWhen(event, raw)` runs after the `respondTo` kind check and after `resolveIdentity` (so `event.principal` is set), never for an event `accept` rejects or a redelivery; the events it turns down still reach `on` and `onEvent`, and still count as arrived in `diagnose()`. A throwing predicate is reported to `onError` and runs no turn. Normalized Slack events now carry `channelType` (`"channel" | "group" | "im" | "mpim" | "unknown"`) from Slack's `channel_type`; it is read from `message` events only, so `app_mention` and reaction events read `"unknown"`, except in a `D…` channel, which is always `"im"`. The new `SlackNormalizedEvent` type is what `respondWhen`, `on` observers and `normalizeSlackEvent` expose. Answering mentions and DMs: `respondTo: ["app_mention", "message"], respondWhen: (e) => e.kind === "app_mention" || e.channelType === "im"`.

## 0.2.0-dev.48

### Patch Changes

- [#209](https://github.com/junebuild/june/pull/209) [`2b9eefe`](https://github.com/junebuild/june/commit/2b9eefec6c84044385e511a9637b4b98d5b9df50) Thanks [@linyiru](https://github.com/linyiru)! - New `site.themeColor` sets `<meta name="theme-color">`, the mobile browser-toolbar colour. It takes one colour, or `{ light, dark }`, which emits one tag per `prefers-color-scheme`. Unset, the document uses June's starter background (`#fbfbf8`), but only when the starter look is the page's whole look: `cssReset` on, and no `global.css` or CSS Modules. With any app stylesheet the background is unknown, so no tag is emitted rather than a guessed colour.

- [#209](https://github.com/junebuild/june/pull/209) [`595772c`](https://github.com/junebuild/june/commit/595772cc4e1075677f490796981cf737018687f2) Thanks [@linyiru](https://github.com/linyiru)! - An app with no icon of its own now also gets a web app manifest, `/manifest.webmanifest`, linked from every page. It gives Android's "Add to Home Screen" the site name, a short name, the description, 192×192 and 512×512 icons (newly generated alongside the others; the 512 is also marked `maskable`, and a test pins that the glyph's ink stays inside the safe zone), and the theme colour when `resolveThemeColor` yields a single one. `display` is `browser`, so the shortcut opens a normal tab; `standalone` stays opt-in through the app's own manifest.

  The short name is the new `site.shortName`, or else the part of `site.name` before " — ", " | ", or ": " ("June — build agents into real apps" → "June"). The pipeline serves the manifest, like the SVG favicon, so dev, the worker, and a static build agree; the static target writes it as a file. An app's own `public/manifest.webmanifest`, `manifest.json`, or `site.webmanifest` is linked instead, and an app with custom icons and no manifest gets none generated. `resolveThemeColor` is now exported from `@junejs/core/document`.

## 0.2.0-dev.47

### Patch Changes

- [#207](https://github.com/junebuild/june/pull/207) [`0ccd10a`](https://github.com/junebuild/june/commit/0ccd10a8b40422eb164cfd4ba5c9e9bd64ba07b1) Thanks [@linyiru](https://github.com/linyiru)! - Content headings are linkable, and every consumer shares one algorithm to link them.

  - **`entry.html` headings carry a GitHub-compatible `id`** at every level (`<h2 id="q--a">Q &amp; A</h2>`), and nothing else: no injected link or class. Rules: lowercase; punctuation, symbols, and emoji drop; letters of every script stay; each space becomes `-`; repeats get `-1`, `-2` in document order. A heading with nothing left becomes `section`. A heading written as raw HTML keeps its attributes; an `id` the author wrote is reused as-is, and a generated `id` never repeats one already in the document.
  - **`entry.headings`**: `{ depth, text, id }[]` in document order, frozen into `_content.ts`. Use it for a table of contents or a structured projection.
  - **`@junejs/core/slug`** exports `slugify` and `createSlugger`, the same algorithm. Code that derives ids elsewhere (for example a search index over the markdown source) imports it, so its deep links match the rendered anchors exactly.
  - The `.md` projection is unchanged (the authored bytes).

  **Breaking for HTML post-processors:** headings were previously emitted bare (`<h2>…</h2>`). A regex that only matches bare headings, such as `/<h([23])>/`, no longer matches.

  To migrate:

  - Accept attributes, e.g. `/<h([2-4])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>/`, and reuse the `id` that is already there instead of assigning a new one.
  - If you only built your own table of contents, read `entry.headings` instead.
  - If you slug headings anywhere else, switch to `createSlugger` from `@junejs/core/slug`, or ids will disagree with the rendered anchors.

## 0.2.0-dev.46

### Patch Changes

- [#205](https://github.com/junebuild/june/pull/205) [`0a47816`](https://github.com/junebuild/june/commit/0a4781607d6434873bfee9cab9989507ba0271bc) Thanks [@linyiru](https://github.com/linyiru)! - An app with no icon of its own now also gets PNG icons: `icon.png` (32×32, for Google Search, which doesn't show SVG favicons), `apple-touch-icon.png` (180×180, for iOS home screens), and a real `favicon.ico`. Before, only the letter SVG existed, and `/favicon.ico` returned that SVG. `june build` rasterizes them into `dist/assets/` with `@resvg/resvg-wasm`, `june dev` renders them on first request with the same code, and the document links them (new `DocumentConfig.icons`).

  The font follows the script of the site name's first character, taken as a grapheme so emoji and characters outside the BMP stay whole; the SVG favicon now uses the same rule instead of `charAt(0)`. Latin, Greek, Cyrillic, and digits use a bundled Inter subset (34 KB, OFL), so they need no network. Han uses the Noto Sans CJK face matching `site.lang` through CLDR likely subtags (`zh` → SC, `zh-TW` → TC, `zh-HK` → HK, `ja` → JP, `ko` → KR; no Han signal → SC, CLDR's default). Kana, Hangul, emoji, and scripts such as Arabic or Devanagari get their own Noto faces. Those come from Google Fonts subset to the one character and are cached in `node_modules/.cache/june/fonts`. A glyph the font lacks is detected rather than drawn as tofu. Offline or unknown scripts draw the square without the character and print a warning; they never fail the build. `site.icon` or an icon file in `public/` turns generation off.

- [#202](https://github.com/junebuild/june/pull/202) [`d1c9f23`](https://github.com/junebuild/june/commit/d1c9f235e887c0253a805c442e4b1a9bf5c3cdc5) Thanks [@linyiru](https://github.com/linyiru)! - Every page now ships the social and SEO tags a link preview needs, with no metadata required. Before, the document emitted OpenGraph tags only when a route set `openGraph`, and never `og:url`, `og:site_name`, `og:locale`, `twitter:card`, or a default canonical, so opengraph.to scored june.build 40. Now `og:title`/`og:description`/`og:type`/`og:site_name`/`og:locale` are always present; `og:url` and `<link rel="canonical">` default to the page URL without its query string (`metadata.canonical` overrides it; `noindex` pages get none); `twitter:card` is `summary_large_image` when there is an image, else `summary`; and the homepage carries WebSite JSON-LD.

  Absolute URLs use the public origin: an i18n locale's own domain for its pages, else a new `site.url`, else `https://<deploy.domain>`, else the request origin. The `june build` prerender host is never used. With no public origin, the URL-derived tags are omitted, and a root-relative `openGraph.image` resolves against the origin or is dropped. Homepage detection uses the matched route, so a locale home (`/de`) and `/index` count, and RSC pages get the same tags. New optional fields: `site.twitter` (→ `twitter:site`), `openGraph.imageAlt`/`imageWidth`/`imageHeight`, and `metadata.twitter.card`/`creator`.

## 0.2.0-dev.45

### Patch Changes

- [#196](https://github.com/junebuild/june/pull/196) [`7a8fff4`](https://github.com/junebuild/june/commit/7a8fff4ee78be4bd576824daca8d4b4acedbdc05) Thanks [@linyiru](https://github.com/linyiru)! - `anthropic({ client: new Anthropic() })` now type-checks against the real `@anthropic-ai/sdk` ([#195](https://github.com/junebuild/june/issues/195)). `AnthropicStreamEvent.delta` was an all-optional object type — a TypeScript "weak type" — and the SDK's stream also yields `message_delta`, whose `delta` (`{ stop_reason, stop_sequence, … }`) shares none of its keys, so `tsc` rejected the whole client (runtime was fine; Bun doesn't type-check). `delta` is now `unknown` and the adapter narrows it where it reads text and thinking deltas; an index signature would not have been enough, since the SDK declares its deltas as interfaces. The `as unknown as AnthropicClient` workaround can be dropped. A compile-time test now asserts the real SDK client against `AnthropicClient`, so SDK drift fails CI instead of an app's build.

## 0.2.0-dev.44

### Patch Changes

- [#191](https://github.com/junebuild/june/pull/191) [`d062d48`](https://github.com/junebuild/june/commit/d062d48c1fe675fe0a18d1fad3eb143c1a270959) Thanks [@linyiru](https://github.com/linyiru)! - `anthropic()` checks that the loaded SDK's default export can actually be constructed, not just that it is a function. Arrow, async and generator functions pass a `typeof` test but not `new`, so an interop-wrapped module could still reach the low-level "… is not a constructor" error the [#171](https://github.com/junebuild/june/issues/171) message was meant to replace; it now gets the helpful error too. The check uses `Reflect.construct` with the export only as `new.target`, so the export is never run. The SDK loading moves into `loadAnthropicSdk(importSdk?)` (exported; `importSdk` is a test seam), which lets the import-rejection path — and its `cause` — be tested directly.

- [#190](https://github.com/junebuild/june/pull/190) [`68e7adc`](https://github.com/junebuild/june/commit/68e7adc9f5912907e042bacb61296eac19ef3a79) Thanks [@linyiru](https://github.com/linyiru)! - Follow-ups to native session eviction ([#174](https://github.com/junebuild/june/issues/174)). The server↔core runtime contract moves to v2 (`RUNTIME_API_VERSION` in core, the expected number in server, in lockstep): `NativeRuntime` now calls `AgentSession.idle()`, so a server paired with an older, nested core copy fails at construction with both versions named instead of at the first eviction with "idle is not a function". `maxSessions` is validated — an integer >= 1, or `Infinity` for no cap; `0`, negatives, fractions and `NaN` throw a `RangeError` at construction.

## 0.2.0-dev.43

### Patch Changes

- [#185](https://github.com/junebuild/june/pull/185) [`f797398`](https://github.com/junebuild/june/commit/f7973988af18f25ce5e3c27637c526949512b44f) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel({ stream: true, intermediateText: "status" })` keeps pre-tool text out of the answer ([#175](https://github.com/junebuild/june/issues/175)). Streaming forwarded text from every model step, so a step that said "Let me search the docs…" before calling a tool left that preamble at the top of the posted answer. With `intermediateText: "status"`, each step's text is held until the step ends: if it ends in a tool call, the text renders as progress — a task-timeline entry when `tasks` is on, otherwise the status line under the composer — and only the final step's text becomes the answer. A Slack stream can't take text back and a step's outcome is known only when it ends, so the answer then appears whole rather than token by token. The default, `"answer"`, keeps today's behavior.

## 0.2.0-dev.42

### Patch Changes

- [#188](https://github.com/junebuild/june/pull/188) [`04909db`](https://github.com/junebuild/june/commit/04909dbf82dc45e3f003026d8ca8895e9adb8108) Thanks [@linyiru](https://github.com/linyiru)! - `runAdapterConformance`: a transport stub that captures the serialized request body (a string) is no longer serialized a second time before the content checks. The escape-sensitive "string tool result reaches the provider verbatim" scenario ([#172](https://github.com/junebuild/june/issues/172)) misread that extra layer and failed a faithful adapter; object-shaped captures are stringified as before.

## 0.2.0-dev.41

### Patch Changes

- [#182](https://github.com/junebuild/june/pull/182) [`cc70d23`](https://github.com/junebuild/june/commit/cc70d236c6824f4edc207c87ba094b299cdbeb15) Thanks [@linyiru](https://github.com/linyiru)! - `anthropic()`'s missing-SDK error now names the bundling fix ([#171](https://github.com/junebuild/june/issues/171)). The adapter loads `@anthropic-ai/sdk` lazily through a non-literal specifier so the dependency stays optional — which also makes it invisible to bundlers, so a `bun build --compile` binary or a single-file Worker bundle fails at the first model call unless a `node_modules` sits beside it. The error said only "install @anthropic-ai/sdk", which is wrong advice there. It now says to import the SDK in the app and pass `client: new Anthropic({ … })`, keeps the import failure as `cause`, and also covers a module that loads without a usable default export (previously "undefined is not a constructor"). The `client` option's doc says the same, and `examples/agent-edge` — which called `anthropic()` without `client` and without the SDK as a dependency, so it could not have loaded on workerd with a key set — now injects it, like the worker `june build` generates.

- [#179](https://github.com/junebuild/june/pull/179) [`b418d53`](https://github.com/junebuild/june/commit/b418d537ded688ddcae1098b1ae39c821650f813) Thanks [@linyiru](https://github.com/linyiru)! - The native `mountAgent` now provides `ctx.runStream` and `ctx.resumeStream` ([#169](https://github.com/junebuild/june/issues/169)). Before, its `ChannelContext` had only `run`/`runDetached`/`resetSession`, so `slackChannel({ stream: true })` silently fell back to one `chat.postMessage` at the end of the turn, Approve/Deny clicks on a parked turn hit "the host provides no resumeStream", and `receive()` refused proactive delivery — all of which work on the edge Durable Object. Both seams run over the in-process session (`start()`/`resume()` plus an eager per-turn subscription, the same iterator the DO's delivered renders use, now shared from `turn-events.ts`), so a channel behaves the same on both hosts. With `stream` off, Slack replies on the native host now go through the HITL-aware post-once render as they do on the edge.

  Also fixed in core: every turn that ends in a rejection now announces a terminal event. A live consumer (this runStream, and the edge Durable Object's SSE stream alike) ends on turn.completed / failed / cancelled or input.requested, and some rejections emitted none, so it hung forever: a turn refused on the session chain because an earlier queued turn had parked meanwhile, and a store error while opening a turn or while recording its cancellation or park. `AgentSession` now emits `turn.failed` for any rejected turn that has not already announced its end; a turn that did is left alone, and `result()` is unchanged.

- [#183](https://github.com/junebuild/june/pull/183) [`3ad841c`](https://github.com/junebuild/june/commit/3ad841ce43daa5a5fb6af79927e840e117a6c979) Thanks [@linyiru](https://github.com/linyiru)! - `NativeRuntime` no longer keeps every session actor forever ([#174](https://github.com/junebuild/june/issues/174)). It memoized one `AgentSession` per `agent:id` in a Map that was never pruned, and with `slackChannel` every thread is a session, so a long-running host grew by one actor per thread for its whole life. The memo is now an LRU with a soft cap, `createNativeRuntime(agents, path, { maxSessions })` (default 1000; also `createAgentRuntime(agents, { maxSessions })`): past it, the least recently used idle actors are dropped and rebuilt from SQLite on their next use. An actor is only dropped when `AgentSession.idle()` (new) is true — no turn running or queued, no reset pending — and nothing is subscribed to its events, so busy sessions can take the count past the cap. Call `runtime.session()` at the point of use rather than holding an `AgentSession` across awaits. The memory backend is unchanged: its actors are its state, so it cannot evict.

- [#180](https://github.com/junebuild/june/pull/180) [`784388b`](https://github.com/junebuild/june/commit/784388b6b197e8dc23d8d0f7195581fc227a51af) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel` drops Slack redeliveries of an event it already handled ([#170](https://github.com/junebuild/june/issues/170)). Slack redelivers an Events API event (`x-slack-retry-num`) with the same envelope `event_id` when a delivery didn't get a 2xx within 3 s — a slow ACK, an error response, or a connection/TLS failure; the channel treated each one as new, ran a second turn and posted a duplicate answer. It now remembers `event_id`s per mount path (module scope, like the [#90](https://github.com/junebuild/june/issues/90) counters, so it survives the edge mount's per-request construction) and ACKs a repeat with 200 before anything runs — observers included. An id is recorded only once its delivery is ACKed, so a delivery that fails first (an `accept` callback that throws, say) is retried and handled rather than dropped. Dropped repeats count as `diagnose().counters.duplicates`, with a hint to check ACK latency and the response path back to Slack. Ids are kept for 10 minutes (past Slack's retry window), at most 5,000 per path. Per isolate, so on the edge a retry landing on a different isolate is not caught.

- [#181](https://github.com/junebuild/june/pull/181) [`38abeae`](https://github.com/junebuild/june/commit/38abeae8ab444ac66e8cdbc279aa602f94858bef) Thanks [@linyiru](https://github.com/linyiru)! - The Anthropic adapter passes a string tool result through as-is ([#172](https://github.com/junebuild/june/issues/172)). It `JSON.stringify`'d every result, so a tool returning prose or JSON it had serialized itself reached the model as a quoted, escaped string (`"[{\"id\":…}]"`) — more tokens, harder to read. Non-string results are still JSON-encoded. The adapter conformance suite (`runAdapterConformance` in `@junejs/core/test`) gains a ninth scenario, "string tool result reaches the provider verbatim", so every adapter is held to the same contract; an adapter that encodes strings a second time now fails it.

## 0.2.0-dev.40

### Patch Changes

- [#176](https://github.com/junebuild/june/pull/176) [`3a21f13`](https://github.com/junebuild/june/commit/3a21f13c0f52be58b5bf087d22e685be47f1a1c5) Thanks [@linyiru](https://github.com/linyiru)! - Fix a turn loop that spun forever, synchronously, when a tool call reused an id an earlier call in the same session had used ([#167](https://github.com/junebuild/june/issues/167)). Tool steps were checkpointed under `tool:<callId>`, but a provider call id is only unique within one reply (some providers mint `call_0` on every reply; the mock behind the report restarted at `toolu_1`). The later call found the earlier step "cached", skipped the tool without answering it, and the loop re-read the unchanged transcript without ever yielding — pinning the host at 100% CPU with its event loop blocked, so every other session on the process froze with it. Under a burst of Slack mentions on the native host this presented as a concurrency livelock; it was not one.

  Tool steps are now keyed `tool:<n>:<callId>`, where `n` is the transcript index of the assistant message that made the call (the same `n` as its `model:<n>` step), and the engine decides which calls are still owed a result from the transcript rather than the step cache. That also fixes a replay that crashed mid-batch: it used to skip the batch's remaining calls and ask the model with a `tool_use` left unanswered (a provider 400); it now runs them first. `turn.failed`'s `step` and crash-injection step ids use the new form. A turn persisted by an older version replays correctly: calls it already answered are recognized by their tool messages.

## 0.2.0-dev.39

### Patch Changes

- [#163](https://github.com/junebuild/june/pull/163) [`8f26396`](https://github.com/junebuild/june/commit/8f2639650be7a6c5baba8f2042d9173c4115d829) Thanks [@linyiru](https://github.com/linyiru)! - The client router no longer hijacks fragment navigations. Browsers fire `popstate` for a `#hash` change too — a table-of-contents click, a pasted same-page deep link, back/forward between two anchors — and both routers (morph and Flight) treated every `popstate` as a history traversal: they re-fetched the page the reader was already on, re-applied it, and scrolled to `(0, 0)`. The visible symptom was an anchor jump that "worked" for half a second and then snapped back to the top of the page.

  Each router now remembers the page (path + query) it last landed on and ignores a `popstate` that lands on the same page; the browser's own fragment scrolling is left intact. As the other half of the same contract, a soft-navigated link that carries a hash (`/guide#install`) now lands on that element after the morph — matching a hard load — and only falls back to the top when the hash names nothing on the new page. (The Flight router keeps landing at the top: its React render is asynchronous, so the target element does not exist yet when it would scroll.)

## 0.2.0-dev.38

### Minor Changes

- [#160](https://github.com/junebuild/june/pull/160) [`80576b2`](https://github.com/junebuild/june/commit/80576b274d7cb1be57875476b77b7b416d974d96) Thanks [@linyiru](https://github.com/linyiru)! - Google Drive access for agents — as a new `provider` connection kind.

  - `connections` gains a third kind alongside `mcp` and `openapi`:
    `defineProviderConnection({ name, connect, requiresPrincipal? })`. A provider
    brings its OWN transport — `connect({ requiresPrincipal })` returns the
    provider's tools as
    `defineAction`s — for remotes the generic mcp/openapi clients can't express
    (multipart uploads, `alt=media` downloads, compound path→id operations). It
    still joins the connection lifecycle: `connectAll` reports it (kind
    `"provider"`), isolates its failures (a broken provider never takes the agent
    down), the durable/edge target wires it lazily, and `requiresPrincipal` stamps
    every tool it exposes.
  - `@junejs/core/google-drive`: `googleDriveConnection(config)` is the first
    provider — Google Drive read/write for an agent (`list_files`, `find_file`,
    `read_file`, `create_file`, `update_file`, `save_file` upsert-by-path,
    `create_folder`, `delete_file`). Drop it in `connections/google-drive.ts`.
    `googleDriveTools(config)` is also exported for spreading the raw actions into a
    programmatic `defineAgent`. Pure + `fetch`-only (edge-safe, no `node:*`).
    Identity mirrors connections: the OAuth2 access token is resolved per call,
    server-side via `auth(ctx)` (never reaches the model), so a multi-tenant app
    mints the caller's short-lived token. Read/list/find carry `readOnlyHint`,
    `delete_file` carries `destructiveHint` (`save_file` intentionally has no
    `idempotentHint` — its upsert is a non-atomic find-then-create).
  - A `tools/*.ts` file may now default-export one tool OR an array of tools;
    `defineAgent`/`assembleDurable` flatten arrays (native discovery and the
    edge-compiled module both).

## 0.2.0-dev.37

### Patch Changes

- [#158](https://github.com/junebuild/june/pull/158) [`ffdb05c`](https://github.com/junebuild/june/commit/ffdb05c83400632cde32abd59b86bb8186a48b6a) Thanks [@linyiru](https://github.com/linyiru)! - crispChannel speaks Crisp's PRIVATE NOTES — the agent's channel to the human operators (same message endpoint, `type: "note"`; the visitor never sees one). Three seams, one per authorship: the `crisp_send_note` tool lets the agent hand reference context / findings / a preliminary assessment to the human team mid-turn, even when it shouldn't (or can't) answer the visitor; `replyAs: "note"` turns the ENTIRE reply path into operator-only drafts — the supervised-rollout mode where turns run normally but the agent isn't yet trusted to speak (flip back to `"message"` to go live); and `post(target, { text, note: true })` lands an app-authored note deterministically (e.g. a mirror-mode shadow turn's output). Slack's `post` fails closed on `note: true` — it has no private-note concept, and downgrading operator-only content to a public message would leak it. Also fixes `post()` hardcoding `X-Crisp-Tier: "plugin"` — the `tier` option's contract is that it rides on every outbound call. Model-supplied `websiteId`/`sessionId` (tool arguments) are hardened before they reach a REST path: each id is encoded as a single path segment and exact dot-segments (`.`/`..`) are rejected, since `encodeURIComponent` leaves `.` unescaped and URL normalization would otherwise let a `..` id retarget the authenticated call.

## 0.2.0-dev.36

### Patch Changes

- [#150](https://github.com/junebuild/june/pull/150) [`502d895`](https://github.com/junebuild/june/commit/502d89555c76cb11254fac2df09cfdb22b0384d3) Thanks [@linyiru](https://github.com/linyiru)! - Agent-level surfaces — per-surface behavior gets a home, and its mechanics get teeth ([#149](https://github.com/junebuild/june/issues/149)).

  How an agent behaves when reached over a given surface is agent behavior, not transport configuration — two agents sharing one channel carry different behavior; the transport carries none. The `channels/<source>.md` overlay convention conflated the two (and failed its blind-guess test 8/10: it reads as deletable docs). It is replaced by two agent-level pieces:

  **`instructions.<source>.md`** at the agent root is the surface's instruction variant: discovered by convention (and inlined by `june gen` for the edge), applied to turns whose inbound event arrives through that source — the file alone activates it, composing after the base instructions by default. The name is its own documentation: in the measurement round the shape scored 10/10 on the blind-guess test the old convention failed and 80/80 across the full prediction quiz — including zero divergence on how the grammar would generalize to locales (`instructions.slack.zh-TW.md`). Locale variants themselves are a planned follow-up, not parsed yet: only single-segment sources (`instructions.<source>.md`) are recognized today, and a variant-shaped filename the grammar doesn't parse warns loudly at discovery/gen instead of sitting silently inert.

  **`agent.ts` `surfaces`** carries the mechanical policy the prose used to beg for: `surfaces: { slack: { mode: "replace", denyTools: ["record_assessment"] } }`. `mode: "replace"` makes the variant the turn's ENTIRE system prompt — the runtime drops the base mechanically instead of the overlay pleading "disregard the above". `denyTools` removes tools from that surface's turns at the same per-turn choke point as `requiresPrincipal`: unlisted to the model and undispatchable (a hallucinated call fails as an unknown tool) — enforcement, not suggestion, and prompt-injection-proof. Both persist through the suspend checkpoint, so resumed turns keep their policy. Fail-loud edges: a `mode` whose variant file is missing throws at assembly/build; a source authored in both the new pieces and the legacy map throws (one source of truth); a policy matching no mounted channel warns (the old silent-no-fire orphan, surfaced).

  The prose file stays zero-power — editing it changes what the model is told, never what the system does; all mechanics are typed code. `channelInstructions` remains as the programmatic escape hatch (now also accepting `ChannelPolicy` objects), and `channels/<name>.md` keeps working for one dev-series with a loud deprecation warning at discovery and at `june gen`, pointing to the new location. Channels themselves stay pure transport; channel-intrinsic format guidance for built-in channel authors is a possible follow-up, tracked separately.

## 0.2.0-dev.35

### Patch Changes

- [#148](https://github.com/junebuild/june/pull/148) [`3c6e981`](https://github.com/junebuild/june/commit/3c6e98100d109f996f36cb876a3399e088da4d9a) Thanks [@linyiru](https://github.com/linyiru)! - Workers consumers can bundle @junejs/core again — the redis store's lazy `import("bun")` no longer leaks into dist as a literal ([#141](https://github.com/junebuild/june/issues/141)).

  The source already guarded the Bun-only redis path with a non-literal specifier, but tsdown/rolldown constant-folded `const s = "bun"; import(s)` back into a literal `import("bun")` in `dist/cache.js` — and cache.ts sits in @junejs/core's root import graph, so EVERY consumer whose own bundler resolves imports statically (wrangler/esbuild for Workers) failed with `Could not resolve "bun"` even though the redis path never executes there. The specifier now lives in data (a `Map` lookup no bundler evaluates), the packed dist is verified fold-free by `scripts/smoke-packed.sh` (a plain-const guard survived in one module and folded in another — the optimizer's inlining is heuristic, so the guard is now asserted, not assumed), and the original repro (`wrangler deploy --dry-run` on examples/agent-edge) bundles clean.

## 0.2.0-dev.34

### Patch Changes

- [#147](https://github.com/junebuild/june/pull/147) [`cc5905e`](https://github.com/junebuild/june/commit/cc5905ebd7b1498250ed1fc28223121072c059e7) Thanks [@linyiru](https://github.com/linyiru)! - Edge channel webhooks + lazy DO connections — the last two [#139](https://github.com/junebuild/june/issues/139) items.

  **Channel webhooks route through the built worker.** `WorkerManifest.agentChannels` carries the compiled agent module's channels (Channel or `(env) => Channel` factories), and `createWorker` mounts them via `durableChannelSurface` next to the chat endpoint — gated by `agent.runtime.channels` (default on). The missing piece was the execution context: webhook channels ACK fast and finish their work on `waitUntil`, so `createWorker.fetch` (and `withAssets`) now accept workerd's `ctx` as an optional third parameter (`WorkerExecutionContext`) and thread `waitUntil` into the per-request channel surface. Channel construction per request is the documented pattern — `resolveChannel` is a call, and the services bag memoizes per (env, agentName). The generated entry assembles `__agentDef` before `createWorker` and passes `agentChannels: __agentDef.channels`, so a June-native app's webhooks now mount with zero glue, matching what the hand-written wrangler-first examples always did.

  **Connections wire lazily in the DO.** `DoAgentDef.connections` accepts the compiled connection definitions (external MCP/OpenAPI servers); `connectAll` is network I/O a DO constructor can't await, so they resolve at the first turn — alongside the resources provider, behind one `ready()` gate hoisted before every synchronous scope-and-subscribe section — and their `<connection>__<tool>` tools merge into the agent's tool set before any session is constructed. A failed connection is reported and skipped (never throws), matching native assembly. `assembleDurable` now passes `connections` through, so the generated DO (and any hand-written shell spreading it) gets outbound tools with no extra wiring — the native/edge capability gap for connections is closed.

## 0.2.0-dev.33

### Patch Changes

- [#140](https://github.com/junebuild/june/pull/140) [`c4b2a28`](https://github.com/junebuild/june/commit/c4b2a289b409c65a2827c42c6c4abea1c43ea828) Thanks [@linyiru](https://github.com/linyiru)! - Agent directory compile — the agent/ convention mounts on the edge ([#139](https://github.com/junebuild/june/issues/139)).

  `discoverAgent` is fs-based and native-only, so every edge consumer hand-assembled what the directory already declares: statically imported tools in a hand-maintained registry, instructions bundled via the wrangler `[[rules]]` Text hack (plus a mirroring vitest md-loader and `readFileSync` in Node scripts — three loaders kept honest only by discipline), manually wired `channelInstructions`, and no skills at all — nothing on the edge synthesized `read_skill`, so authored `skills/*.md` were inert. `june gen` now compiles the directory into `agent/_agent.gen.ts`: static imports for code (tools/channels/connections), prose inlined as string literals (instructions, channel overlays, skills — parsed at init by core's `parseSkill`, so a parser improvement never requires regeneration). Plain erasable TypeScript: bundles under wrangler/Rolldown, imports under bun test and Node type stripping, no loader plugins anywhere. `june gen --check` (and plain `git diff --exit-code` after `june gen`) is the CI staleness gate; `.ts` import extensions are kept when the consumer's tsconfig enables `allowImportingTsExtensions` (Node type-stripping consumers), dropped otherwise.

  One assembly path, two targets — `@junejs/core/agent-config` gains the shared entry points both runtimes go through, so native discovery and the compiled module cannot drift. `AgentModule` is the raw directory shape (channels stay unresolved factories; connections stay definitions — both resolve where the agent actually runs). `assembleAgent(module, env)` is the native side: resolves channel factories, wires connections (`connectAll`), hands everything to `defineAgent` — `discoverAgent` is now a thin fs scan feeding it. `assembleDurable(module)` is the DO side: adapted tools + a synthesized `read_skill`, the system prompt pre-composed with the skill index (`buildSystemPrompt`), channel factories passed through untouched for the DO to resolve with its own env — spread it into `new AgentDurableObject(ctx, { ...assembleDurable(agentModule), model, env, services })`. Skills therefore mount on the Durable Object target for the first time.

  The directory convention grows two pieces the first real consumer already reached for: `channels/<source>.md` is discovered as that channel's `channelInstructions` overlay (native and compiled alike), and skill frontmatter supports `when-to-use` (hyphenated keys now parse; `Skill.whenToUse` rides the prompt's skill index line so the model can decide whether to load a body without spending a tool call). `parseSkill` moved to `@junejs/core/agent-config` — pure, shared by discovery, the compiled module, and tests. `_`-prefixed files under an agent directory are now private by convention (never scanned), which is also what keeps `_agent.gen.ts` itself out of the scan. `examples/agent-edge` is restructured to the compiled pattern: the definition lives in `agent/`, the worker keeps only the DO shell (model + env wiring) and the routed surfaces.

  Follow-up (tracked in [#139](https://github.com/junebuild/june/issues/139)): `june build` sets `WorkerManifest.agentName` and emits the DO class + wrangler `durable_objects`/`migrations` bindings so a June-native app's edge auto-mounts with zero hand-written worker; lazy connection wiring in the DO.

## 0.2.0-dev.32

### Patch Changes

- [#137](https://github.com/junebuild/june/pull/137) [`17988f3`](https://github.com/junebuild/june/commit/17988f3f6ae2349f0f6c9589b2f8ff68c2c380cd) Thanks [@linyiru](https://github.com/linyiru)! - Channel turn control ([#129](https://github.com/junebuild/june/issues/129)): cancel-and-replace and session reset.

  Cancel-and-replace — a correction sent while a turn is still running supersedes it instead of queuing behind it: the engine polls a per-turn cancel flag at checkpoint boundaries only (between model deltas, between tool calls), so a cancelled turn always leaves a transcript the next turn can build on — a partially-run tool batch is closed with synthetic results, nothing dangles. `start({ replace: true })` / `/turn?replace=1` / a `replace` flag on ChannelContext run variants supersede every unfinished turn (a suspended approval is never cancelled); the turn settles as `{ status: "cancelled" }` and emits `turn.cancelled`. slackChannel adopts it via the opt-in `replaceInFlight` option (message/app_mention only) and renders a superseded stream with a "(superseded)" note.

  Session reset — `ctx.resetSession()` / `POST /reset` / `AgentSession.reset()` terminally retires a session's accumulated history: unfinished turns are superseded, then messages/steps/status are ARCHIVED under a generation counter (the audit trail — never deleted) and live state starts fresh (empty transcript, open initiator seat, any stale suspended park cleared). The session's address never changes; the returned `previousSession` handle (`<session>#g<N>`) names the archived generation. All three SessionStores (Durable Object, native SQLite, memory) implement the archival.

## 0.2.0-dev.31

### Patch Changes

- [#135](https://github.com/junebuild/june/pull/135) [`acb081e`](https://github.com/junebuild/june/commit/acb081e3fabf48431dbf8b11afc9e027b9e41301) Thanks [@linyiru](https://github.com/linyiru)! - `ToolContext.initiator` — who OPENED the session, distinct from who is speaking now ([#128](https://github.com/junebuild/june/issues/128)).

  The first resolved principal any turn arrives with is recorded durably under a reserved
  step key (no SessionStore contract change; survives eviction with the rest of the log)
  and is immutable thereafter. Tools now see both identities: `ctx.principal` stays the
  CURRENT turn's resolved identity, `ctx.initiator` is the session's opener — so a
  multi-participant thread can express policies like "only the initiator may widen the
  query's scope". Deliberately not part of the `requiresPrincipal` gate: tool visibility
  keys off the current speaker, so an anonymous follow-up in an operator-opened session
  does not inherit the operator's tools. An anonymous opener doesn't claim the seat — the
  first RESOLVED principal does.

## 0.2.0-dev.30

### Patch Changes

- [#133](https://github.com/junebuild/june/pull/133) [`fba01b9`](https://github.com/junebuild/june/commit/fba01b9060774db087594a7e825e8c4e2ff4a73f) Thanks [@linyiru](https://github.com/linyiru)! - Delivered resume — a HITL continuation now survives the edge waitUntil ceiling, and the
  Approve/Deny buttons can require native confirmation.

  An approved/denied turn's continuation was consumed by the webhook isolate inside
  `ctx.waitUntil`: a continuation running past the post-ACK grace was cancelled silently,
  leaving the prompt stuck on "_Working…_" forever. This completes the delivered-turns story
  (the reply-bearing inbound leg shipped earlier):

  - **`POST /resume?deliver=1`** (AgentDurableObject): applies the answer, 202s, and renders
    the continuation through the source channel's new **`deliverResume()`** under the DO's
    own lifetime. Capability is refused with a **501 before the answer applies** — the
    `DeliverUnsupportedError` contract, so a consumer-side fallback cannot double-answer
    (the engine would 409 the second apply). Engine rejections (403 unauthorized clicker /
    409 stale-or-double click) pass through with their meaning intact.
  - **`ctx.resumeDelivered`** (ChannelContext, provided by `durableChannelSurface`) exposes
    it; **slackChannel** prefers it on Approve/Deny clicks and falls back to `resumeStream` +
    worker-side rendering only on the typed refusal. Rejections keep today's UX: an
    ephemeral note to the clicker, buttons intact for the rightful answerer.
  - **One renderer, two isolates:** the continuation renderer (progress → outcome / failure
    / next approval, updating the prompt message in place) is now a single function shared
    by the worker-side fallback and `deliverResume`. New exported `ResumeDeliveryTarget`.
  - **`approvalConfirm`** (slackChannel, off by default): attaches Slack's native
    confirmation dialog to the Approve/Deny buttons — a modal must be confirmed before the
    interaction fires (the Deny dialog styled danger). Fat-finger protection for approval
    buttons in busy channels.

## 0.2.0-dev.29

### Patch Changes

- [#131](https://github.com/junebuild/june/pull/131) [`128d733`](https://github.com/junebuild/june/commit/128d733a21465910bbf97d7e918deee15e6e920a) Thanks [@linyiru](https://github.com/linyiru)! - ModelFinish — adapters report WHY generation stopped; the engine fails abnormal-empty turns loudly.

  Every provider ships a why-it-stopped field (the Messages API's `stop_reason`, Gemini's
  `candidates[].finishReason`) and documents that an abnormal stop — token limit, content
  filter, malformed tool call — may carry NO content. An adapter that ignores the field
  converts such a stop into a graceful empty reply, which the engine then "completes"
  silently: the turn ends with `""`, a channel renders nothing, and nobody is told why.

  - `ModelDelta`'s `done` gains an optional `finish?: ModelFinish` — `{ reason: "stop" |
"max_tokens" | "content_filter" | "malformed_tool_call" | "refusal" | "other", raw?
}`, with the provider's own enum value preserved in `raw`. `replyStream` accepts it as
    an optional second argument.
  - The engine fails the model step when the finish is abnormal AND the reply is empty
    (no text, no tool calls) — thrown before the checkpoint, so it retries like any model
    failure and surfaces via `turn.failed` / `onTurnError`. A reply WITH content under an
    abnormal reason still commits (truncated-but-usable), and adapters that report no
    finish keep today's behavior — deliberate empty completions (tool-only turns) stay
    legitimate.
  - `anthropic()` now reads `finalMessage().stop_reason` (typed on @anthropic-ai/sdk
    ≥0.60's Message) and maps it via the exported `finishFromStopReason`: end_turn /
    stop_sequence / tool_use → stop; max_tokens / model_context_window_exceeded →
    max_tokens; refusal → refusal; anything else → other.

## 0.2.0-dev.28

### Patch Changes

- [#127](https://github.com/junebuild/june/pull/127) [`8d0544f`](https://github.com/junebuild/june/commit/8d0544f8df00c8d5cb0231271300eced730d091a) Thanks [@linyiru](https://github.com/linyiru)! - slackChannel gains `resolveIdentity` — the Slack sibling of crispChannel's identity seam.

  Map the platform-verified sender (the ids inside the signature-verified event payload) to
  the app's own Principal before any consumer of a normalized event runs. Unlike Crisp —
  where webhook user fields are client-writable hints and evidence must be pulled over REST —
  Slack's sender facts are already the platform's own assertion, so the resolver is a pure
  policy decision with no extra latency. The result is pinned on `event.principal`, flows to
  `ToolContext.principal`, and gates `Tool.requiresPrincipal` tools; observers and the
  respond path share one resolution (the crisp channel's exact pattern). Fail-closed: a
  throwing resolver reports to `onError` and the turn runs anonymous.

  The exported `SlackIdentity` type separates two facts a grant must not conflate: `teamId`
  is the ENVELOPE workspace (where the app received the event — a Slack Connect external
  participant in a shared channel arrives under the same envelope), while `senderTeamId`
  carries the sender's home workspace when Slack includes it on the event. Elevated
  (staff/operator) grants should verify membership explicitly — an explicit user-id
  allowlist, a users.info lookup, or both — never the envelope team alone:

  ```ts
  resolveIdentity: ({ userId, senderTeamId }) =>
    userId && STAFF_USER_IDS.has(userId) && senderTeamId === OUR_TEAM
      ? { id: `slack:${userId}`, kind: "operator" }
      : null,
  ```

## 0.2.0-dev.27

### Patch Changes

- [#125](https://github.com/junebuild/june/pull/125) [`ddb8a0c`](https://github.com/junebuild/june/commit/ddb8a0cb1b5b11483c920d3cad5f9d46a1f66a3a) Thanks [@linyiru](https://github.com/linyiru)! - Delivered turns — a reply-bearing turn's rendering now survives the edge waitUntil ceiling.

  A streamed inbound reply (Slack `respondTo` + `stream: true`) used to be rendered by the
  WORKER consuming the DO's SSE turn stream inside `ctx.waitUntil` — so a turn running past
  the post-ACK grace (~30s) was cancelled mid-flight: no `turn.failed`, no `onTurnError`, no
  reply, nothing in the thread (production failure mode: a multi-round Q&A turn ended in
  silence). `runDetached` ([#77](https://github.com/junebuild/june/issues/77)) already rescued _reply-dropping_ shadow turns; this adds the
  reply-bearing sibling:

  - **`ctx.runDelivered`** (ChannelContext, provided by `durableChannelSurface`): start the
    turn and have the TURN'S HOST render the reply — 202 on acceptance, nothing held open.
  - **`POST /turn?deliver=1`** (AgentDurableObject): renders the turn's event stream through
    the source channel's own `deliver()` (the P4 §9 renderer) from INSIDE the DO, under the
    DO's own lifetime. Requires the channel wired via `DoAgentDef.channels`; refuses with a
    **501 before starting the turn** otherwise.
  - **`DeliverUnsupportedError`** (agent-config): the surface maps that pre-start 501 to this
    typed rejection — the one error a channel may answer with a consumer-side rendering
    fallback (`ctx.runStream`) without double-running the turn.
  - **slackChannel** now prefers `ctx.runDelivered` on its streaming `respondTo` path and
    falls back to worker-side rendering only on `DeliverUnsupportedError`.

  Adopting on the durable edge: pass the same channel factories to the DO —
  `new AgentDurableObject(ctx, { …, channels: [slackChannel], env })` — or the channel falls
  back to the old (ceiling-bounded) worker-side rendering.

## 0.2.0-dev.26

### Minor Changes

- [#121](https://github.com/junebuild/june/pull/121) [`fea4078`](https://github.com/junebuild/june/commit/fea407877de98adda39c2f277d45157ea9a8d6f0) Thanks [@linyiru](https://github.com/linyiru)! - Actions gain identity + standards-aligned metadata; connections gain per-call identity.

  - `defineAction({ requiresPrincipal })`: one identity gate, enforced on EVERY
    dispatch path — `invokeAction` (UI POST, /mcp tools/call) rejects when
    `ctx.user` is absent, `actionToTool` copies the flag so the turn engine hides
    the bridged tool from anonymous turns entirely, and the Flight server
    reference registers as a fail-closed wrapper (an RSC dispatch that doesn't
    thread an identified ActionContext throws).
  - `createPipeline({ identity })` (@junejs/june): the auth integration's seam —
    resolve the request's principal once and the built-in `/mcp` mount dispatches
    with it, so `requiresPrincipal` actions and per-call connection `auth(ctx)`
    work end to end on that surface. Absent → anonymous (gated actions reject).
  - `actionToTool` now threads the turn's identity: `ToolContext.principal` maps
    onto `ActionContext.user` — the same field a UI or /mcp dispatch carries — so
    one authorization check inside an action covers every path (this was
    previously an empty `{}` with a "threads real identity later" comment).
  - `defineAction({ annotations })`: MCP ToolAnnotations (2025-11-25 —
    readOnlyHint/destructiveHint/idempotentHint/openWorldHint/title). Advisory
    metadata; June's /mcp gateway re-serves them so MCP clients can drive
    permission UX. A connection carries a remote MCP tool's annotations through
    unchanged (gateway fidelity).
  - Connection `auth` is now `(ctx?: ActionContext) => {token}` — resolved per
    call with the caller's identity, so an auth can mint per-tenant short-lived
    credentials instead of holding one static key. Called without ctx at
    discovery time (initialize/tools/list/OpenAPI doc fetch); zero-arg auths are
    unaffected (backward compatible).
  - Connection `requiresPrincipal` stamps every action the connection exposes —
    a tenant-scoped remote's tools are invisible on anonymous turns.

## 0.1.1-dev.25

### Patch Changes

- [#119](https://github.com/junebuild/june/pull/119) [`b1c31e4`](https://github.com/junebuild/june/commit/b1c31e4781a55013b266e709988331c256c90f11) Thanks [@linyiru](https://github.com/linyiru)! - Channel identity seam: WHO IS SPEAKING becomes a first-class, trusted turn input.

  - `crispChannel({ resolveIdentity })`: before any consumer of a normalized event runs
    (the turn AND the observers — observe-mode shadow pipelines included), the channel
    pulls the conversation's verification evidence over authenticated REST and hands it
    to the resolver as a `CrispIdentity`: `verified`/`email`/`method` derive only from
    Crisp's `verifications` array with backend-asserted methods (`sdk` — the chatbox
    HMAC email signature — or `api`); client-writable `meta`/session-data ride along as
    clearly-separated hints. The resolver maps a trusted email to the app's own
    `Principal` (the same type `ActionContext.user` carries — one identity model across
    UI, /mcp, and channel turns). Fail-closed everywhere: a failed lookup arrives as
    `{ fetched: false, verified: false }`, a throwing resolver reports to `onError` and
    the turn runs anonymous.
  - `InboundEvent.principal` + `ToolContext.principal`: the resolved principal rides the
    event across the /turn RPC, survives suspend checkpoints, and is mirrored onto every
    tool's ctx — tools key tenant-scoped queries and credentials off it, never off
    model-supplied input.
  - `Tool.requiresPrincipal`: on a turn without a principal the tool is absent by
    construction — not listed to the model, not resolvable by a hallucinated call
    (fails loudly as unknown tool). Prompt injection cannot reach data tools on an
    anonymous conversation.
  - `crispChannel({ tier })`: `"plugin"` (default) or `"website"` — sets `X-Crisp-Tier`
    on all outbound REST, supporting dashboard-generated website tokens.
  - `deriveCrispIdentity` is exported (pure) so hand-rolled channels and tests reuse the
    trust rule.

  slackChannel gains no resolver yet; the principal plumbing is channel-agnostic and a
  slack identity seam can follow the same shape.

## 0.1.1-dev.24

### Patch Changes

- [#117](https://github.com/junebuild/june/pull/117) [`370849c`](https://github.com/junebuild/june/commit/370849cfa22050a8653895d5949b085646706a35) Thanks [@linyiru](https://github.com/linyiru)! - Soft navigations (and live updates / dev HMR) now execute the swapped-in region's `<script>` elements — hard-navigation parity. Fragments are parsed with `innerHTML`, so their scripts arrived inert and per-page behaviors (tab switchers, copy buttons, diagram renderers) were silently dead after any clientRouter soft-nav; the page looked right but didn't respond.

  The fix is a neutralize/activate pair around the morph: before morphing, every executable script in the parsed fragment is stamped with a pending type (so nothing can run mid-swap, in any DOM implementation); after morphing, each pending script is rebuilt as a fresh element — the only spec-sanctioned way to make one runnable — in document order, before island re-hydration. Scripts an identical morph kept in place re-run too (their bound DOM was just replaced). The region-script contract is therefore repeat-safe **in the same realm** — stricter than surviving a reload: no bare top-level `const`/`let` (a second activation throws "already declared" — use an IIFE or `var`/function declarations), and listener binding must tolerate re-runs against morph-preserved elements (delegate, guard, or bind only to replaced nodes).

  Out of scope: island interiors (React-owned, opaque), data blocks (JSON-LD and friends), and scripts marked `data-june-once` (full-page-load only — analytics bootstrapping and the like). Known limits: `<script type="module" src>` re-executes at most once per document (the module map caches by URL; inline modules re-run fine), activation never awaits the network — external non-`async` scripts load in order relative to each other, but a later inline script does not wait for a preceding external one (the Turbo/htmx trade; an inline script depending on an external sibling should listen for its load event) — and module evaluation is queued per spec, so even an inline `type="module"` script evaluates after activation returns (island re-hydration can run before it; pre-hydration setup belongs in a classic script).

## 0.1.1-dev.23

### Patch Changes

- [#114](https://github.com/junebuild/june/pull/114) [`7d1d670`](https://github.com/junebuild/june/commit/7d1d670734f3e4f478e3936670267616f253bc8f) Thanks [@linyiru](https://github.com/linyiru)! - Adapter conformance suite ([#105](https://github.com/junebuild/june/issues/105)) in `@junejs/core/test` — the Model-adapter contract, runnable instead of discovered by shipping bugs. `runAdapterConformance(makeModel, { usesProviderState?, streaming? })` drives the REAL engine through eight curated scenarios (plain text, terminal-`done` discipline, delta forwarding in order — skippable for non-streaming providers, tool round-trip with empty assistant text, parallel tool calls, the proactive `trigger`-role turn, multi-round tool-chain replay with mixed text+call content, and `providerState` round-trip — skippable for providers with no opaque state) and reports pass/skip/fail per scenario. The author supplies one factory: `(script, capture) => Model` — the script (in June terms) plays back over a stubbed transport, and the stub reports each request the adapter built via `capture`; the suite then asserts provider-shape-agnostic CONTENT containment (a tool result's value, a trigger's seed text, a `providerState` string must appear somewhere in the serialized request), so an adapter that ignores or mangles the transcript fails instead of passing on engine-side observations alone. Also: `memorySessionStore()` exported (a pure `SessionStore` for engine-level tests), and `anthropic()` accepts an injected `client` (skips the SDK import) — June's own adapter passes the suite over a fake transport as proof. `AnthropicClient`/`AnthropicStream`/`AnthropicStreamEvent`/`AnthropicBlock` types are exported for fake-client authors.

## 0.1.1-dev.22

### Patch Changes

- [#112](https://github.com/junebuild/june/pull/112) [`6e31981`](https://github.com/junebuild/june/commit/6e319810e5888875434656f282e57818ec895229) Thanks [@linyiru](https://github.com/linyiru)! - `slackChannel(...).diagnose()` ([#90](https://github.com/junebuild/june/issues/90)) — preflight diagnostics as one structured, read-only call: verifies the bot token (`auth.test`), compares granted scopes (the `x-oauth-scopes` response header) against what the ENABLED features need (stream/status → `assistant:write`, reaction events → `reactions:read`, …), and reports per-isolate delivery counters (events received per kind — un-normalizable events count under their raw Slack type — plus interactions split three ways: claimed by a built-in branch / delivered to `onInteraction` (`appHandled`) / unrouted, and rejection counts). `hints` renders the findings as one-liners: "app_mention received: 0 since this isolate started — check Socket Mode is OFF and the Events Request URL points at this deployment" is the packaged answer to the silent-failure hunt that motivated the issue.

## 0.1.1-dev.21

### Patch Changes

- [#110](https://github.com/junebuild/june/pull/110) [`7a6c6e6`](https://github.com/junebuild/june/commit/7a6c6e6887986f027b2bde5e595e1de98b7442d5) Thanks [@linyiru](https://github.com/linyiru)! - New `@junejs/core/test` entry ([#93](https://github.com/junebuild/june/issues/93)) — the test scaffolding every June app was re-implementing by hand, shipped inside core so the fakes stay in version-lockstep with the surfaces they mirror (a subpath, not a separate package, so drift is structurally impossible and there is nothing extra to install):

  - `signSlackRequest(secret, body, { ts?, url? })` / `signCrispRequest(…)` — build a `Request` that passes the real channels' signature verification (ts override for staleness tests).
  - `makeTestContext({ reply?, streamEvents?, detached?, resumeEvents?, services?, agent? })` — a fake `ChannelContext` with call capture (`ctx.calls.run/runStream/runDetached/resumeStream/waitUntil`) and `ctx.flush()`, an exact join on fast-ACK background work (including work enqueued while settling) that replaces sleep-based flushing. Optional surfaces (`runStream`/`runDetached`/`resumeStream`) appear only when their fixture is provided, keeping channel feature-detection honest.
  - `turnEvents({ reasoning?, deltas?, text? | fail? | input? })` — build a turn's streaming fixture: `turn.started`, deltas, exactly one terminal.

## 0.1.1-dev.20

### Patch Changes

- [#108](https://github.com/junebuild/june/pull/108) [`410928a`](https://github.com/junebuild/june/commit/410928a389db7c2e07434ee03f02b94914202d0f) Thanks [@linyiru](https://github.com/linyiru)! - Channel outbound + interaction completeness ([#88](https://github.com/junebuild/june/issues/88), [#89](https://github.com/junebuild/june/issues/89), and the observability half of [#90](https://github.com/junebuild/june/issues/90)):

  - `channel.post(target, content)` ([#89](https://github.com/junebuild/june/issues/89)) — deterministic outbound post (no LLM, no stream) over the channel's own auth/transport, returning the sent message's identity (`{ channelId, threadId?, ts }`; `ts` is Slack's message ts / Crisp's fingerprint). Unlike the best-effort reply path it throws loudly on a platform error. Implemented on both `slackChannel` and `crispChannel`.
  - `slackChannel({ onInteraction })` ([#88](https://github.com/junebuild/june/issues/88)) — every signature-verified interaction payload the built-in routing does not claim (`june_feedback` / `june_input:*`) is handed to the app instead of silently dropped, so an app's own buttons ride the same endpoint (no parallel webhook, no duplicated signature verification).
  - `feedbackBlocks(turnId?, session?)` is now exported ([#88](https://github.com/junebuild/june/issues/88)) — a message the app posts itself (via `channel.post`) can carry the same native 👍/👎 the streamed reply gets, and clicks route through the same `onFeedback`.
  - `onRejected(rejection, req)` on both channels ([#90](https://github.com/junebuild/june/issues/90)) — names the silent turn-away paths (`bad_signature`, `malformed_body`, `unrouted_interaction`). Observability only; never changes the response, and a throwing hook is contained.

## 0.1.1-dev.19

### Patch Changes

- [#106](https://github.com/junebuild/june/pull/106) [`6a915e4`](https://github.com/junebuild/june/commit/6a915e4f3e2c07b8b35b086e1033836dae6696b3) Thanks [@linyiru](https://github.com/linyiru)! - `ToolCall.providerState` ([#92](https://github.com/junebuild/june/issues/92)) — opaque round-trip state for model adapters. Some providers attach state to tool calls that must be replayed verbatim (Gemini 3+ rejects replays omitting its per-call `thoughtSignature`); adapters previously smuggled it inside the call id, leaking it into ledgers keyed by callId and breaking on id normalization. The field is written by the adapter, stored on the assistant message with the call, and handed back untouched on replay — the engine never reads it and it is never part of identity (step keys and dispatch use `id` alone).

## 0.1.1-dev.18

### Patch Changes

- [#103](https://github.com/junebuild/june/pull/103) [`a10a457`](https://github.com/junebuild/june/commit/a10a457b8dddebbe76a15a9961da28d264dfb76b) Thanks [@linyiru](https://github.com/linyiru)! - Minted turn ids are now globally unique and lexically time-sortable ([#95](https://github.com/junebuild/june/issues/95)): `t_` + a monotonic ULID replaces the per-actor sequence. The old ids collided in both dimensions — across sessions (every session's first turn was `t1`, useless in any table keyed by turnId), and within one session across a DO hibernation (the in-memory seq reset re-minted `t1`, which the engine then treated as a redelivery of the old turn and silently replayed its steps). Explicitly passed `turnId`s are untouched; legacy `t<n>` ids sort before every new id, so a mixed ledger stays ordered across the migration boundary. New export: `mintTurnId()`.

## 0.1.1-dev.17

### Patch Changes

- [#101](https://github.com/junebuild/june/pull/101) [`0703648`](https://github.com/junebuild/june/commit/07036488b678e7cc6b17434d916908320a8fd7f8) Thanks [@linyiru](https://github.com/linyiru)! - `isCrispEvent` now also requires `data` to be a non-null object ([#91](https://github.com/junebuild/june/issues/91)) — the webhook envelope is parsed from untrusted JSON, and a malformed delivery (null/missing/scalar `data`) used to pass the guard and throw on the first `payload.data.x` access downstream; it now fails the narrow (and `normalizeCrispEvent` drops it) instead. Also exports `CrispWebhookEnvelope` — the all-optional envelope shape (`website_id` / `event` / `data` / `timestamp`) apps kept re-declaring; the guard's narrowed type now includes it, so envelope fields stay readable after the narrow.

## 0.1.1-dev.16

### Patch Changes

- [#99](https://github.com/junebuild/june/pull/99) [`d323e45`](https://github.com/junebuild/june/commit/d323e458f5889b9179b137425af2ae8718b24d6e) Thanks [@linyiru](https://github.com/linyiru)! - `@junejs/core` is now a peerDependency of `@junejs/server` ([#94](https://github.com/junebuild/june/issues/94)) — the app's single core resolution always wins, so a package manager can no longer nest a second, older core copy under server (the version-skew class that surfaced in production as a mid-turn `sink.emit is not a function`).

  Belt-and-braces: core exports `RUNTIME_API_VERSION`, and server asserts it at surface construction (`AgentDurableObject`, `NativeRuntime`) — a skewed tree now fails at power-on with both versions named instead of mid-turn.

  Migration: npm ≥7 / bun / pnpm auto-install required peers, so most apps need no change; if your tool doesn't, add `@junejs/core` to the app's dependencies (it almost certainly already is).

## 0.1.1-dev.15

### Patch Changes

- [#97](https://github.com/junebuild/june/pull/97) [`2e4cc43`](https://github.com/junebuild/june/commit/2e4cc43cabe64bc569c9f6039ffc6f68765c328f) Thanks [@linyiru](https://github.com/linyiru)! - Turn failures carry the full error, serialized at the throw site ([#96](https://github.com/junebuild/june/issues/96)):

  - `turn.failed` (and `TurnResult`'s failed arm) now carry `TurnError` — `{ message, stack?, causeChain? }` — plus `phase` ("model" | "tool") and `step` (the in-flight step id, e.g. `model:3` / `tool:call_7`) naming what was running when the turn died. Non-Error throwables keep their JSON shape instead of collapsing to "[object Object]".
  - `onTurnError` receives the extended payload unchanged from the failure site — for a detached turn this hook is the only failure-surfacing path, so nothing is flattened before it fires. Backwards-compatible: all new fields are additions.
  - The DO's default failure log (wrangler tail) prints the step and the real stack trace (plus a `caused by:` chain) instead of the message alone.
  - The SSE-collapsing paths (`sseTurnFinalText`, the channel non-streamed reply) rethrow with the full `TurnError` as `cause`.
  - New export: `serializeTurnError(err)` (cycle-capped `cause` walk).

## 0.1.1-dev.14

### Patch Changes

- [#86](https://github.com/junebuild/june/pull/86) [`09d9901`](https://github.com/junebuild/june/commit/09d99010df4865fed38cfa64c79efeccb200c0b0) Thanks [@linyiru](https://github.com/linyiru)! - Fire-and-forget turn mode ([#77](https://github.com/junebuild/june/issues/77)): `POST /turn?detach=1` makes the Durable
  Object respond 202 as soon as the turn is durably accepted and run it under
  its OWN lifetime — a DO stays alive while it has pending work — instead of
  bounding turn duration by however long the caller can hold a connection
  (the edge worker's post-ACK waitUntil ceiling killed 24–38s shadow turns in
  production). `ChannelContext` gains an optional `runDetached(message, opts)
→ { turnId }`, implemented by both `durableChannelSurface` (edge) and
  `mountAgent` (native), and `AgentDurableObject` gains `start()` for custom
  shells. Detached turns have no live consumer: failures surface via the
  default turn-failure log / `onTurnError`. The awaited `/turn` SSE contract
  is unchanged.

## 0.1.1-dev.13

### Patch Changes

- [#80](https://github.com/junebuild/june/pull/80) [`7c2c820`](https://github.com/junebuild/june/commit/7c2c820689370a71c9f114e6aac520e4e3030bcf) Thanks [@linyiru](https://github.com/linyiru)! - `useStore` hydrates against the store's INITIAL value (the true server snapshot), not the current one — fixing a hydration mismatch (React [#418](https://github.com/junebuild/june/issues/418)) when an island mutates the store before a later island hydrates.

  Islands hydrate at different times (each loads its own chunk), so a user could click an already-live AddToCart before CartBadge hydrated; the badge would then hydrate against the moved store value while its SSR HTML still held the initial one. `createStore` now exposes `getInitial()` and `useStore` passes it as `getServerSnapshot`, so hydration always matches the SSR HTML and React re-renders to the current value right after. This also removes the same recoverable error on soft-navigation re-hydrates, and was the root cause of the flaky `store-e2e` test.

## 0.1.1-dev.12

### Patch Changes

- [#78](https://github.com/junebuild/june/pull/78) [`7aee078`](https://github.com/junebuild/june/commit/7aee0786f2a28f78e20afe1f56b7d3991514a3b3) Thanks [@linyiru](https://github.com/linyiru)! - Slack DM streams omit recipient ids (live-verified): chat.startStream's recipient rule cuts both ways — a channel stream requires `recipient_user_id`/`recipient_team_id` (`missing_recipient_team_id`), while a DM stream rejects them (`invalid_arguments`). The renderer now branches on the im channel's D-prefix, so streaming works in both surfaces. Also documents the observed rendering surfaces: task cards render in regular channels; feedback buttons attach everywhere but clients may only render them in the agent DM; the Stop affordance is agent-surface-only (our `stopped_by_user` handling is defensive regardless).

## 0.1.1-dev.11

### Patch Changes

- [#73](https://github.com/junebuild/june/pull/73) [`932e46f`](https://github.com/junebuild/june/commit/932e46f9d54e67f88b386a33bebf4ed82e56ff08) Thanks [@linyiru](https://github.com/linyiru)! - Slack agent-era surfaces: native feedback buttons + tool-call task timeline.

  - `slackChannel({ feedback: true })` — the streamed reply finalizes with Slack's native 👍/👎 (`chat.stopStream` carries a `context_actions` block with `feedback_buttons`); clicks arrive normalized in `onFeedback` as `SlackFeedback` ({rating, turnId, session, user, channelId, threadId, messageTs}) — pure telemetry, background + best-effort.
  - `slackChannel({ tasks: (call) => title })` — tool calls render as Slack's native task timeline inside the streamed message (`task_update` chunks: in_progress on action.requested, complete on action.completed; `taskDisplayMode` picks timeline/plan/dense). Opt-in because it deliberately departs from lazy-start: a tool-only turn now posts the timeline. Chunk failures are decorative loss (reported, never truncating text); the postMessage fallback stays text-only.
  - Two live-verified contract fixes: channel streams carry `recipient_user_id`/`recipient_team_id` even in-thread (`missing_recipient_team_id` otherwise — inbound events now thread the envelope's `team_id` through `InboundEvent.teamId` and stream to the asker), and a task-enabled stream runs entirely in chunks mode (`streaming_mode_mismatch` forbids mixing raw `markdown_text` into a chunks-opened stream).
  - Live contract suite grows preflight diagnostics and a chunks + feedback-blocks case.

## 0.1.1-dev.10

### Patch Changes

- [#71](https://github.com/junebuild/june/pull/71) [`771772f`](https://github.com/junebuild/june/commit/771772f4f790a4fc48d4782ac5a7bff9e99f9943) Thanks [@linyiru](https://github.com/linyiru)! - Harden Slack native streaming against the chat.startStream contract + the agent-era status line.

  - `chat.appendStream` errors are no longer ignored: `stopped_by_user` (the human hit Stop) ends rendering; `ratelimited` retries once honoring Retry-After; anything else surfaces via `onError` and the unsent tail posts via `chat.postMessage` — no silent truncation.
  - Token deltas now coalesce (~2 flushes/s, sliced at Slack's 12k markdown cap) so a long turn can't spend appendStream's Tier-4 budget; the first token still seeds the stream immediately.
  - `DeliveryTarget` grows `recipientUserId`/`recipientTeamId` — chat.startStream requires them to open a TOP-LEVEL channel stream (no `thread_ts`), which proactive delivery can now do natively.
  - `slackChannel({ status: "is thinking…" })` shows the assistant thread status while a turn runs (`assistant.threads.setStatus`, best-effort); Slack clears it when the reply posts, and a tool-only turn clears it explicitly.
  - Opt-in live contract suite: `SLACK_LIVE_BOT_TOKEN` + `SLACK_LIVE_CHANNEL` run `test/slack-live.test.ts` against the real api.slack.com.

## 0.1.1-dev.9

### Patch Changes

- [#69](https://github.com/junebuild/june/pull/69) [`19aa6e3`](https://github.com/junebuild/june/commit/19aa6e38a2a0e2cc42e2173ecdb4db94feb9490b) Thanks [@linyiru](https://github.com/linyiru)! - `crispChannel` normalizes a curated set of Crisp webhook events beyond visitor text, with typed payloads — the crisp dual of the Slack channel's `events`/`respondTo`/`on` surface:

  - **New normalized kinds** (subset of the dashboard-subscribable catalog): `message:updated` → `message_changed`, `session:set_state` → `state_changed` (resolved/unresolved/pending — the resolve-hand-off hook both website and plugin hooks deliver), `session:sync:rating` → `rating` (CSAT stars + comment, riding on the new `InboundEvent.rating`/`InboundEvent.state` fields). Kinds without natural text synthesize a note as the turn's `userText`, like Slack reaction turns.
  - **`events` / `respondTo` / multi-kind `on`** on `crispChannel`, with the same intent-derivation as `slackChannel` (`respondTo`/`on` keys derive the normalize list; explicit `events` overrides; no intent → visitor messages only, the prior behavior). `respondTo: ["message", "rating"]` lets a bad CSAT score drive a follow-up turn in the SAME conversation session; `on: { rating }` observes it deterministically (no LLM).
  - **`normalizeCrispEvent(payload, events)`** exported — the crisp dual of `normalizeSlackEvent`, so a hand-rolled channel reuses the normalization (loop guards included: operator-authored messages never normalize).
  - **Typed raw payloads**: `CrispEventPayloads` types the `data` shapes of the dashboard-subscribable events an app actually consumes (`message:send/received/updated/removed`, `session:set_state`, `session:sync:rating`, `session:removed`); `isCrispEvent(raw, name)` narrows an `onEvent` raw to them — autocomplete instead of hand-rolled casts. The long tail (campaign/bucket/email/…) deliberately stays `unknown`.
  - Docs note the sharp edge: which events arrive at all is decided by the Crisp dashboard's hook checkboxes — the channel options only filter. Website hooks expose a subset of the full catalog (no `session:request:initiated`, no `session:set_opened/closed`), so resolve flows should key off `session:set_state`.

## 0.1.1-dev.8

### Patch Changes

- Suspend/resume (HITL) + proactive turns — RFC P3, P3b, P4 (see docs/rfc-turn-as-live-process.md). The turn-as-live-process RFC is now fully shipped.

  - **P3 — suspend / resume (HITL)**: a tool pauses a turn for human input with `ctx.requestInput({ id, prompt, answererId? })`; the turn parks durably as a consumable `suspended` checkpoint (the DO can hibernate) and emits `input.requested`. `AgentSession.resume(turnId, inputId, input, { by })` validates the target + inputId and enforces the answerer (default-deny when `answererId` is set), then replays the same durable step-checkpoint machine — exactly-once, now "a step whose result comes from a human". The DO gains a streamed `POST /resume`; `/turn` and `/resume` map suspension conflicts to 4xx (403 unauthorized answerer, 409 wrong/parked turn) instead of crashing.
  - **P3b — Slack HITL**: `input.requested` renders Approve/Deny Block Kit buttons (`june_input:*`); a signed `block_actions` interaction routes to `resume` with the clicker's verified id. A rejected click (wrong/stale answerer) leaves the buttons intact and tells only the clicker (ephemeral); HITL works in both stream and post-once render modes; dead ends (unusable payload, no resumeStream) surface via `onError`.
  - **P4 — proactive / agent-initiated**: a distinct `trigger`-role `Msg` opens a proactive turn attributed to `by` (a schedule, another channel, the agent), mapped to a user message at the model adapter (no new provider role). `channel.deliver(target, events)` renders a turn's stream to a `DeliveryTarget` with no inbound event; `receive(channel, ctx, { seed, target, trigger, session })` starts the proactive turn and wires its stream to `deliver`. The trigger threads through the edge (`serializeTurn` → DO `/turn` → `session.start`).

## 0.1.1-dev.7

### Patch Changes

- [#65](https://github.com/junebuild/june/pull/65) [`b20cc77`](https://github.com/junebuild/june/commit/b20cc7726736cfc48506e7a5d06ab7eddba9f466) Thanks [@linyiru](https://github.com/linyiru)! - `crispChannel` supports Crisp **website hooks** (dashboard-configured, unsigned) alongside plugin hooks:

  - New `auth` option, a discriminated union naming which webhook contract you're on: `{ type: "signature", secret }` (plugin hooks — HMAC + replay guard, unchanged) or `{ type: "urlKey", key, param? }` (website hooks — Crisp's documented shared-key-in-URL pattern, compared in constant time; default param `key`).
  - `signingSecret` stays as the plugin-hook shorthand (`≡ auth: { type: "signature", secret }`). Exactly one of `auth`/`signingSecret` is enforced at the type level (both/neither is a compile error), with construction-time throws as the runtime backstop — a channel that silently 401s every delivery is much harder to diagnose.
  - In `urlKey` mode an invalid key is rejected before the request body is read; `signature` mode reads first because the MAC covers the raw body.
  - `verifyCrispUrlKey(expectedKey, url, param?)` is exported next to `verifyCrispSignature` (composability floor). An empty configured key always fails — same closed-by-default posture as an empty signing secret — and unparseable URLs fail closed (never throw); path-relative URLs are accepted.

## 0.1.1-dev.6

### Patch Changes

- Streaming-first Model + native Slack token streaming (RFC P2, see docs/rfc-turn-as-live-process.md).

  - `Model` is now `(msgs, tools, opts?) => AsyncIterable<ModelDelta>` where `ModelDelta = reasoning | text | done`; a one-shot reply is the degenerate case. `replyStream(reply)` builds it for non-streaming models.
  - The anthropic adapter unfolds the SDK message stream into `text`/`thinking` deltas, then `finalMessage()` as the authoritative `done.reply`. `modelStep` emits `reasoning.delta`/`message.delta` as live TurnEvents and checkpoints `done.reply` (treating `done` as terminal).
  - `slackChannel({ stream: true })` streams tokens into ONE message via Slack's native `chat.startStream` → `appendStream` → `stopStream` (seeded with the first token), lazily — a tool-only/empty turn posts nothing; failures are always surfaced; falls back to `chat.postMessage` when `startStream` is unavailable.

## 0.1.1-dev.5

### Patch Changes

- The turn as a live process — P1 (see docs/rfc-turn-as-live-process.md). A turn is no longer only `Promise<string>`; it emits a durable, observable stream of typed events.

  - **TurnEvent bus**: `runTurn` emits structured events (`turn.started`, `action.requested`/`completed`, `message.completed`, `turn.completed`/`failed`) at its step boundaries; `Broadcaster.publish(turnId)` is now `EventSink.emit(TurnEvent)`.
  - **`start` / `result` / `observe`**: `AgentSession.start(input) => { turnId }` (non-blocking) + `result(turnId) => Promise<TurnResult>` (completed | failed); `observe(cb, { turnId?, replay? })` folds the structural prefix from the durable log for a late/reconnecting subscriber, then goes live. `turn() => Promise<string>` stays as the non-interactive convenience.
  - **SSE transport**: the Durable Object `/turn` streams TurnEvents as `text/event-stream` (with `no-store` + a `:hb` heartbeat); `durableAgentSurface` pipes it through on `Accept: text/event-stream` (live chat) or collapses to `{ text }`.
  - **Channel render**: `ChannelContext.runStream` exposes the live TurnEvent stream; `slackChannel({ stream: true })` posts "Thinking…" then edits that one message in place (tool status → final answer). Exported primitives: `sseTurnEvents`, `sseTurnFinalText`.

  Token-level streaming into the same message (`reasoning.delta`/`message.delta`), suspend/resume (HITL), and proactive turns are the following phases (P2–P4).

## 0.1.1-dev.4

### Patch Changes

- Channel hooks round 2 — less transport glue in a thin wrapper:

  - **`on` (per-kind observers)**: `slackChannel({ on: { reaction_added: (event, ctx) => … } })` — a typed handler that fires only for its kind, only when a normalized event exists (post bot/loop guards), so `event` is non-optional and there's no `event.kind` demux or `event?` guard. Coexists with `onEvent` (the raw firehose). `crispChannel` gets `on.message`.
  - **`ctx.services` (hook-level DI)**: channel hooks run at the edge, outside the Durable Object, so they can't read the DO's `currentServices()`. `durableChannelSurface({ services: (env) => makeServices(env) })` (and `mountAgent({ services })`) resolve the SAME factory and expose it as `ctx.services` — one DI story for edge and turn; a hook writes via `ctx.services.feedback.record(…)` instead of re-plumbing bindings.
  - **Derived `events`**: when omitted, the Slack subscribe list is derived from `respondTo` + `on` keys (union) so kinds aren't written twice and can't drift; pass `events` explicitly to override. The friendly default (message + app_mention) still applies when no intent is expressed.

## 0.1.1-dev.3

### Patch Changes

- Channel turn-control + source-aware prompts, so a shared agent needs far less custom channel code:

  - **`respondTo`** (slackChannel): per-KIND control over which subscribed events drive a turn+reply; the rest reach only `onEvent`. e.g. `events:["app_mention","reaction_added"], respondTo:["app_mention"]` runs a turn for a mention but treats a reaction as a deterministic observe (no LLM).
  - **`channelInstructions`** (defineAgent / DoAgentDef): per-source system overlays. When a turn's `InboundEvent.source` matches a key, that text is appended to the system prompt — a shared agent branches on the real, unforgeable source instead of a userText marker. `withSystem` now appends a per-turn overlay to the base instead of dropping it.
  - **AgentDurableObject `channels` + `env`**: builds a mounted channel's capability tools inside the DO (a tool's run closure can't cross the worker→DO RPC) — the edge equivalent of `defineAgent` merging `channel.tools()` on native.
  - **Exported primitives**: `verifySlackSignature`, `verifyCrispSignature`, `normalizeSlackEvent`, `tryParseJson`, `timestampFresh` — a hand-rolled channel reuses the crypto/normalization instead of re-implementing it.

## 0.1.1-dev.2

### Patch Changes

- Channel extension seams: `onEvent` (observe/mirror), `mode`, and `accept` on slackChannel + crispChannel.

  An app can now sit on the built-in channel instead of forking its webhook — inheriting all the signature/replay/malformed/blank hardening:

  - `onEvent({ raw, event })` — a background mirror hook called for EVERY signature-verified event, before the turn's loop guard (so operator/bot/non-text events are visible too). For ingesting a conversation into an app store (e.g. a RAG source of truth).
  - `mode: "observe"` — shadow mode: never run a turn or post a reply; only `onEvent` fires. `mode: "respond"` (default) keeps replying and still fires `onEvent`.
  - `accept(raw)` — gate a verified event before any work (returns false → ACK 200, ignore); a website/channel allowlist lives here.

## 0.1.1-dev.1

### Patch Changes

- Channel webhook hardening (slack + crisp):

  - Replay guard: crispChannel now rejects a stale timestamp (±5 min), matching slackChannel. The shared `timestampFresh` helper is unit-agnostic (Slack sends seconds, Crisp milliseconds).
  - Malformed body: a signature-valid but unparseable webhook body now ACKs 200 and is dropped instead of throwing — a 5xx would make the platform redeliver the same broken event forever (retry storm).
  - Inbound guard: a whitespace-only visitor message no longer triggers an agent turn.

## 0.1.1-dev.0

### Patch Changes

- Channel capabilities: agents can now read and act on chat platforms, not just echo text.

  - `InboundEvent` normalized envelope threaded into turn + tool context (`ToolContext.event`), carried end-to-end over the durable `/turn` RPC and the native path.
  - Channels can contribute outbound capability tools (`Channel.tools`), merged into `agent.tools` by `defineAgent` (which now throws on a duplicate tool name).
  - Slack: `slack_read_thread`, `slack_list_reactions`, `slack_resolve_user`, `slack_add_reaction`; `message` / `app_mention` / `reaction_added` / `reaction_removed` event turns (reactions opt-in via `events`, `botUserId` loop guard).
  - Crisp: normalized envelope + `crisp_read_conversation`; empty replies no longer posted.
  - Cross-channel safety: tools default their target from the current event only when `event.source` matches. Durable `/turn` serialization drops an unserializable `event.raw` instead of failing the turn.

## 0.1.0

### Minor Changes

- [`5bda3b8`](https://github.com/junebuild/june/commit/5bda3b86984c220549e12c9fadc719dece95490f) Thanks [@linyiru](https://github.com/linyiru)! - Auto-mount the durable agent from `june.config` (build order step 4).

  - `@junejs/core/config`: an `agent.runtime` block (`enabled` / `dir` / `backend` /
    `chat.path` / `channels`), resolved by `resolveAgent`. `channelFetch` now
    returns `Response | null` so it composes as a fall-through surface.
  - `@junejs/server`: the shared render pipeline gains an `agentSurface` slot (runs
    after the static agent surface `/mcp` + discovery, before middleware/routes).
    `mountAgent` gains `surface` — a framework chat endpoint at `chat.path` (POST
    `{message, session?}` → a durable turn) plus the discovered channels. The dev
    server auto-discovers an `agent/` directory and mounts it with an Anthropic
    model: drop an `agent/` folder and `POST /message`, `/channels/*`, and `/mcp`
    (its tools) are all live — no glue.

  Edge (worker.ts + Durable Object routing) is a follow-up; dev auto-mount ships now.

- [`a20cc98`](https://github.com/junebuild/june/commit/a20cc98abdad5d4ccee8ff7d6fd01ee01895bee3) Thanks [@linyiru](https://github.com/linyiru)! - Add agent channels — inbound edges (http / slack / crisp).

  - `@junejs/core/agent-config` — the `Channel` / `ChannelContext` contract,
    `defineChannel`, and `channelFetch` (a pure Web-standard router that dispatches
    webhook channels by path and http channels by fall-through). `AgentDefinition`
    now carries `channels`.
  - `@junejs/core/channels` — built-in channel factories: `httpChannel` (POST
    /message + optional /mcp), `slackChannel`, `crispChannel`. Web-standard
    (`crypto.subtle` HMAC verification, `fetch` reply-out — zero `node:*`, edge-
    ready). Secrets are injected as options, so the channel stays portable across
    native and edge; loop guards (bot/operator self-messages) prevent reply loops.
  - `@junejs/server` — `discoverAgent` now scans `channels/*.ts`; new `mountAgent`
    builds a `ChannelContext` whose `run` bridges to a durable turn and returns a
    fetch handler (webhooks + http) plus `startAll` for one-shot channels (cli).

- [`f1bdcc6`](https://github.com/junebuild/june/commit/f1bdcc66e4db1e91f5a2e58b15bcd8bd5d8bf45d) Thanks [@linyiru](https://github.com/linyiru)! - Add agent connections — outbound tool sources (the mirror of channels).

  - `@junejs/core/connections` — `defineMcpConnection` / `defineOpenapiConnection`
    and `connectAll`: wire an agent into an external MCP server or an OpenAPI
    service and turn each remote operation into a `<connection>__<tool>`
    `defineAction`. Because they register in the unified action registry, June both
    consumes external MCP/OpenAPI (client) AND re-serves them from its own `/mcp`
    (gateway). Web-standard (fetch + JSON-RPC + a minimal OpenAPI subset, zero
    `node:*`); credentials resolve per call, server-side, and never reach the
    model; a down connection is reported, not thrown.
  - `@junejs/server` — `discoverAgent` now scans `connections/*.ts`, calls
    `connectAll`, merges the remote tools into the agent's tool set, and records the
    connection report on `AgentDefinition.connections`.

- [`84d4ade`](https://github.com/junebuild/june/commit/84d4adec4760fe40cfea0844dda6c53ad9978da2) Thanks [@linyiru](https://github.com/linyiru)! - Make an agent's instructions first-class on the def (no longer silently droppable).

  Previously the system prompt was baked into the `model` at construction
  (`anthropic({ system: buildSystemPrompt(agent) })`), and the runtime def was
  `{ model, tools }` — so instructions were lost at that hand-off unless the caller
  remembered to bake them in.

  Now:

  - `Model` gains an optional `opts.system` (`(msgs, tools, opts?) => reply`) —
    additive, so existing `(msgs, tools)` models and the engine's `model(msgs,
specs)` call are unaffected.
  - `withSystem(model, system)` (`@junejs/core/agent-runtime`) wraps a model to
    carry the system prompt per turn.
  - `AgentDef` / `DoAgentDef` gain `instructions?`; `NativeRuntime` / `MemoryRuntime`
    / `AgentDurableObject` inject it via `withSystem` when building each session —
    single-sourced on the def, impossible to drop. `anthropic()` reads the per-call
    `opts.system` (falling back to its construction-time `system`).

  Bonus: one `anthropic()` model instance can now serve many agents/subagents, each
  supplying its own instructions per turn.

- [`c87f4eb`](https://github.com/junebuild/june/commit/c87f4eb59e6001fec85a76851305f253f6f836e7) Thanks [@linyiru](https://github.com/linyiru)! - Add `@junejs/core/agent-models` — Model-seam provider adapters.

  `anthropic({ model, apiKey?, system?, maxTokens?, thinking? })` turns the
  official `@anthropic-ai/sdk` into the agent runtime's provider-agnostic `Model`
  (streams via `.finalMessage()`; maps the durable transcript ↔ Anthropic Messages,
  folding parallel tool results). The SDK is an **optional peer**, lazy-imported via
  a non-literal specifier, so `@junejs/core` stays installable and typecheckable
  without it and the adapter runs on native _and_ edge (pass `apiKey` on the edge).
  Thinking is off by default until the transcript persists thinking blocks.

- [`d5e5563`](https://github.com/junebuild/june/commit/d5e55631f488fb73cc804588e539706e8451017e) Thanks [@linyiru](https://github.com/linyiru)! - Add `defineAgent` + directory discovery (agent-runtime build order step 2).

  - `@junejs/core/agent-config` — `defineAgent()` assembles an agent from config +
    tools + skills. `actionToTool()` bridges a `defineAction` into a runtime `Tool`
    (sync ⇒ exactly-once local, async ⇒ at-least-once remote), so an agent's tools
    ARE your server actions — no new tool concept. `readSkillTool` +
    `buildSystemPrompt` give progressive skill disclosure.
  - `@junejs/server/agent-discover` — `discoverAgent(dir)` scans the `agent/`
    directory convention (`agent.ts` + `instructions.md` + `tools/*.ts` +
    `skills/*.md`) into an `AgentDefinition`, ready to mount with
    `createNativeRuntime({ [name]: { model, tools } })`.

- [`56e0dfd`](https://github.com/junebuild/june/commit/56e0dfd96c16e4b9e8e58b9069e62460f3b05090) Thanks [@linyiru](https://github.com/linyiru)! - Add the durable agent-runtime foundation.

  - `@junejs/core/agent-runtime` — a pure (zero `node:*`) durable turn engine and
    its seams: `SessionStore` / `Broadcaster` / `Model`, the `AgentSession` actor
    (turn serialization), and `Runtime`. Durability is log-replay + step-checkpoint
    with session-scoped checkpoint keys; exactly-once for local tool side effects,
    at-least-once for remote/subagent tools. Sibling to `@junejs/core/agent` (the
    `defineAction` registry it consumes), not a replacement.
  - `@junejs/server/agent-native` — the native seam: `NativeRuntime` /
    `createNativeRuntime` over a synchronous SQLite handle (a new
    `openLocalSqliteSync` export from the sqlite driver — the durability
    transaction must be synchronous, so it uses the raw handle rather than the
    async `JuneDb`).

### Patch Changes

- [#40](https://github.com/junebuild/june/pull/40) [`e8eddb5`](https://github.com/junebuild/june/commit/e8eddb53d5111c7d310c2af1f3efd58861780ee4) Thanks [@linyiru](https://github.com/linyiru)! - Edge channel routing: mount an agent's inbound channels (Slack/Crisp webhooks, http)
  on the Worker entry and route each turn into the per-session Durable Object — no
  hand-rolled webhook and no module-global signing-secret setter.

  A Durable Object never sees the Worker's `env` at module scope, and on workerd a
  signing secret exists ONLY in `env` inside an invocation — so a channel that needs a
  secret can't be fully built where it's declared. Until now June's generated worker
  mounted only the chat endpoint, so an edge app hand-rolled the webhook (verify →
  `durableFetch`) and reached for a per-isolate module-global to smuggle the secret in.

  Now:

  - `@junejs/core/agent-config` — a channel module may default-export a `Channel` OR a
    `ChannelFactory = (env) => Channel`. `resolveChannel(c, env)` resolves either;
    `channelDispatch(channels, ctx)` is the dispatch core (`channelFetch` delegates to
    it) so an edge surface can drive it with channels resolved from env. `ChannelContext`
    gains `waitUntil?` — the host passes workerd's `ctx.waitUntil` so a webhook's fast-ACK
    background work (run the turn, post the reply) survives the response instead of being
    killed when the isolate is reclaimed. `crispChannel`/`slackChannel` use it when present
    (native has none and keeps the floating-promise behavior — additive, backward compatible).
  - `@junejs/server/agent-durable` — new `durableChannelSurface(getNamespace, { agentName,
channels, env, waitUntil? })`: resolves factory channels from the worker env (secrets
    bind here), verifies the signature, derives the session, and routes the turn into the
    session DO via `durableFetch`, posting the reply back out on `waitUntil`. The sibling of
    `durableAgentSurface`; a worker composes both.
  - `@junejs/server` discovery resolves a `(env) => Channel` factory with `process.env`, so
    the Shape-B factory form works on native too; a plain `Channel` default export is
    unchanged.

  The `examples/agent-edge` worker now shows a Shape-B crisp channel wired via
  `durableChannelSurface`. Build codegen that generates the whole edge agent entry
  (DO shell + surfaces) remains a separate, later milestone.

- [`7680f6e`](https://github.com/junebuild/june/commit/7680f6eaed272245393a7c214b174c5743d90db8) Thanks [@linyiru](https://github.com/linyiru)! - Fix: keep shipped source erasable (no TS parameter properties).

  June publishes raw `.ts`, so a consumer's `tsc` type-strips our source under
  their flags — and constructor parameter properties (`constructor(private x: T)`)
  are **not** erasable, breaking `erasableSyntaxOnly` and Node's native
  `--experimental-strip-types`. Rewrote every parameter property to an explicit
  field + assignment (`AgentSession`, the native/DO session stores + runtimes,
  `RedisStore`, juno's `Table`).

  Mechanism so it can't recur: **`erasableSyntaxOnly: true` in `tsconfig.base.json`**
  — the root `typecheck` (which `bun run ci` runs, gating publish) now fails on any
  non-erasable syntax (parameter properties, enums, namespaces, `import =`) across
  every package's src and tests.

- [`21791e3`](https://github.com/junebuild/june/commit/21791e3e27f58c59d9544158817a42ec5cd719cc) Thanks [@linyiru](https://github.com/linyiru)! - Ship compiled JS + `.d.ts` so plain Node can consume `@junejs/core`.

  Node refuses to type-strip `node_modules` `.ts`
  (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), so importing `@junejs/core`'s raw
  `.ts` from plain Node failed. `@junejs/core` now builds to `dist/` (ESM JS +
  `.d.ts`) via tsdown and uses **dual-condition exports**: `source`/`bun` still
  serve `src/*.ts` (the zero-build inner loop, Bun, opt-in bundlers), while
  `default`/`types` serve built JS + declarations for Node and external `tsc`.
  `june build` resolves `@junejs/*` via a new `source` condition so it keeps
  bundling source (no dist dependency). Second dogfood packaging fix after erasable;
  `@junejs/core` is the pilot — the remaining packages follow.

- [#42](https://github.com/junebuild/june/pull/42) [`9a5f0fc`](https://github.com/junebuild/june/commit/9a5f0fcb5dd051526c27fb271ee755f16fbfee94) Thanks [@linyiru](https://github.com/linyiru)! - Worker-side app services: `currentServices()` now resolves in loaders, views, and
  actions — the symmetry twin of the services a Durable Object already seeds for its tools.

  `scope.services` (added for the DO) was only seeded at the DO turn entry, so
  `currentServices()` returned `undefined` everywhere the Worker pipeline runs — a route
  `load()`, a view, or a `defineAction` invoked by the UI/`/mcp`. That made the SAME tool
  behave differently depending on who called it (the agent in the DO vs the UI through the
  pipeline).

  Now the app declares services once in `june.config.ts` and the host seeds them at every
  isolate entry, from that isolate's env:

  - `@junejs/core/config` — `ServicesConfig { make(env): unknown; module }` + `defineServices`
    helper + `JuneConfig.services`. `make(env)` builds the bag from the isolate's env (typed
    `any` so the app writes `(env: MyEnv) => …` without a cast); `module` names the file whose
    `services` export IS `make`, so `june build` can import it into the worker (env only exists
    inside an invocation). Same pattern as `dataLayer`.
  - `@junejs/server` — the pipeline seeds `runInScope({ resources, services })`; dev (`createApp`)
    builds the bag from `process.env`; the generated worker binds it from the worker env,
    memoized per isolate; the build imports the app's factory module into the entry (an
    app-relative path is rebased to the entry dir like a route import; a bare specifier is used
    as-is). Re-exports `defineServices`.

  Additive: no `services` declared → `currentServices()` stays `undefined`, byte-identical
  output. The app can single-source the DO too — `services: config.services.make(this.env)` in
  the DO shell.

## 0.1.0-dev.6

### Patch Changes

- [#42](https://github.com/junebuild/june/pull/42) [`9a5f0fc`](https://github.com/junebuild/june/commit/9a5f0fcb5dd051526c27fb271ee755f16fbfee94) Thanks [@linyiru](https://github.com/linyiru)! - Worker-side app services: `currentServices()` now resolves in loaders, views, and
  actions — the symmetry twin of the services a Durable Object already seeds for its tools.

  `scope.services` (added for the DO) was only seeded at the DO turn entry, so
  `currentServices()` returned `undefined` everywhere the Worker pipeline runs — a route
  `load()`, a view, or a `defineAction` invoked by the UI/`/mcp`. That made the SAME tool
  behave differently depending on who called it (the agent in the DO vs the UI through the
  pipeline).

  Now the app declares services once in `june.config.ts` and the host seeds them at every
  isolate entry, from that isolate's env:

  - `@junejs/core/config` — `ServicesConfig { make(env): unknown; module }` + `defineServices`
    helper + `JuneConfig.services`. `make(env)` builds the bag from the isolate's env (typed
    `any` so the app writes `(env: MyEnv) => …` without a cast); `module` names the file whose
    `services` export IS `make`, so `june build` can import it into the worker (env only exists
    inside an invocation). Same pattern as `dataLayer`.
  - `@junejs/server` — the pipeline seeds `runInScope({ resources, services })`; dev (`createApp`)
    builds the bag from `process.env`; the generated worker binds it from the worker env,
    memoized per isolate; the build imports the app's factory module into the entry (an
    app-relative path is rebased to the entry dir like a route import; a bare specifier is used
    as-is). Re-exports `defineServices`.

  Additive: no `services` declared → `currentServices()` stays `undefined`, byte-identical
  output. The app can single-source the DO too — `services: config.services.make(this.env)` in
  the DO shell.

## 0.1.0-dev.5

### Patch Changes

- [#40](https://github.com/junebuild/june/pull/40) [`e8eddb5`](https://github.com/junebuild/june/commit/e8eddb53d5111c7d310c2af1f3efd58861780ee4) Thanks [@linyiru](https://github.com/linyiru)! - Edge channel routing: mount an agent's inbound channels (Slack/Crisp webhooks, http)
  on the Worker entry and route each turn into the per-session Durable Object — no
  hand-rolled webhook and no module-global signing-secret setter.

  A Durable Object never sees the Worker's `env` at module scope, and on workerd a
  signing secret exists ONLY in `env` inside an invocation — so a channel that needs a
  secret can't be fully built where it's declared. Until now June's generated worker
  mounted only the chat endpoint, so an edge app hand-rolled the webhook (verify →
  `durableFetch`) and reached for a per-isolate module-global to smuggle the secret in.

  Now:

  - `@junejs/core/agent-config` — a channel module may default-export a `Channel` OR a
    `ChannelFactory = (env) => Channel`. `resolveChannel(c, env)` resolves either;
    `channelDispatch(channels, ctx)` is the dispatch core (`channelFetch` delegates to
    it) so an edge surface can drive it with channels resolved from env. `ChannelContext`
    gains `waitUntil?` — the host passes workerd's `ctx.waitUntil` so a webhook's fast-ACK
    background work (run the turn, post the reply) survives the response instead of being
    killed when the isolate is reclaimed. `crispChannel`/`slackChannel` use it when present
    (native has none and keeps the floating-promise behavior — additive, backward compatible).
  - `@junejs/server/agent-durable` — new `durableChannelSurface(getNamespace, { agentName,
channels, env, waitUntil? })`: resolves factory channels from the worker env (secrets
    bind here), verifies the signature, derives the session, and routes the turn into the
    session DO via `durableFetch`, posting the reply back out on `waitUntil`. The sibling of
    `durableAgentSurface`; a worker composes both.
  - `@junejs/server` discovery resolves a `(env) => Channel` factory with `process.env`, so
    the Shape-B factory form works on native too; a plain `Channel` default export is
    unchanged.

  The `examples/agent-edge` worker now shows a Shape-B crisp channel wired via
  `durableChannelSurface`. Build codegen that generates the whole edge agent entry
  (DO shell + surfaces) remains a separate, later milestone.

## 0.1.0-dev.4

### Patch Changes

- [`21791e3`](https://github.com/junebuild/june/commit/21791e3e27f58c59d9544158817a42ec5cd719cc) Thanks [@linyiru](https://github.com/linyiru)! - Ship compiled JS + `.d.ts` so plain Node can consume `@junejs/core`.

  Node refuses to type-strip `node_modules` `.ts`
  (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), so importing `@junejs/core`'s raw
  `.ts` from plain Node failed. `@junejs/core` now builds to `dist/` (ESM JS +
  `.d.ts`) via tsdown and uses **dual-condition exports**: `source`/`bun` still
  serve `src/*.ts` (the zero-build inner loop, Bun, opt-in bundlers), while
  `default`/`types` serve built JS + declarations for Node and external `tsc`.
  `june build` resolves `@junejs/*` via a new `source` condition so it keeps
  bundling source (no dist dependency). Second dogfood packaging fix after erasable;
  `@junejs/core` is the pilot — the remaining packages follow.

## 0.1.0-dev.3

### Minor Changes

- [`84d4ade`](https://github.com/junebuild/june/commit/84d4adec4760fe40cfea0844dda6c53ad9978da2) Thanks [@linyiru](https://github.com/linyiru)! - Make an agent's instructions first-class on the def (no longer silently droppable).

  Previously the system prompt was baked into the `model` at construction
  (`anthropic({ system: buildSystemPrompt(agent) })`), and the runtime def was
  `{ model, tools }` — so instructions were lost at that hand-off unless the caller
  remembered to bake them in.

  Now:

  - `Model` gains an optional `opts.system` (`(msgs, tools, opts?) => reply`) —
    additive, so existing `(msgs, tools)` models and the engine's `model(msgs,
specs)` call are unaffected.
  - `withSystem(model, system)` (`@junejs/core/agent-runtime`) wraps a model to
    carry the system prompt per turn.
  - `AgentDef` / `DoAgentDef` gain `instructions?`; `NativeRuntime` / `MemoryRuntime`
    / `AgentDurableObject` inject it via `withSystem` when building each session —
    single-sourced on the def, impossible to drop. `anthropic()` reads the per-call
    `opts.system` (falling back to its construction-time `system`).

  Bonus: one `anthropic()` model instance can now serve many agents/subagents, each
  supplying its own instructions per turn.

## 0.1.0-dev.2

### Minor Changes

- [`5bda3b8`](https://github.com/junebuild/june/commit/5bda3b86984c220549e12c9fadc719dece95490f) Thanks [@linyiru](https://github.com/linyiru)! - Auto-mount the durable agent from `june.config` (build order step 4).

  - `@junejs/core/config`: an `agent.runtime` block (`enabled` / `dir` / `backend` /
    `chat.path` / `channels`), resolved by `resolveAgent`. `channelFetch` now
    returns `Response | null` so it composes as a fall-through surface.
  - `@junejs/server`: the shared render pipeline gains an `agentSurface` slot (runs
    after the static agent surface `/mcp` + discovery, before middleware/routes).
    `mountAgent` gains `surface` — a framework chat endpoint at `chat.path` (POST
    `{message, session?}` → a durable turn) plus the discovered channels. The dev
    server auto-discovers an `agent/` directory and mounts it with an Anthropic
    model: drop an `agent/` folder and `POST /message`, `/channels/*`, and `/mcp`
    (its tools) are all live — no glue.

  Edge (worker.ts + Durable Object routing) is a follow-up; dev auto-mount ships now.

- [`c87f4eb`](https://github.com/junebuild/june/commit/c87f4eb59e6001fec85a76851305f253f6f836e7) Thanks [@linyiru](https://github.com/linyiru)! - Add `@junejs/core/agent-models` — Model-seam provider adapters.

  `anthropic({ model, apiKey?, system?, maxTokens?, thinking? })` turns the
  official `@anthropic-ai/sdk` into the agent runtime's provider-agnostic `Model`
  (streams via `.finalMessage()`; maps the durable transcript ↔ Anthropic Messages,
  folding parallel tool results). The SDK is an **optional peer**, lazy-imported via
  a non-literal specifier, so `@junejs/core` stays installable and typecheckable
  without it and the adapter runs on native _and_ edge (pass `apiKey` on the edge).
  Thinking is off by default until the transcript persists thinking blocks.

## 0.1.0-dev.1

### Patch Changes

- [`7680f6e`](https://github.com/junebuild/june/commit/7680f6eaed272245393a7c214b174c5743d90db8) Thanks [@linyiru](https://github.com/linyiru)! - Fix: keep shipped source erasable (no TS parameter properties).

  June publishes raw `.ts`, so a consumer's `tsc` type-strips our source under
  their flags — and constructor parameter properties (`constructor(private x: T)`)
  are **not** erasable, breaking `erasableSyntaxOnly` and Node's native
  `--experimental-strip-types`. Rewrote every parameter property to an explicit
  field + assignment (`AgentSession`, the native/DO session stores + runtimes,
  `RedisStore`, juno's `Table`).

  Mechanism so it can't recur: **`erasableSyntaxOnly: true` in `tsconfig.base.json`**
  — the root `typecheck` (which `bun run ci` runs, gating publish) now fails on any
  non-erasable syntax (parameter properties, enums, namespaces, `import =`) across
  every package's src and tests.

## 0.1.0-dev.0

### Minor Changes

- [`a20cc98`](https://github.com/junebuild/june/commit/a20cc98abdad5d4ccee8ff7d6fd01ee01895bee3) Thanks [@linyiru](https://github.com/linyiru)! - Add agent channels — inbound edges (http / slack / crisp).

  - `@junejs/core/agent-config` — the `Channel` / `ChannelContext` contract,
    `defineChannel`, and `channelFetch` (a pure Web-standard router that dispatches
    webhook channels by path and http channels by fall-through). `AgentDefinition`
    now carries `channels`.
  - `@junejs/core/channels` — built-in channel factories: `httpChannel` (POST
    /message + optional /mcp), `slackChannel`, `crispChannel`. Web-standard
    (`crypto.subtle` HMAC verification, `fetch` reply-out — zero `node:*`, edge-
    ready). Secrets are injected as options, so the channel stays portable across
    native and edge; loop guards (bot/operator self-messages) prevent reply loops.
  - `@junejs/server` — `discoverAgent` now scans `channels/*.ts`; new `mountAgent`
    builds a `ChannelContext` whose `run` bridges to a durable turn and returns a
    fetch handler (webhooks + http) plus `startAll` for one-shot channels (cli).

- [`f1bdcc6`](https://github.com/junebuild/june/commit/f1bdcc66e4db1e91f5a2e58b15bcd8bd5d8bf45d) Thanks [@linyiru](https://github.com/linyiru)! - Add agent connections — outbound tool sources (the mirror of channels).

  - `@junejs/core/connections` — `defineMcpConnection` / `defineOpenapiConnection`
    and `connectAll`: wire an agent into an external MCP server or an OpenAPI
    service and turn each remote operation into a `<connection>__<tool>`
    `defineAction`. Because they register in the unified action registry, June both
    consumes external MCP/OpenAPI (client) AND re-serves them from its own `/mcp`
    (gateway). Web-standard (fetch + JSON-RPC + a minimal OpenAPI subset, zero
    `node:*`); credentials resolve per call, server-side, and never reach the
    model; a down connection is reported, not thrown.
  - `@junejs/server` — `discoverAgent` now scans `connections/*.ts`, calls
    `connectAll`, merges the remote tools into the agent's tool set, and records the
    connection report on `AgentDefinition.connections`.

- [`d5e5563`](https://github.com/junebuild/june/commit/d5e55631f488fb73cc804588e539706e8451017e) Thanks [@linyiru](https://github.com/linyiru)! - Add `defineAgent` + directory discovery (agent-runtime build order step 2).

  - `@junejs/core/agent-config` — `defineAgent()` assembles an agent from config +
    tools + skills. `actionToTool()` bridges a `defineAction` into a runtime `Tool`
    (sync ⇒ exactly-once local, async ⇒ at-least-once remote), so an agent's tools
    ARE your server actions — no new tool concept. `readSkillTool` +
    `buildSystemPrompt` give progressive skill disclosure.
  - `@junejs/server/agent-discover` — `discoverAgent(dir)` scans the `agent/`
    directory convention (`agent.ts` + `instructions.md` + `tools/*.ts` +
    `skills/*.md`) into an `AgentDefinition`, ready to mount with
    `createNativeRuntime({ [name]: { model, tools } })`.

- [`56e0dfd`](https://github.com/junebuild/june/commit/56e0dfd96c16e4b9e8e58b9069e62460f3b05090) Thanks [@linyiru](https://github.com/linyiru)! - Add the durable agent-runtime foundation.

  - `@junejs/core/agent-runtime` — a pure (zero `node:*`) durable turn engine and
    its seams: `SessionStore` / `Broadcaster` / `Model`, the `AgentSession` actor
    (turn serialization), and `Runtime`. Durability is log-replay + step-checkpoint
    with session-scoped checkpoint keys; exactly-once for local tool side effects,
    at-least-once for remote/subagent tools. Sibling to `@junejs/core/agent` (the
    `defineAction` registry it consumes), not a replacement.
  - `@junejs/server/agent-native` — the native seam: `NativeRuntime` /
    `createNativeRuntime` over a synchronous SQLite handle (a new
    `openLocalSqliteSync` export from the sqlite driver — the durability
    transaction must be synchronous, so it uses the raw handle rather than the
    async `JuneDb`).

## 0.0.49

### Patch Changes

- [#24](https://github.com/junebuild/june/pull/24) [`a6bc035`](https://github.com/junebuild/june/commit/a6bc0351a7e4c76a4c281b75450ef6250c3734bd) Thanks [@linyiru](https://github.com/linyiru)! - Add a first-class static (GitHub Pages) deploy target.

  - `staticSite()` adapter (`runtime: "static"`): `june build` prerenders every route
    - projection to `dist/static/` (page HTML as `<stem>/index.html`, flat `.md`/`.json`,
      `_june/` assets, `favicon.svg`, `404.html`, `.nojekyll`). `deploy: { target: "static" }`
      resolves it by name — no adapter import. `june deploy` is build-only for this target.
  - `staticPaths` route export: a dynamic catch-all lists the concrete pathnames to
    prerender (locale-expanded), so content-driven routes can ship as static files.
  - `basePath` config: prefixes the framework asset URLs in the rendered document, so a
    site served under a subpath (e.g. a GitHub Pages project path) resolves its assets.

  All additive — `workers()`/`vercel()`/`deno()` and root deploys are unchanged.

## 0.0.48

### Patch Changes

- [#18](https://github.com/junebuild/june/pull/18) [`ab62955`](https://github.com/junebuild/june/commit/ab62955bd3c5e68c95e2a752761a6bdba732e09c) Thanks [@linyiru](https://github.com/linyiru)! - Configurable content sources: `content.sources` in june.config.ts

  Content no longer has to live under `content/<collection>/`. Config can declare extra source
  directories — including ones outside the app root — that merge into named collections:

  ```ts
  export default defineJune({
    content: {
      sources: [
        { dir: "../docs", collection: "docs" }, // the repo's own docs/, docs-as-code
        { dir: "../schema", collection: "docs", mount: "schema" }, // slugs prefixed schema/…
      ],
    },
  });
  ```

  - Each source scans with the same locale-mirror layout as `content/` (`<dir>/<locale>/…`).
  - `mount` prefixes slugs; a source's root `index.md`/`README.md` becomes the mount's page.
  - A slug collision between sources fails `june gen` loudly, naming both files. A missing
    configured dir is a build error, not a silent skip.
  - Bootstrap-safe: a wrapper-generated config that imports `app/_content.ts` (which only exists
    AFTER the first freeze) self-heals — `june gen` generates the default scan, re-probes the
    config in a fresh subprocess, and regenerates with the sources applied.
  - `june dev` watches configured source dirs (they're outside the app root, invisible to the
    root watcher) and regenerates + restarts on change.

## 0.0.47

### Patch Changes

- [#14](https://github.com/junebuild/june/pull/14) [`8f77b20`](https://github.com/junebuild/june/commit/8f77b201fe15d94f6404372ab0852972272b88e8) Thanks [@linyiru](https://github.com/linyiru)! - fix(client-router): percent-encode the soft-nav title header (non-ASCII titles no longer 500)

  The `fragment` projection put the page title verbatim into the `x-june-title`
  header. HTTP header values are ByteStrings (Latin-1, ≤0xFF), so a non-ASCII
  title — CJK, accents, emoji — threw `TypeError: Cannot convert argument to a
ByteString` at `headers.set`, crashing the whole fragment render with a 500. The
  client router then hit its hard-navigation fallback, so every soft nav to a
  non-ASCII-titled page became a full document reload — the white flash
  `clientRouter` exists to remove (the failure on Node/undici runtimes like
  Vercel's serverless functions; only ASCII-titled pages soft-navigated).

  The server now `encodeURIComponent`s the title before `headers.set`, and the
  three client consumers (morph router, flight router, dev live-reload) decode it
  back with `decodeURIComponent` before assigning `document.title`. ASCII titles
  are unchanged on the wire (`encodeURIComponent("Home") === "Home"`).
