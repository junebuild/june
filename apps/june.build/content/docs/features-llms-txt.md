---
title: "Built-in llms.txt"
nav: "llms.txt"
description: The agent discovery surface — llms.txt, sitemap, robots, api-catalog, the ARD catalog, a generated agent skill, and per-route manifests — derives from your routes automatically.
date: 2026-06-12
section: Features
order: "29"
sources: [packages/core/src/discovery.ts, packages/core/src/i18n.ts, packages/core/src/route.ts, packages/june/src/llms-links.ts, packages/june/src/pipeline.ts, packages/june/src/build.ts, examples/i18n/june.config.ts, examples/i18n/app/greet/page.tsx, examples/i18n/messages/de.json]
---
## The feature

An agent landing on a June app finds its way without scraping. These derive
from the route graph and your actions — you author none of them:

| surface | what an agent learns |
| --- | --- |
| `/llms.txt` | a curated index: every page, grouped by section, described, linking its markdown |
| `/sitemap.xml`, `/robots.txt` | the classic crawler contract |
| `/.well-known/api-catalog` | machine-readable API listing ([RFC 9727](https://www.rfc-editor.org/rfc/rfc9727)): each API an `item`, with its description and docs |
| `/.well-known/ai-catalog.json` (also `/.well-known/ard.json`) | one catalog of the app's agentic resources — its MCP server, its HTTP API, and its skill — for [ARD](https://agenticresourcediscovery.org/) crawlers ([AI Catalog](https://github.com/Agent-Card/ai-catalog) format) |
| `/.well-known/agent-skills/index.json` | a generated [Agent Skill](https://agentskills.io/) that teaches an agent to use this site ([discovery RFC v0.2.0](https://github.com/cloudflare/agent-skills-discovery-rfc)) |
| `/mcp` | your actions as MCP tools an agent can call |
| `/.well-known/mcp/server-card.json` | the MCP server's identity and how to connect (when MCP is on) |
| `/openapi.json`, `GET /api`, `POST /api/<id>` | the same actions as plain HTTP — OpenAPI 3.1 for OpenAPI / function-calling clients; `GET /api` indexes them, and any other miss under `/api` is a JSON error, not an HTML page |
| `Link` response header | discovery advertised on every HTML response |

It's on by default and one switch turns it all off (`agent: { enabled:
false }`) — the framework's defaults philosophy: removable, not assembly
required.

## What goes in llms.txt

`llms.txt` is for AI agents, while `/sitemap.xml` and SSR HTML serve search
engines (Google ignores `llms.txt` for ranking and AI features).
[llmstxt.org](https://llmstxt.org) asks for a **curated** file, not a sitemap:
links grouped under H2 sections, each with a one-line description, and an
`## Optional` section for links an agent can skip when its context is short.
June builds that from your routes:

- **A static route** is listed under `## Pages`, titled and described by its
  static `metadata`. A `metadata` function needs loader data, so its path
  stands in for the title.
- **A dynamic route** (`[slug]`) is a template an agent can't fetch, so it's
  listed only if it names its real pages.
- **Every link points at the page's `.md` projection**, so an agent reads the
  page, not its HTML. A route that turned `md` off links the page itself.

A route shapes its entries with an `llms` export:

```ts
// app/docs/[slug]/page.tsx: one link per doc, grouped like the sidebar
import type { LlmsEntry } from "@junejs/core/route";
import { docSections } from "../_sections";

export const llms = (): LlmsEntry[] =>
  docSections().flatMap((s) =>
    s.docs.map((d) => ({
      path: `/docs/${d.slug}`,
      title: String(d.data.title ?? d.slug),
      description: d.data.description ? String(d.data.description) : undefined,
      section: s.title || "Docs",
      lastModified: (d.data.updated ?? d.data.date) as string | undefined,
    })),
  );
```

```ts
// app/blog/[slug]/page.tsx: posts are background, so they go under Optional
export const llms = (): LlmsEntry[] =>
  POSTS.map((p) => ({
    path: `/blog/${p.slug}`,
    title: String(p.data.title ?? p.slug),
    description: p.data.description ? String(p.data.description) : undefined,
    optional: true,
    lastModified: (p.data.updated ?? p.data.date) as string | undefined,
  }));
```

An entry is `{ path, title?, description?, section?, optional?,
lastModified?, alternates?, images? }`. A static
route can export a single object (`export const llms = { section: "Project" }`)
to change its section, and `export const llms = false` leaves a route out.
Sections appear in the order they're first seen, and `## Optional` is always
last, after the tool sections. `Optional` is llmstxt.org's reserved name, so an
entry filed under a section called `Optional` counts as optional too.

## When to use

An agent choosing between ten tools picks the one that says what it's for.
June can't write that for you, but it gives the answer a fixed place:
`agent.llms.whenToUse` renders as a `## When to use` list right under the
summary, before any other section.

```ts
// june.config.ts
export default defineJune({
  agent: {
    llms: {
      whenToUse: [
        "You need an invoice PDF from an order id: call `render_invoice`.",
        "You're reconciling payouts: read /payouts.md for the schedule and fees.",
      ],
    },
  },
});
```

Write jobs, not slogans: each line should name a task an agent might be doing
and what to use for it.

## The sitemap lists every page

`/sitemap.xml` uses the same page list as `llms.txt`. A static route is one
URL. A dynamic route contributes the pages its `llms` entries name, which is
the same runtime-safe hook `llms.txt` runs. A `[slug]` template that names no
pages stays out, because a template isn't a URL.

`llms = false` behaves differently for the two kinds of route. On a static
route it only takes the page out of `llms.txt`; the page stays in the
sitemap. On a dynamic route it removes the route's pages from both
`llms.txt` and the runtime sitemap, because the `llms` entries were the only
list of those pages. A `static()` build still lists them through
`staticPaths`.

`staticPaths` stays a build-time hook, so a crawler fetching `/sitemap.xml`
never triggers it. The one exception is the `static()` target, which already
runs `staticPaths` to prerender. Its prerendered sitemap lists those pages too,
except with i18n, where they arrive locale-prefixed. There they add no page;
they decide which locale URLs of a listed page are in the sitemap (below).

An entry's `lastModified` becomes that page's `<lastmod>`: a `"2026-09-27"`
string, a full ISO timestamp, or a `Date` (a YAML `date:` field works as-is).
June never substitutes the build time. A page with no date gets no
`<lastmod>`, because a wrong date tells crawlers to re-read (or skip) the
wrong pages.

```ts
export const llms = (): LlmsEntry[] =>
  DOCS.map((d) => ({
    path: `/docs/${d.slug}`,
    lastModified: d.data.updated ?? d.data.date,
  }));
```

Pages can also advertise images in `/sitemap.xml` as `<image:image>` entries
(`xmlns:image` is added automatically when any URL carries images). Pass
`images` as an array of URL strings or `{ loc }` objects — on static `metadata`
for static routes, or on `llms` entries for dynamic routes. Root-relative paths
resolve against the sitemap's public origin, and duplicate URLs per page are
deduplicated:

```ts
// Static route
export const metadata = {
  title: "Architecture",
  images: ["/diagrams/pipeline.png"],
};

// Dynamic route
export const llms = (): LlmsEntry[] =>
  POSTS.map((p) => ({
    path: `/blog/${p.slug}`,
    images: p.cover ? [p.cover] : undefined,
  }));
```

With `i18n`, a page is one `<url>` per locale: each locale's URL of the page
is a `<loc>` of its own, and every one of them carries the same `hreflang`
links, one for each locale in the table. This is the form Google documents for
localized pages in a sitemap.

```xml
<url>
  <loc>https://example.com/about</loc>
  <xhtml:link rel="alternate" hreflang="en" href="https://example.com/about"/>
  <xhtml:link rel="alternate" hreflang="de" href="https://example.com/de/about"/>
  <xhtml:link rel="alternate" hreflang="x-default" href="https://example.com/about"/>
</url>
<url>
  <loc>https://example.com/de/about</loc>
  <!-- the same three links -->
</url>
```

A locale on its own domain is linked from every entry but is not a `<loc>`
here: that domain serves its own sitemap, and crawlers ignore a `<loc>` outside
the sitemap's host.

A page that exists in only some locales narrows both lists the way it
narrows its `<head>` (see
[Which locales a page is in](/docs/features-og-image#which-locales-a-page-is-in)).
A static route's static `metadata.alternates` applies to its sitemap entry as
well. A dynamic page's metadata needs a load the sitemap doesn't run, so its
`llms` entry carries the same field:

```ts
export const llms = (): LlmsEntry[] =>
  DOCS.map((d) => ({
    path: `/docs/${d.slug}`,
    alternates: d.locales, // the locales this page exists in; false → no links
  }));
```

A narrowed page gets a `<url>` for each locale it listed, and no other.
`llms.txt` stays single-language, one link per entry, so it links the page at
one of those URLs, the one the sitemap lists first. It is always a URL the
page listed. It stays the page's own path when that is one of them. Otherwise
it is the default locale's URL when that locale is listed, else the first
listed locale's, looking on the site's own host before any other domain. That
covers a list without the default locale, whose default-locale URL has no
page, and a table where every locale has a path prefix, where the bare path
negotiates a locale the page may not be in (`alternates: ["en"]` gives
`/en/page`, linked as `/en/page.md`).

A page that named no locales is in every one. `llms.txt` links it at its own
path. With an unprefixed default locale that path is the default locale's URL,
and the sitemap's first entry for the page.

Where every locale has a path prefix (a `path` on each, or
`prefixDefaultLocale`), the bare path is no locale's URL. By default a server
answers it by negotiating a language. For example, a German reader can get
a German page at `/about` with a canonical URL of `/de/about`. The default
canonical for `/about.md` and `/about.json` points to the same HTML page
when they negotiate German. June sets `Cache-Control: private, no-store`
and varies these responses by `Accept`, `Accept-Language` and `Cookie`.

June uses the negotiated locale URL as the default canonical only if it
resolves back to the same page in that locale. For example, with English
at `/en` and German at `/en/x`, an English response at `/x` keeps `/x` as
its canonical because `/en/x` is the German home page.

The sitemap leaves the bare path out and lists the locale URLs
(`/en/about`, `/de/about`), each one page in one language. A `static()` build
writes a static route at those locale URLs. For a dynamic route, each
`staticPaths` entry keeps its own path as the default canonical, even if
the entry has no locale prefix.

The one place the bare path is still listed is a host where no locale lives:
every locale on its own domain, and the sitemap read from another host, such
as a preview deploy. The page has no locale URL there, so its bare path is the
entry unless the server redirects it.

A `static()` build's sitemap names files, so a dynamic route's pages are held
to what its `staticPaths` wrote. A static route is prerendered in every
locale. A dynamic route is prerendered at the paths `staticPaths` returns and
no others, so a page listed by `llms` appears at the locale URLs among them:
with `staticPaths` returning `/post` only, `/de/post` is not a file and is not
listed, and a listed page with no file at all is left out. On a server every
locale URL of the page answers, and all of them are listed.

Every URL listed this way answers every reader, whatever language they ask
for. With an unprefixed default locale, the bare path is that locale's URL and
always serves it: a page narrowed to the default locale is listed at its bare
path and renders there for a reader whose browser prefers another configured
language. A bare path negotiates a language only where no locale owns it,
which is a table whose default locale has a prefix (`prefixDefaultLocale`, or
a `path` of its own).

A dynamic route can instead list a page once per locale, each `path` already
under its locale's prefix:

```ts
// i18n.locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" } }
export const llms = (): LlmsEntry[] =>
  DOCS.flatMap((d) =>
    d.locales.map((locale) => ({
      path: `/${locale.toLowerCase()}/docs/${d.slug}`, // "/en/docs/intro"
      title: d.title[locale],
      section: `Docs (${locale})`,
    })),
  );
```

`llms.txt` links each of those as written. The sitemap reads a path under a
locale's prefix as that locale's URL of the page, so these entries are one
page, never a second prefix on top. Its `<url>` entries and their `hreflang`
links are the locales the entries listed, unless one of them sets
`alternates`.

- A bare path listed beside them counts as the default locale's URL when the
  default has no prefix. On its own it still means every locale, so a page
  that exists only in an unprefixed default locale says so with `alternates`.
- A prefix is recognised on the host that serves it, so a locale on its own
  domain is listed by `alternates`, not by path.
- A page whose own path starts with a locale's prefix (the slug `en` beside a
  locale at `/en`) is listed by a locale URL, `/en/en`. Bare, it reads as the
  locale's home, so the sitemap never lists it at that path: a route named
  `/en` appears at `/en/en` and `/de/en`.

### Redirect a path that has no fixed locale

To send a reader to the negotiated locale URL, enable `redirectUnownedPaths`
in `june.config.ts`:

```ts
export default defineJune({
  i18n: {
    defaultLocale: "en",
    locales: { en: {}, de: { path: "/de" } },
    prefixDefaultLocale: true,
    redirectUnownedPaths: true,
  },
});
```

With `Accept-Language: de` and no saved preference, `GET /about.md?q=1`
returns a temporary `302` to `/de/about.md?q=1`. The same rule applies to
HTML, JSON and HEAD requests. The redirect is private and non-storable.
An explicit locale URL stays put, including the bare path when the default
locale has no prefix. Other methods and resource handlers keep their usual
behavior. The sitemap omits redirects and `x-default` keeps its existing target.

June checks static `metadata.alternates` and inline `llms` entries before
redirecting. If the selected locale is unavailable, June tries the reader's
remaining preferences, then the default locale, then the first available
locale in configuration order. June runs no loader or discovery callback
to choose a destination. When availability depends on loaded data, the
destination can still return 404. A prefix collision that would send the
reader to a different page keeps the response at the original URL.

Server builds leave these paths to the worker even when the page requests
prerendering. A `static()` export keeps its existing files and adds no
redirects.

### Check a localized link before sharing it

Pick a locale URL from `/sitemap.xml` or a localized Markdown link from
`/llms.txt`. Keep its host and path prefix when checking the other formats.
For example, try the German greeting in `examples/i18n` with an English
language preference (replace the origin with your dev server's):

```bash
page=http://localhost:3000/de/greet
curl -i -H 'Accept-Language: en' "$page"
curl -i -H 'Accept-Language: en' "$page.md"
curl -i -H 'Accept-Language: en' "$page.json"
```

Expect `200`, `<html lang="de">`, a canonical URL ending in `/de/greet`,
and the greeting “Hallo, Ada!”. This route's loader returns `locale: "de"`,
which appears in both JSON and the Markdown derived from it. Repeat with
`Accept-Language: de`. The URL should still serve German.

On your own routes, check only the projections the page offers. Your loader
or `json()` defines the JSON fields. Check the actual text too, since a
missing translation can fall back to the default language.

## The generated skill and the catalog

Every app publishes one skill, named after its host (`june.build` →
`june-build`), at `/.well-known/agent-skills/<name>/SKILL.md`. It tells an
agent how to use the site: start at `llms.txt`, whose links point at each
page's Markdown version; read a page as Markdown where it offers one (the page
advertises it with `<link rel="alternate" type="text/markdown">`; fetch `.md`
or send `Accept: text/markdown`) or JSON (`.json`) likewise, since a route that
turns a projection off answers 404 there; and call each tool at `/mcp`, listed
with its parameters and description. The index next to it carries the
SKILL.md's `sha256` digest, so an agent can verify what it downloaded.

The AI Catalog lists the same resources for ARD: the MCP server card, the HTTP
API's `/openapi.json`, and the skill, each with a `urn:air:<host>:…` identifier,
under a `did:web:<host>` host. `robots.txt` points at it (`Agentmap:`), and so do
every page's `<link rel="ai-catalog">` and `Link` header. Both catalogs name
absolute URLs, so a static build writes them only when it knows the public
origin (`site.url` or `deploy.domain`) and deploys at the domain root.

A static build prerenders `llms.txt` and `sitemap.xml` against a placeholder
host, so both name the public origin instead: `site.url` (its origin), else
`deploy.domain`, plus the deploy `basePath`. A GitHub Pages project site lists
`https://user.github.io/repo/…`. With neither configured, `llms.txt` falls back
to root-relative links, which llmstxt.org allows. The sitemap protocol requires
absolute URLs, so no `sitemap.xml` is written, and the build prints a warning
to set `site.url`. A static build writes no `robots.txt`. A `basePath` site
couldn't use one anyway, because robots rules are only read at the domain root.

A static host serves no `/mcp` either, so a static build renders every
discovery surface with MCP projected out: `llms.txt` drops its MCP claims,
the catalogs and skill list no MCP server, and pages register no WebMCP tools.

## Try it on this site

```bash
curl https://june.build/llms.txt
curl https://june.build/.well-known/api-catalog
curl https://june.build/.well-known/ai-catalog.json
curl https://june.build/.well-known/agent-skills/index.json
curl -sI https://june.build/why | grep -i '^link:'
```

The `llms.txt` here also carries the framework's canonical names — which
package is ours (`@junejs/core`, `create-june`) and which similarly-named
ones are not. Agents misinstalling lookalike packages is a real failure mode;
the discovery surface is where you correct it.

## Why it matters

Discovery is the cheapest half of being agent-ready: if an agent's first
fetch answers "what is here and how do I read it," everything downstream
(markdown projections, MCP tools) gets found instead of guessed at.
