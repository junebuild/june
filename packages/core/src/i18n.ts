// i18n — the NEUTRAL host-resolution layer (i18n is its first consumer;
// multi-tenancy is the second — see docs/multi-tenancy.md). PURE and node-free:
// the dev server, the built worker, and `june build` all import THESE functions,
// so inbound resolution and outbound link generation can never drift apart.
//
// The whole feature is off by absence: with no `i18n` in june.config.ts the
// pipeline never calls any of this (one `if (cfg.i18n)` guard) and it tree-shakes
// out. This is Layer 1 (routing) only — the message catalog (ICU `t()`) is a
// separate opt-in concern (a future @junejs/i18n), never bound to routing.

// A locale's URL home. Either or both:
//   { path: "/de" }                         sub-path on the default origin
//   { domain: "example.fr" }                a dedicated domain (any TLD)
//   { domain: "ja.example.com" }            a subdomain
//   { domain: "example.com.tw", path: "/tw" } mixed: domain + sub-path
// A non-default locale with NEITHER is unreachable (it has no URL home).
export type LocaleConfig = {
  domain?: string;
  path?: string;
  // Writing direction for this locale's `<html dir>`. Omit to let June derive it
  // from the language tag (the RTL set below); set it to override a wrong guess.
  dir?: "ltr" | "rtl";
};

export type I18nConfig = {
  defaultLocale: string;
  // Each locale declares its URL home; the same table drives inbound resolution
  // AND outbound localeHref (symmetric by construction).
  locales: Record<string, LocaleConfig>;
  // false (default): the default locale is unprefixed/canonical at "/", so a bare
  // path is its URL and pins it, whatever language the reader asks for.
  // true: the default locale also lives under "/<defaultLocale>"; a bare path is
  // ambiguous and negotiates.
  prefixDefaultLocale?: boolean;
  // On servers, redirect GET/HEAD page requests that pin no locale to the
  // negotiated locale URL (302). By default June renders them in place.
  redirectUnownedPaths?: boolean;
  // Called ONLY for the ambiguous case (the URL pins no locale: a bare path where
  // the default locale is prefixed or on another domain). Return a locale to
  // force it, undefined to fall through to built-in negotiation (cookie →
  // Accept-Language → defaultLocale). A config hook, not _middleware: locale
  // resolution must run before routing and feed ctx.locale — the framework does
  // that; the hook only picks the locale.
  resolveLocale?: (req: { url: URL; headers: Headers }) => string | undefined;
};

// The cookie the built-in negotiation chain reads/writes for a returning visitor.
export const LOCALE_COOKIE = "june-locale";

export type LocaleMatch = {
  locale: string;
  // The route pathname with the locale's domain/path stripped — what the router
  // matches. ("/de/about" under locale `de {path:"/de"}` → "/about".)
  pathname: string;
  // true when the URL itself pinned the locale (its domain, its path prefix, or
  // the bare path of an unprefixed default locale); false when it was negotiated
  // (a bare path that is no locale's URL).
  pinned: boolean;
};

// The URL prefix a locale occupies on its origin. Explicit `path` wins; the
// default locale gets an implicit "/<locale>" only when prefixDefaultLocale is on;
// everything else is unprefixed ("" = the origin root).
function effectivePath(i18n: I18nConfig, locale: string): string {
  const explicit = i18n.locales[locale]?.path;
  if (explicit) return explicit;
  if (locale === i18n.defaultLocale && i18n.prefixDefaultLocale) {
    return `/${locale}`;
  }
  return "";
}

// Does `pathname` live under the prefix `p`? "" matches everything (origin root);
// a non-empty prefix matches its exact path or any sub-path, never a longer
// sibling ("/de" matches "/de" and "/de/x", NOT "/desktop").
function underPrefix(pathname: string, p: string): boolean {
  if (p === "") return true;
  return pathname === p || pathname.startsWith(p + "/");
}

function stripPrefix(pathname: string, p: string): string {
  if (p === "") return pathname;
  return pathname.slice(p.length) || "/";
}

