// /llms.txt links, collected from the routes themselves. Each route may export
// `llms` (see LlmsEntry in @junejs/core/route): a static route defaults to one link
// under "Pages" built from its static metadata; a dynamic route — a [param]
// template an agent can't fetch — lists each real page it serves, or is skipped.
// Links point at the markdown projection (<path>.md) unless the route turned md off,
// so an agent reads the page rather than its HTML (llmstxt.org's recommendation).
//
// The same entries enumerate /sitemap.xml, so under i18n both files must read a
// `path` the same way or one of them publishes URLs that 404 (#412). Two
// functions here are that shared reading, and both collectors go through them:
//   • locate: which page a path names. A path under a locale's prefix on this
//     host ("/en/post") is that locale's URL of the page "/post", recognised by
//     the function that strips the prefix off an inbound request. llms.txt links
//     it as written; the sitemap files it under its route path and never
//     prefixes it a second time. Any other path is a route path.
//   • pageLocales: which locales each page exists in, one answer per page. The
//     sitemap lists the page once per locale URL (localePageHrefs, #417);
//     llms.txt, single-language, links a page that narrowed its locales at the
//     first of those URLs (localePageHref).
// The cost of reading a prefix as a locale: a route path whose first segment IS
// a locale's prefix (a page with the slug "en" beside a locale at "/en") can no
// longer be listed by that bare path. It is listed by a locale URL ("/en/en").
import type { LlmsLink, SitemapPage } from "@junejs/core/discovery";
import { type I18nConfig, localePageHref, matchPinnedLocale } from "@junejs/core/i18n";
import type { BrandedRoute, LlmsEntry, Metadata, SitemapImage } from "@junejs/core/route";

import type { RouteResolver } from "./pipeline";

const DEFAULT_SECTION = "Pages";

const trim = (path: string) => (path === "/" ? "/" : path.replace(/\/+$/, ""));

type Alternates = false | string[] | undefined;

// Where the files are published: the locale table and the host they answer on,
// which decides the prefixes served here. No host → read as the default origin.
type Site = { i18n?: I18nConfig; host?: string };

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

// The page an entry `path` names: `key`, its route path, and under i18n the
// locale whose URL the path is on this host.
//   • under a locale's prefix → that locale, the prefix stripped (`prefixed`);
//   • a bare path on a locale's own domain → that domain's locale;
//   • a bare path on the default origin → the default locale when it is
//     unprefixed there; otherwise none, the path only negotiates.
// These are the request pipeline's own answers (matchPinnedLocale), so a path
// is read here as the locale it will be served in.
function locate(site: Site, path: string): { key: string; locale?: string; prefixed: boolean } {
  const { i18n, host = "" } = site;
  if (!i18n) return { key: trim(path), prefixed: false };
  const match = matchPinnedLocale(i18n, host, path);
  if (!match) return { key: trim(path), prefixed: false };
  return { key: trim(match.pathname), locale: match.locale, prefixed: match.pathname !== path };
}

// The entries of a static route that describe its own page: one with no path, or
// one whose path names the route, bare or as a locale's URL of it ("/en/about"
// on the route "/about"). Any other is an llms.txt pointer elsewhere.
// Only a path an entry WROTE is read for a locale prefix. A route path is a route
// path: the static route "/en" beside a locale at "/en" is the page "/en".
const ownEntries = (site: Site, route: string, entries: LlmsEntry[] = [], keyOf = trim) =>
  entries.filter((e) => e.path === undefined || keyOf(locate(site, e.path).key) === keyOf(route));

