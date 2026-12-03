// /llms.txt links, collected from the routes themselves. Each route may export
// `llms` (see LlmsEntry in @junejs/core/route): a static route defaults to one link
// under "Pages" built from its static metadata; a dynamic route — a [param]
// template an agent can't fetch — lists each real page it serves, or is skipped.
// Links point at the markdown projection (<path>.md) unless the route turned md off,
// so an agent reads the page rather than its HTML (llmstxt.org's recommendation).
//
// The same entries enumerate /sitemap.xml, so under i18n both files must read a
// `path` the same way or one of them publishes URLs that 404 (#412):
//   • a path that carries a locale's prefix on this host ("/en/post") is that
//     locale's URL of the page, recognised by the function that strips the prefix
//     off an inbound request (matchPinnedLocale). llms.txt links it as written;
//     the sitemap files it under its route path ("/post") and never prefixes it
//     a second time;
//   • any other path is a route path. A page that narrowed its locales is then
//     named by the one URL localePageHref picks, in both files.
import type { LlmsLink, SitemapPage } from "@junejs/core/discovery";
import { type I18nConfig, localeHref, localePageHref, matchPinnedLocale } from "@junejs/core/i18n";
import type { BrandedRoute, LlmsEntry, Metadata } from "@junejs/core/route";

import type { RouteResolver } from "./pipeline";

const DEFAULT_SECTION = "Pages";

const trim = (path: string) => (path === "/" ? "/" : path.replace(/\/+$/, ""));

type Alternates = false | string[] | undefined;

type Listed = {
  route: string;
  def: BrandedRoute;
  dynamic: boolean;
  // The route's `llms` entries; undefined when it declares none (or `false`).
  entries: LlmsEntry[] | undefined;
  // Static metadata only: a metadata FUNCTION needs loader data we don't run here.
  meta: Metadata | undefined;
};

async function listRoutes(routes: string[], resolve: RouteResolver): Promise<Listed[]> {
  const listed: Listed[] = [];
  for (const route of routes) {
    // A dynamic template resolves against its own pattern ("/docs/[slug]" matches
    // /docs/:slug), which is all we need: the route definition, not its data.
    const resolved = await resolve(route);
    if (!resolved || !("def" in resolved)) continue; // resource routes have no page to list
    const { def } = resolved;
    const declared = def.llms ? (typeof def.llms === "function" ? await def.llms() : def.llms) : undefined;
    listed.push({
      route,
      def,
      dynamic: route.includes("["),
      entries: declared ? (Array.isArray(declared) ? declared : [declared]) : undefined,
      meta: typeof def.metadata === "object" ? def.metadata : undefined,
    });
  }
  return listed;
}

// Which locales each static route's page exists in (#406), from what is known
// without a load: `alternates` on its own `llms` entry, else on its static
// metadata; undefined → every locale. A static route wins its URL over a [param]
// match, so this is the page's word alone, whichever route is listed first: a
// dynamic entry naming the same path describes a page that route never renders.
function staticAlternates(listed: Listed[]): Map<string, Alternates> {
  const served = new Map<string, Alternates>();
  for (const { route, dynamic, entries, meta } of listed) {
    if (dynamic) continue;
    const own = entries?.find((e) => (e.path ?? route) === route);
    served.set(trim(route), own?.alternates ?? meta?.alternates);
  }
  return served;
}

// An entry path that carries a locale's prefix on `host`: the locale, and the
// route path under the prefix. null for a route path, and always without i18n.
function prefixed(i18n: I18nConfig | undefined, host: string | undefined, path: string) {
  const match = i18n && matchPinnedLocale(i18n, host ?? "", path);
  return match && match.pathname !== path ? { locale: match.locale, routePath: trim(match.pathname) } : null;
}

// `origin` is where the links are published: the public origin (plus basePath),
// or just the basePath (or "") when no origin is known and they stay root-relative.
// Its host decides which locale prefixes are served here and which locale URLs
// have to be absolute; with no host, every locale on its own domain is absolute.
export async function collectLlmsLinks(
  origin: string,
  routes: string[],
  resolve: RouteResolver,
  i18n?: I18nConfig,
): Promise<LlmsLink[]> {
  const site = URL.canParse(origin) ? new URL(origin) : undefined;
  const at = { currentHost: site?.host, protocol: site?.protocol.replace(":", "") };
  const listed = await listRoutes(routes, resolve);
  const served = staticAlternates(listed);
  const links: LlmsLink[] = [];
  const seen = new Set<string>();
  for (const { route, def, dynamic, entries: declared, meta } of listed) {
    if (def.llms === false) continue;
    const entries = declared ?? (dynamic ? [] : [{}]);

    for (const entry of entries) {
      const path = entry.path ?? (dynamic ? undefined : route);
      if (!path) continue; // a dynamic entry must name its page
      // The page's address, and whether it is a home (whose markdown is index.md).
      let href = path;
      let home = path === "/";
      if (i18n) {
        // A locale's own URL is linked as written; a route path, at the page's one URL.
        const pinned = prefixed(i18n, at.currentHost, path);
        if (pinned) home = pinned.routePath === "/";
        else {
          const key = trim(path);
          const only = served.has(key) ? served.get(key) : entry.alternates;
          href = localePageHref(i18n, path, { ...at, only });
        }
      }
      if (def.md !== false) href = `${href.replace(/\/+$/, "")}${home ? "/index" : ""}.md`;
      // A locale on another domain comes back absolute, and is not under our basePath.
      const url = href.startsWith("/") ? origin + href : href;
      // dedupe on the FINAL url: "/a" and "/a/" both render /a.md, so they're one page
      if (seen.has(url)) continue;
      seen.add(url);
      const own = path === route; // the route's own page → its metadata describes it
      links.push({
        title: entry.title ?? (own ? meta?.title : undefined) ?? path,
        url,
        description: entry.description ?? (own ? meta?.description : undefined),
        section: entry.section ?? DEFAULT_SECTION,
        optional: entry.optional === true,
      });
    }
  }
  return links;
}