const hostNoPort = (host: string): string => host.toLowerCase().split(":")[0]!;

// INBOUND, URL-pinned only. Returns the locale the URL itself pins (by domain or
// path), or null when the URL is ambiguous (a bare path that is no locale's URL
// → the caller negotiates). This is the non-overridable routing contract.
//
// A bare path on the default origin IS a locale's URL when the default locale is
// unprefixed there: it is the address localeHref gives that locale, the one its
// hreflang link, the sitemap, llms.txt and a static() build's file all publish.
// So it pins the default locale like any prefix pins. It used to negotiate
// instead, which made one URL several pages: a page that exists only in the
// default locale answered 404 to a reader who asked for another language, at the
// very address published for it, and a cache keyed by URL could hand one
// reader's language to the next.
// A bare path is ambiguous only where it has no owner: the default locale is
// prefixed (`prefixDefaultLocale`, or its own `path`) or lives on a domain that
// isn't this host.
export function matchPinnedLocale(
  i18n: I18nConfig,
  host: string,
  pathname: string,
): LocaleMatch | null {
  const h = hostNoPort(host);
  const entries = Object.keys(i18n.locales);

  // Locales whose dedicated domain IS this host. A domain match pins the locale
  // even if its path prefix isn't present (the domain decides).
  const onDomain = entries.filter((name) => i18n.locales[name]!.domain?.toLowerCase() === h);
  if (onDomain.length) {
    const matched = longestUnder(i18n, onDomain, pathname);
    if (matched) return matched;
    // The domain pins its locale; with multiple path-locales sharing the domain,
    // prefer the one with no prefix (the domain's base), else the first declared.
    const base = onDomain.find((name) => effectivePath(i18n, name) === "") ?? onDomain[0]!;
    return { locale: base, pathname, pinned: true };
  }

  // Not a declared domain → the default origin. A path prefix pins its locale;
  // any other path is the unprefixed default locale's, when there is one here.
  const onDefaultOrigin = entries.filter((name) => !i18n.locales[name]!.domain);
  const matched = longestUnder(i18n, onDefaultOrigin, pathname, /* requirePrefix */ true);
  if (matched) return matched;
  const unprefixedDefault =
    onDefaultOrigin.includes(i18n.defaultLocale) && effectivePath(i18n, i18n.defaultLocale) === "";
  return unprefixedDefault ? { locale: i18n.defaultLocale, pathname, pinned: true } : null;
}

// Among `names`, the locale whose effectivePath is the LONGEST prefix of pathname
// (so "/zh/tw" beats "/zh"). With requirePrefix, the empty "" prefix is excluded
// (used on the default origin, where a prefix is tried first and "" is left to
// the caller: only the default locale may own the bare path there).
function longestUnder(
  i18n: I18nConfig,
  names: string[],
  pathname: string,
  requirePrefix = false,
): LocaleMatch | null {
  let best: { locale: string; p: string } | null = null;
  for (const name of names) {
    const p = effectivePath(i18n, name);
    if (requirePrefix && p === "") continue;
    if (!underPrefix(pathname, p)) continue;
    if (!best || p.length > best.p.length) best = { locale: name, p };
  }
  if (!best) return null;
  return { locale: best.locale, pathname: stripPrefix(pathname, best.p), pinned: true };
}

// "fr-CH, fr;q=0.9, en;q=0.8, *;q=0.5" → ["fr-ch","fr","en","*"] by descending q.
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number.parseFloat(q.slice(2)) : 1;
      return { tag: (tag ?? "").trim().toLowerCase(), q: Number.isFinite(weight) ? weight : 0 };
    })
    .filter((x) => x.tag)
    .sort((a, b) => b.q - a.q)
    .map((x) => x.tag);
}