// Which locales each listed page exists in (#406), keyed by route path, from
// what is known without a load. undefined → every locale.
//   • A static route's page: the first `alternates` among its own entries
//     (ownEntries), else on its static metadata. Entries never narrow it by
//     being listed per locale: a static route renders in every locale unless
//     told. It wins its URL over a [param] match, so this is the
//     page's word alone, whichever route is listed first: a dynamic entry naming
//     the same path describes a page that route never renders.
//   • A dynamic route's page: the first `alternates` among the entries naming
//     it. With none, entries that name the page by locale URL have said which
//     locales it is in ("/en/post" and "/ja/post" → en, ja), so those are its
//     set (#412). A bare path listed beside them adds the locale it is the URL
//     of; where it only negotiates, the page is in every locale, as a bare path
//     always meant. A bare path alone still says nothing.
function pageLocales(listed: Listed[], site: Site, keyOf = trim): Map<string, Alternates> {
  const words = new Map<string, Alternates>();
  for (const { route, dynamic, entries, meta } of listed) {
    if (dynamic) continue;
    const said = ownEntries(site, route, entries, keyOf).find((e) => e.alternates !== undefined);
    words.set(keyOf(route), said ? said.alternates : meta?.alternates);
  }
  const served = new Set(words.keys());
  const named = new Map<string, { locales: string[]; prefixed: boolean; every: boolean }>();
  for (const { dynamic, entries = [] } of listed) {
    if (!dynamic) continue;
    for (const entry of entries) {
      if (!entry.path) continue;
      const { key: path, locale, prefixed } = locate(site, entry.path);
      const key = keyOf(path);
      if (served.has(key)) continue;
      if (words.get(key) === undefined) words.set(key, entry.alternates); // the first word wins
      const names = named.get(key) ?? { locales: [], prefixed: false, every: false };
      named.set(key, names);
      if (prefixed) names.prefixed = true;
      if (locale === undefined) names.every = true;
      else if (!names.locales.includes(locale)) names.locales.push(locale);
    }
  }
  for (const [key, names] of named) {
    if (words.get(key) === undefined && names.prefixed && !names.every) words.set(key, names.locales);
  }
  return words;
}

// Compare route paths after locale matching. Only /index aliases home.
// Decode each segment once and re-escape it so %2F stays inside the slug.
// Use these keys only for lookup, leaving published and redirected URLs intact.
function redirectKey(path: string): string {
  const route = trim(path);
  if (route === "/index") return "/";
  if (/^[a-zA-Z0-9/._~-]+$/.test(route)) return route;
  return route.split("/").map((segment) => {
    try {
      return encodeURIComponent(decodeURIComponent(segment));
    } catch {
      // An authored path may contain a literal percent sign.
      return encodeURIComponent(segment);
    }
  }).join("/");
}

// A redirect can use declarations already on the matched route. Never invoke
// discovery producers or loaders here. Visiting the destination does the load.
export function declaredPageLocales(
  def: BrandedRoute,
  path: string,
  dynamic: boolean,
  site: Site,
): Alternates {
  const meta = typeof def.metadata === "object" ? def.metadata : undefined;
  const declared = def.llms;
  if (!declared || typeof declared === "function") return meta?.alternates;
  const entries = Array.isArray(declared) ? declared : [declared];
  const listed = { route: path, def, dynamic, entries, meta };
  return pageLocales([listed], site, redirectKey).get(redirectKey(path)) ?? meta?.alternates;
}