// /sitemap.xml pages, enumerated like /llms.txt. A static route is one page; a
// dynamic route lists its real pages via its `llms` entries (their `lastModified`
// becomes <lastmod>) — the runtime-safe hook /llms.txt already runs. A route
// that names none stays out: a [param] template isn't a URL. Resource routes
// (route.*) are machine endpoints, not pages. `llms = false` keeps a static
// route listed (its URL is known without entries); on a dynamic route it leaves
// no entries, so its pages drop out of the runtime sitemap too.
// `staticPaths` join in only when opts.staticPaths is set — the static() build's
// prerender, the one place the route contract runs them. Even then they're
// skipped under i18n: they arrive locale-prefixed, while the sitemap derives
// each page's locale variants from its canonical path.
// Which of those variants exist is the page's to say (#406), from what is known
// without a load: a static route's word (staticAlternates), or `alternates` on
// the `llms` entry that names a dynamic page. Unsaid → every locale, unless the
// entries name the page by locale URL (#412): a route that lists "/en/post" and
// "/ja/post" has said which locales the page is in, so those are its set. A bare
// path listed beside them adds the default locale when that is the default's
// URL here; where it negotiates instead, it means every locale as it always did.
// `opts.host` is the sitemap's own host, where those prefixes are served.
export async function collectSitemapPages(
  routes: string[],
  resolve: RouteResolver,
  opts: { i18n?: I18nConfig; host?: string; staticPaths?: boolean } = {},
): Promise<SitemapPage[]> {
  const { i18n, host } = opts;
  const listed = await listRoutes(routes, resolve);
  const served = staticAlternates(listed);
  const pages = new Map<string, SitemapPage>();
  // Per dynamic page: the locales its entries named by URL, and whether one
  // named it by its bare route path.
  const named = new Map<string, { locales: string[]; bare: boolean }>();
  const pageAt = (key: string, lastModified?: string | Date) => {
    const page = pages.get(key) ?? { path: key };
    pages.set(key, page);
    // first date wins: a page listed twice keeps the one it already has
    if (lastModified && !page.lastModified) page.lastModified = lastModified;
    return page;
  };
  // A page a dynamic route lists (or prerenders).
  const add = (path: string, lastModified?: string | Date, alternates?: Alternates) => {
    const pinned = prefixed(i18n, host, path);
    const key = pinned ? pinned.routePath : trim(path);
    const page = pageAt(key, lastModified);
    if (served.has(key)) return; // a static route's page: its word, not this entry's
    // first word wins, like the date
    if (alternates !== undefined && page.alternates === undefined) page.alternates = alternates;
    const names = named.get(key) ?? { locales: [], bare: false };
    named.set(key, names);
    if (!pinned) names.bare = true;
    else if (!names.locales.includes(pinned.locale)) names.locales.push(pinned.locale);
  };
  for (const { route, def, dynamic, entries = [] } of listed) {
    // A static route is exactly one URL — its own. An entry naming another path
    // (an llms.txt pointer elsewhere) is not a page this route serves.
    if (!dynamic) {
      const key = trim(route);
      const page = pageAt(key, entries.find((e) => (e.path ?? route) === route)?.lastModified);
      const alternates = served.get(key);
      if (alternates !== undefined) page.alternates = alternates;
      continue;
    }
    for (const e of entries) if (e.path) add(e.path, e.lastModified, e.alternates);
    if (opts.staticPaths && !i18n && def.staticPaths) {
      const sp = typeof def.staticPaths === "function" ? await def.staticPaths() : def.staticPaths;
      for (const p of sp) add(p);
    }
  }
  if (i18n) {
    const defaultIsBare = localeHref(i18n, "/", i18n.defaultLocale, { currentHost: host }) === "/";
    for (const [key, { locales, bare }] of named) {
      const page = pages.get(key)!;
      if (page.alternates !== undefined || locales.length === 0) continue;
      if (!bare) page.alternates = locales;
      else if (defaultIsBare) page.alternates = [...new Set([i18n.defaultLocale, ...locales])];
    }
  }
  return [...pages.values()];
}