// The ambiguous-case fallback chain: a valid `june-locale` cookie → the best
// Accept-Language match (exact, then primary subtag) → defaultLocale. Returns a
// configured locale NAME (original casing). Pure — the pipeline reads the cookie
// and header off the request and passes them in.
export function negotiateLocale(
  i18n: I18nConfig,
  input: { acceptLanguage?: string | null; cookie?: string | null } = {},
): string {
  // lowercased configured tag → its original-cased name, for case-insensitive match.
  const byLower = new Map<string, string>();
  for (const name of Object.keys(i18n.locales)) byLower.set(name.toLowerCase(), name);

  const cookie = input.cookie?.toLowerCase();
  if (cookie && byLower.has(cookie)) return byLower.get(cookie)!;

  for (const tag of parseAcceptLanguage(input.acceptLanguage)) {
    if (byLower.has(tag)) return byLower.get(tag)!; // exact (e.g. "zh-tw")
    const primary = tag.split("-")[0]!; // "fr-ch" → "fr"
    if (byLower.has(primary)) return byLower.get(primary)!;
    const namePrimaryMatch = [...byLower.keys()].find((k) => k.split("-")[0] === primary);
    if (namePrimaryMatch) return byLower.get(namePrimaryMatch)!;
  }
  return i18n.defaultLocale;
}

// INBOUND, full resolution. Pins from the URL when it can; otherwise takes the
// `override` (a resolveLocale-hook result, already validated by the caller) or
// negotiates. The pathname is only rewritten when a prefix was actually stripped.
export function resolveRequestLocale(
  i18n: I18nConfig,
  input: {
    host: string;
    pathname: string;
    acceptLanguage?: string | null;
    cookie?: string | null;
    override?: string;
  },
): LocaleMatch {
  const pinned = matchPinnedLocale(i18n, input.host, input.pathname);
  if (pinned) return pinned;
  const override = input.override && i18n.locales[input.override] ? input.override : undefined;
  const locale = override ?? negotiateLocale(i18n, input);
  return { locale, pathname: input.pathname, pinned: false };
}

// OUTBOUND. Build a URL for `path` (a route path with NO locale prefix) in
// `locale`: prepend the locale's path prefix, and make it an absolute URL when the
// locale lives on a different domain than `currentHost` (a cross-origin locale
// switcher / hreflang must be absolute). The SAME `locales` table that resolved
// inbound drives this — symmetric.
export function localeHref(
  i18n: I18nConfig,
  path: string,
  locale: string,
  opts: { currentHost?: string; protocol?: string } = {},
): string {
  const loc = i18n.locales[locale];
  if (!loc) return path; // unknown locale: no-op rather than throw

  const prefix = effectivePath(i18n, locale);
  // "/de" + "/about" → "/de/about"; "/de" + "/" → "/de" (no dangling slash).
  const target = path === "/" ? prefix || "/" : `${prefix}${path}`;

  if (loc.domain && loc.domain.toLowerCase() !== opts.currentHost?.toLowerCase()) {
    return `${opts.protocol ?? "https"}://${loc.domain}${target}`;
  }
  return target;
}

// Right-to-left scripts, keyed by primary language subtag (the common set; a
// locale can always override via LocaleConfig.dir). Arabic, Hebrew, Persian,
// Urdu, Pashto, Sindhi, Uyghur, Yiddish, Dhivehi, Central Kurdish (Sorani), Syriac.
const RTL_PRIMARY = new Set([
  "ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ckb", "syr", "nqo",
]);

// Derive writing direction from a BARE language tag (its primary subtag). Used by
// the floor (a single-locale app's `site.lang`) and as localeDir's default.
export function dirForLang(lang: string): "ltr" | "rtl" {
  return RTL_PRIMARY.has(lang.toLowerCase().split("-")[0]!) ? "rtl" : "ltr";
}

// Writing direction for a resolved locale: a LocaleConfig.dir override wins, else
// derive from the tag. Works with or without an i18n config (the floor passes none).
export function localeDir(locale: string, i18n?: I18nConfig): "ltr" | "rtl" {
  return i18n?.locales[locale]?.dir ?? dirForLang(locale);
}

export type LocaleAlternate = { hreflang: string; href: string };