// `origin` is where the links are published: the public origin (plus basePath),
// or just the basePath (or "") when no origin is known and they stay root-relative.
// Under i18n its host is the one the links are read from: it decides which locale
// prefixes are served here and which locale URLs have to be absolute.
export async function collectLlmsLinks(
  origin: string,
  routes: string[],
  resolve: RouteResolver,
  i18n?: I18nConfig,
): Promise<LlmsLink[]> {
  const published = URL.canParse(origin) ? new URL(origin) : undefined;
  const site: Site = { i18n, host: published?.host };
  const listed = await listRoutes(routes, resolve);
  const words = pageLocales(listed, site);
  const links: LlmsLink[] = [];
  const seen = new Set<string>();
  for (const { route, def, dynamic, entries: declared, meta } of listed) {
    if (def.llms === false) continue;
    const entries = declared ?? (dynamic ? [] : [{}]);

    for (const entry of entries) {
      const path = entry.path ?? (dynamic ? undefined : route);
      if (!path) continue; // a dynamic entry must name its page
      // The page's address, whether it is a home (whose markdown is index.md), and
      // whether the address left this site for a locale's own domain.
      let href = path;
      let home = path === "/";
      let elsewhere = false;
      if (i18n) {
        // The route's own path, when the entry wrote none, is never a locale's URL.
        const { key, prefixed } = entry.path === undefined ? { key: trim(path), prefixed: false } : locate(site, path);
        // A locale's own URL is linked as written; a route path, at the page's one URL.
        if (prefixed) home = key === "/";
        else {
          // An entry naming no listed page (a static route's pointer) has only its own word.
          const only = words.has(key) ? words.get(key) : entry.alternates;
          href = localePageHref(i18n, path, {
            currentHost: site.host,
            protocol: published?.protocol.replace(":", ""),
            only,
          });
          elsewhere = href !== path && !href.startsWith("/");
        }
      }
      if (def.md !== false) href = `${href.replace(/\/+$/, "")}${home ? "/index" : ""}.md`;
      // A locale on another domain is not under our origin or basePath.
      const url = elsewhere ? href : origin + href;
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
// prerender, the one place the route contract runs them. Even then they add no
// page under i18n, where they arrive as every locale × page: an i18n app's
// sitemap is still its `llms` entries' to list. There they say which of a
// listed page's locale URLs became files (SitemapPage.prerendered).
// Each page is filed under its route path (locate) with the locales it exists in
// (pageLocales); sitemapXml derives its <url> entries, one per locale URL, and
// their hreflang links from those.
// `opts.host` is the sitemap's own host.
export async function collectSitemapPages(
  routes: string[],
  resolve: RouteResolver,
  opts: { i18n?: I18nConfig; host?: string; staticPaths?: boolean } = {},
): Promise<SitemapPage[]> {
  const site: Site = { i18n: opts.i18n, host: opts.host };
  const listed = await listRoutes(routes, resolve);
  const pages = new Map<string, SitemapPage>();
  const written = new Map<string, string[]>(); // static build + i18n: page → its prerendered paths
  const imageSeen = new Map<string, Set<string>>();
  const add = (key: string, lastModified?: string | Date, images?: Array<string | SitemapImage>) => {
    const page = pages.get(key) ?? { path: key };
    pages.set(key, page);
    // first date wins: a page listed twice keeps the one it already has
    if (lastModified && !page.lastModified) page.lastModified = lastModified;
    if (!images?.length) return;
    let seen = imageSeen.get(key);
    if (!seen) imageSeen.set(key, (seen = new Set()));
    for (const item of images) {
      const loc = (typeof item === "string" ? item : item.loc).trim();
      if (!loc || seen.has(loc)) continue;
      seen.add(loc);
      (page.images ??= []).push(typeof item === "string" ? loc : { loc });
    }
  };
  for (const { route, def, dynamic, entries = [], meta } of listed) {
    // A static route is exactly one URL — its own. An entry naming another path
    // (an llms.txt pointer elsewhere) is not a page this route serves.
    if (!dynamic) {
      add(trim(route), undefined, meta?.images);
      for (const e of ownEntries(site, route, entries)) add(trim(route), e.lastModified, e.images);
      continue;
    }
    const keys: string[] = [];
    for (const e of entries) {
      if (!e.path) continue;
      const key = locate(site, e.path).key;
      keys.push(key);
      add(key, e.lastModified, e.images);
    }
    if (!opts.staticPaths || !def.staticPaths) continue;
    const sp = typeof def.staticPaths === "function" ? await def.staticPaths() : def.staticPaths;
    if (!opts.i18n) {
      for (const p of sp) add(trim(p));
      continue;
    }
    // Under i18n they add no page, but they say which of a listed page's locale
    // URLs the build wrote: a dynamic route's files are these paths, verbatim.
    // Every page the route listed is held to them, one with no file included.
    for (const key of keys) if (!written.has(key)) written.set(key, []);
    for (const p of sp) written.get(locate(site, p).key)?.push(trim(p));
  }
  const words = pageLocales(listed, site);
  // A static route wins its URL and is prerendered in every locale: never held
  // to a dynamic route's staticPaths.
  const statics = new Set(listed.filter((l) => !l.dynamic).map((l) => trim(l.route)));
  for (const page of pages.values()) {
    const alternates = words.get(page.path);
    if (alternates !== undefined) page.alternates = alternates;
    const files = statics.has(page.path) ? undefined : written.get(page.path);
    if (files) page.prerendered = files;
  }
  return [...pages.values()];
}