// The rel="alternate" hreflang set for a page: one entry per locale (its URL for
// this route via localeHref) plus `x-default` → the default locale. Drives both
// the document `<head>` and the sitemap. `routePath` is the locale-STRIPPED route
// path (e.g. "/about"); cross-origin locales come back absolute. This is the SEO
// CONTENT surface — note llms.txt / /mcp stay canonical single-language.
//
// `only` narrows the set to the locales a page actually exists in (#406): the
// table says which locales the SITE has, not which ones this page was written
// in, and an hreflang link to a 404 is a broken pair. Names match the table
// case-insensitively, keep the table's order and casing, and a name the table
// doesn't have is ignored. `x-default` points at the default locale, so it is
// kept only when that locale is in the set — never aimed at a missing page.
// Absent → every locale; `false` or an empty list → no links.
export function localeAlternates(
  i18n: I18nConfig,
  routePath: string,
  opts: { currentHost?: string; protocol?: string; only?: false | readonly string[] } = {},
): LocaleAlternate[] {
  if (opts.only === false) return [];
  const only = opts.only && new Set(opts.only.map((l) => l.toLowerCase()));
  const locales = Object.keys(i18n.locales).filter((l) => !only || only.has(l.toLowerCase()));
  const out: LocaleAlternate[] = locales.map((locale) => ({
    hreflang: locale,
    href: localeHref(i18n, routePath, locale, opts),
  }));
  if (!only || locales.includes(i18n.defaultLocale)) {
    out.push({ hreflang: "x-default", href: localeHref(i18n, routePath, i18n.defaultLocale, opts) });
  }
  return out;
}

// The locales among `locales` that live on `host`. A locale with a domain lives
// there. One without lives on the default origin, which is any host that is no
// locale's domain; it is NOT on example.fr just because localeHref has no origin
// to give it there and returns it root-relative. Compared the way localeHref
// compares, so "here" and root-relative agree.
function localesOnHost(i18n: I18nConfig, locales: string[], currentHost?: string): string[] {
  const host = currentHost?.toLowerCase();
  const domainOf = (locale: string) => i18n.locales[locale]!.domain?.toLowerCase();
  const onLocaleDomain = Object.keys(i18n.locales).some((l) => domainOf(l) !== undefined && domainOf(l) === host);
  return locales.filter((l) => (domainOf(l) ? domainOf(l) === host : !onLocaleDomain));
}

// The ONE URL that names a page where only one fits: an llms.txt link, the first
// of a page's sitemap entries. Root-relative on this host, absolute when it has
// to leave it.
//
// That is `routePath` itself for a page that named no locale (`only` absent,
// false, or a list with no name the table has): the bare path, which is the
// unprefixed default locale's own URL or negotiates one, and whatever it
// negotiates exists. A page that narrowed its locales keeps `routePath` only
// when it is the URL of a listed locale on this host. Otherwise that path is a
// locale the page isn't in, or one that pins nothing, so the answer is a listed
// URL instead, by this order:
//   1. on this host, the default locale's, else the first listed locale's;
//   2. on another host, the same choice.
// This host first, because a sitemap <loc> elsewhere is one crawlers ignore, and
// a link elsewhere takes a reader off the site they asked about. One function
// for every surface, so the sitemap and llms.txt can't name different URLs for
// the same page (#412).
//
// "On this host" is localesOnHost's answer.
//
// Every URL this returns for a narrowed page pins a listed locale, the bare path
// included: matchPinnedLocale reads an unprefixed default locale's bare path as
// that locale, so the address published for a page answers every reader.
export function localePageHref(
  i18n: I18nConfig,
  routePath: string,
  opts: { currentHost?: string; protocol?: string; only?: false | readonly string[] } = {},
): string {
  if (!Array.isArray(opts.only)) return routePath;
  const only = new Set(opts.only.map((l) => l.toLowerCase()));
  const listed = Object.keys(i18n.locales).filter((l) => only.has(l.toLowerCase()));
  if (listed.length === 0) return routePath;
  const here = localesOnHost(i18n, listed, opts.currentHost);
  const href = (locale: string) => localeHref(i18n, routePath, locale, opts);
  if (here.some((l) => href(l) === routePath)) return routePath;
  const pick = (from: string[]) => (from.includes(i18n.defaultLocale) ? i18n.defaultLocale : from[0]!);
  return href(pick(here.length ? here : listed));
}

// EVERY URL a page has on this host, one per locale it exists in: the page's
// sitemap entries (#417). A sitemap submits URLs, so a page in three locales is
// three of them, each a <url> of its own with the same hreflang links. Listing
// one and leaving the rest as its alternates submitted a third of the site.
//
// localePageHref's URL comes first where it is an entry (below), so a page that
// has one URL keeps it and the order is stable; then each locale the page exists in (`only`, or every locale
// when it named none), in the table's order, where that locale lives on this
// host. A locale on another domain is that domain's sitemap's to list: a <loc>
// outside the sitemap's host is one crawlers ignore. It is listed here only
// when the page has no URL on this host at all, which is localePageHref's
// fallback. A page with `only: false` asked for no locale links and stays the
// one URL it is.
//
// Every path returned is one the resolver reads back as this page in one
// locale (matchPinnedLocale): it pins a locale and strips back to `routePath`.
// Two paths fail that, and neither is an entry:
//   • A path that pins another page. Beside a locale at "/en", the bare path of
//     the route "/en" is the English home, so that route is listed at "/en/en"
//     and "/de/en".
//   • A bare path no locale owns (every locale has a prefix). It answers on a
//     server, but by negotiating: one URL in several languages, a second
//     canonical for the default locale's page, and outside the hreflang set,
//     since no locale URL links back to it. A sitemap entry is a suggested
//     canonical that must list itself among its alternates, and this path can
//     be neither. It was listed until 0.2.6; a static() build never had a file
//     there.
// A page left with no entry by that (`only: false` is one URL, and it was the
// one dropped) is listed at each locale's URL instead.
//
// One case keeps the unowned bare path: no locale lives on this host at all
// (every locale on its own domain, read from a host that is none of them).
// There it is the page's only URL on this host, so it is the entry. `pinnedOnly`
// refuses even that, for a host that serves files and nothing else: a static()
// build wrote no file at a path that pins no locale.
export function localePageHrefs(
  i18n: I18nConfig,
  routePath: string,
  opts: { currentHost?: string; protocol?: string; only?: false | readonly string[]; pinnedOnly?: boolean } = {},
): string[] {
  const first = localePageHref(i18n, routePath, opts);
  const href = (locale: string) => localeHref(i18n, routePath, locale, opts);
  const here = (locales: string[]) => localesOnHost(i18n, locales, opts.currentHost).map(href);
  const pin = (h: string) => matchPinnedLocale(i18n, opts.currentHost ?? "", h);
  // An absolute URL is on a locale's own domain. A path is this page's when it
  // pins a locale and strips back to routePath.
  const own = (h: string) => !h.startsWith("/") || pin(h)?.pathname === routePath;
  const only = opts.only && new Set(opts.only.map((l) => l.toLowerCase()));
  const listed = Object.keys(i18n.locales).filter((l) => !only || only.has(l.toLowerCase()));
  const hrefs = [...new Set(opts.only === false ? [first] : [first, ...here(listed)])].filter(own);
  if (hrefs.length) return hrefs;
  const each = [...new Set(here(listed.length ? listed : Object.keys(i18n.locales)))].filter(own);
  if (each.length || opts.pinnedOnly) return each;
  // No locale lives on this host, so nothing here pins the page: its bare path,
  // which negotiates. Where locales do live here and the page still has no URL
  // (nested prefixes: its locale URL is another locale's home), the bare path
  // would negotiate into a locale the page may not be in, and it is not listed.
  const lived = localesOnHost(i18n, Object.keys(i18n.locales), opts.currentHost).length > 0;
  return lived || pin(routePath) ? [] : [routePath];
}
