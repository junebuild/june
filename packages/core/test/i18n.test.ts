// The pure host-resolution layer: inbound resolve (domain / path / subdomain /
// mixed / the default locale's bare path), the negotiation chain for a path
// that is no locale's URL, and outbound localeHref. These
// functions are the single source of truth for both dev and the built worker, so
// they carry the real coverage for i18n routing.

import { describe, expect, test } from "bun:test";

import {
  dirForLang,
  type I18nConfig,
  localeAlternates,
  localeDir,
  localeHref,
  localePageHref,
  localePageHrefs,
  matchPinnedLocale,
  negotiateLocale,
  parseAcceptLanguage,
  resolveRequestLocale,
} from "../src/i18n";

// The canonical mixed config from docs/i18n.md — one table, every URL shape.
const i18n: I18nConfig = {
  defaultLocale: "en",
  prefixDefaultLocale: false,
  locales: {
    en: {}, // default origin, unprefixed "/"
    de: { path: "/de" }, // sub-path
    fr: { domain: "example.fr" }, // dedicated domain
    ja: { domain: "ja.example.com" }, // subdomain
    "zh-TW": { domain: "example.com.tw", path: "/tw" }, // mixed
  },
};

describe("matchPinnedLocale — URL pins the locale", () => {
  test("sub-path on the default origin strips its prefix", () => {
    expect(matchPinnedLocale(i18n, "example.com", "/de/about")).toEqual({
      locale: "de",
      pathname: "/about",
      pinned: true,
    });
  });

  test("sub-path root collapses to '/'", () => {
    expect(matchPinnedLocale(i18n, "example.com", "/de")).toEqual({
      locale: "de",
      pathname: "/",
      pinned: true,
    });
  });

  test("dedicated domain pins the locale, pathname untouched", () => {
    expect(matchPinnedLocale(i18n, "example.fr", "/about")).toEqual({
      locale: "fr",
      pathname: "/about",
      pinned: true,
    });
  });

  test("subdomain pins the locale", () => {
    expect(matchPinnedLocale(i18n, "ja.example.com", "/posts/x")).toEqual({
      locale: "ja",
      pathname: "/posts/x",
      pinned: true,
    });
  });

  test("mixed (domain + path) strips the path on its domain", () => {
    expect(matchPinnedLocale(i18n, "example.com.tw", "/tw/about")).toEqual({
      locale: "zh-TW",
      pathname: "/about",
      pinned: true,
    });
  });

  test("mixed domain without its path still pins via the domain", () => {
    // The domain decides; an absent path prefix just means nothing to strip.
    expect(matchPinnedLocale(i18n, "example.com.tw", "/about")).toEqual({
      locale: "zh-TW",
      pathname: "/about",
      pinned: true,
    });
  });

  test("host is case-insensitive and port is ignored (dev)", () => {
    expect(matchPinnedLocale(i18n, "Example.FR:3000", "/x")?.locale).toBe("fr");
  });

  // The bare path is the address localeHref gives an unprefixed default locale,
  // so it has to resolve to that locale: one URL, one page.
  test("a bare path on the default origin is the unprefixed default locale's URL", () => {
    for (const pathname of ["/about", "/"]) {
      expect(matchPinnedLocale(i18n, "example.com", pathname)).toEqual({ locale: "en", pathname, pinned: true });
      expect(localeHref(i18n, pathname, "en", { currentHost: "example.com" })).toBe(pathname);
    }
  });

  test("a prefix only matches on a segment boundary (no '/desktop' for '/de')", () => {
    expect(matchPinnedLocale(i18n, "example.com", "/desktop")).toEqual({
      locale: "en",
      pathname: "/desktop", // the default locale's page, nothing stripped
      pinned: true,
    });
  });

  test("a bare path is ambiguous where the default locale doesn't own it → null", () => {
    // its own `path`: every locale is under a prefix
    const prefixed: I18nConfig = { defaultLocale: "en", locales: { en: { path: "/en" }, de: { path: "/de" } } };
    expect(matchPinnedLocale(prefixed, "example.com", "/about")).toBeNull();
    expect(matchPinnedLocale(prefixed, "example.com", "/")).toBeNull();
    expect(matchPinnedLocale(prefixed, "example.com", "/english")).toBeNull(); // not "/en"'s
    // a domain of its own: the default origin is some other host
    const abroad: I18nConfig = { defaultLocale: "en", locales: { en: { domain: "example.com" }, de: { path: "/de" } } };
    expect(matchPinnedLocale(abroad, "preview.example.dev", "/about")).toBeNull();
    expect(matchPinnedLocale(abroad, "example.com", "/about")?.locale).toBe("en"); // on its domain it is pinned
  });

  test("longest prefix wins when paths nest", () => {
    const nested: I18nConfig = {
      defaultLocale: "en",
      locales: { en: {}, zh: { path: "/zh" }, "zh-TW": { path: "/zh/tw" } },
    };
    expect(matchPinnedLocale(nested, "example.com", "/zh/tw/x")).toEqual({
      locale: "zh-TW",
      pathname: "/x",
      pinned: true,
    });
    expect(matchPinnedLocale(nested, "example.com", "/zh/x")?.locale).toBe("zh");
  });

  test("prefixDefaultLocale pins '/en' to the default and leaves bare paths ambiguous", () => {
    const pref: I18nConfig = {
      defaultLocale: "en",
      prefixDefaultLocale: true,
      locales: { en: {}, de: { path: "/de" } },
    };
    expect(matchPinnedLocale(pref, "example.com", "/en/about")).toEqual({
      locale: "en",
      pathname: "/about",
      pinned: true,
    });
    expect(matchPinnedLocale(pref, "example.com", "/about")).toBeNull();
  });
});

describe("parseAcceptLanguage", () => {
  test("orders tags by descending q and lowercases", () => {
    expect(parseAcceptLanguage("fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7, *;q=0.5")).toEqual([
      "fr-ch",
      "fr",
      "en",
      "de",
      "*",
    ]);
  });

  test("empty / missing header → []", () => {
    expect(parseAcceptLanguage(undefined)).toEqual([]);
    expect(parseAcceptLanguage("")).toEqual([]);
  });
});

describe("negotiateLocale — the ambiguous-case chain", () => {
  test("a valid cookie wins (case-insensitive)", () => {
    expect(negotiateLocale(i18n, { cookie: "zh-tw", acceptLanguage: "de" })).toBe("zh-TW");
  });

  test("an unconfigured cookie is ignored, falls to Accept-Language", () => {
    expect(negotiateLocale(i18n, { cookie: "xx", acceptLanguage: "de,en" })).toBe("de");
  });

  test("primary-subtag match (de-AT → de)", () => {
    expect(negotiateLocale(i18n, { acceptLanguage: "de-AT;q=1, en;q=0.5" })).toBe("de");
  });

  test("matches a configured region tag via its primary subtag (zh → zh-TW)", () => {
    expect(negotiateLocale(i18n, { acceptLanguage: "zh" })).toBe("zh-TW");
  });

  test("no signal → defaultLocale", () => {
    expect(negotiateLocale(i18n, {})).toBe("en");
    expect(negotiateLocale(i18n, { acceptLanguage: "xx,yy" })).toBe("en");
  });
});

describe("resolveRequestLocale — pinned else negotiated", () => {
  test("URL pin beats negotiation signals", () => {
    expect(
      resolveRequestLocale(i18n, { host: "example.fr", pathname: "/x", cookie: "de" }),
    ).toEqual({ locale: "fr", pathname: "/x", pinned: true });
  });

  test("the unprefixed default locale's bare path beats them too, the override included", () => {
    expect(
      resolveRequestLocale(i18n, {
        host: "example.com",
        pathname: "/about",
        acceptLanguage: "de",
        cookie: "de",
        override: "ja",
      }),
    ).toEqual({ locale: "en", pathname: "/about", pinned: true });
  });

  // Where the bare path is no locale's URL: the default locale has a prefix.
  const prefixed: I18nConfig = { ...i18n, prefixDefaultLocale: true };

  test("ambiguous → negotiation, pathname preserved", () => {
    expect(
      resolveRequestLocale(prefixed, { host: "example.com", pathname: "/about", acceptLanguage: "de" }),
    ).toEqual({ locale: "de", pathname: "/about", pinned: false });
  });

  test("a valid override (resolveLocale hook) wins over negotiation", () => {
    expect(
      resolveRequestLocale(prefixed, {
        host: "example.com",
        pathname: "/",
        acceptLanguage: "de",
        override: "ja",
      }),
    ).toEqual({ locale: "ja", pathname: "/", pinned: false });
  });

  test("an invalid override is ignored", () => {
    expect(
      resolveRequestLocale(prefixed, { host: "example.com", pathname: "/", override: "xx" }).locale,
    ).toBe("en");
  });
});

describe("localeAlternates — hreflang set", () => {
  test("one entry per locale plus x-default, cross-origin absolute", () => {
    const alts = localeAlternates(i18n, "/about", { currentHost: "example.com" });
    expect(alts).toEqual([
      { hreflang: "en", href: "/about" },
      { hreflang: "de", href: "/de/about" },
      { hreflang: "fr", href: "https://example.fr/about" },
      { hreflang: "ja", href: "https://ja.example.com/about" },
      { hreflang: "zh-TW", href: "https://example.com.tw/tw/about" },
      { hreflang: "x-default", href: "/about" }, // → defaultLocale (en)
    ]);
  });

  test("from a non-default current host, the home host turns relative", () => {
    const alts = localeAlternates(i18n, "/x", { currentHost: "example.fr" });
    expect(alts.find((a) => a.hreflang === "fr")!.href).toBe("/x"); // same origin now
    expect(alts.find((a) => a.hreflang === "en")!.href).toBe("/x"); // en has no domain → relative
  });

  // #406: the table lists the site's locales, not the ones a page was written in.
  describe("`only`: the locales the page exists in", () => {
    const set = (only: false | string[]) =>
      localeAlternates(i18n, "/about", { currentHost: "example.com", only }).map((a) => a.hreflang);

    test("only the named locales, in the table's order; x-default rides with the default locale", () => {
      expect(localeAlternates(i18n, "/about", { currentHost: "example.com", only: ["fr", "en"] })).toEqual([
        { hreflang: "en", href: "/about" },
        { hreflang: "fr", href: "https://example.fr/about" },
        { hreflang: "x-default", href: "/about" },
      ]);
    });

    test("without the default locale there is no x-default: it would point at a missing page", () => {
      expect(set(["de", "ja"])).toEqual(["de", "ja"]);
    });

    test("names match case-insensitively and come back in the table's casing", () => {
      expect(set(["zh-tw", "EN"])).toEqual(["en", "zh-TW", "x-default"]);
    });

    test("a name the table doesn't have is ignored, never invented", () => {
      expect(set(["en", "ko"])).toEqual(["en", "x-default"]);
      expect(set(["ko"])).toEqual([]);
    });

    test("false or an empty list → no links at all", () => {
      expect(set(false)).toEqual([]);
      expect(set([])).toEqual([]);
    });
  });
});

// The one URL for a page, shared by the sitemap <loc> and llms.txt links (#412).
describe("localePageHref: the URL that names a page", () => {
  const at = (only?: false | string[], currentHost = "example.com") =>
    localePageHref(i18n, "/about", { currentHost, only });

  test("a page in every locale keeps its route path", () => {
    expect(at()).toBe("/about");
    expect(at(false)).toBe("/about"); // no hreflang links, but the page is where it was
    expect(at([])).toBe("/about");
  });

  test("a narrowed page keeps its route path when that is a URL it listed", () => {
    expect(at(["en", "de"])).toBe("/about"); // en is unprefixed here
    expect(at(["fr"], "example.fr")).toBe("/about"); // fr's own domain
  });

  test("otherwise a listed URL on this host, before one on another", () => {
    expect(at(["de"])).toBe("/de/about");
    expect(at(["fr", "de"])).toBe("/de/about"); // not example.fr, though fr is listed first
    expect(at(["zh-TW", "fr"], "example.com.tw")).toBe("/tw/about"); // zh-TW's own domain, under its prefix
  });

  test("with nothing listed on this host: the default locale's URL, else the first listed", () => {
    expect(at(["ja", "fr"])).toBe("https://example.fr/about"); // no default listed; table order: fr before ja
    expect(at(["zh-TW", "ja"], "example.fr")).toBe("https://ja.example.com/about");
  });

  test("a locale without a domain lives on the default origin, not on a locale's domain", () => {
    // On example.fr, `de` comes back root-relative (localeHref has no origin to
    // give it), but https://example.fr/de/about is not its page.
    const table: I18nConfig = {
      defaultLocale: "en",
      locales: { en: {}, fr: { domain: "example.fr" }, ja: { domain: "ja.example.com" }, de: { path: "/de" } },
    };
    const href = (only: string[], currentHost: string) => localePageHref(table, "/about", { currentHost, only });
    expect(href(["ja", "de"], "example.fr")).toBe("https://ja.example.com/about");
    expect(href(["ja", "de"], "example.com")).toBe("/de/about"); // on the default origin it is here
    expect(href(["fr", "de"], "example.fr")).toBe("/about"); // fr's own page, on its own domain
  });

  test("every locale under a prefix: the default locale's URL, never the bare path", () => {
    const prefixed: I18nConfig = {
      defaultLocale: "zh-TW",
      locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" }, ja: { path: "/ja" } },
    };
    const href = (only?: string[]) => localePageHref(prefixed, "/post", { currentHost: "example.com", only });
    expect(href(["zh-TW"])).toBe("/zh-tw/post");
    expect(href(["zh-TW", "en", "ja"])).toBe("/zh-tw/post");
    expect(href(["en", "ja"])).toBe("/en/post");
    expect(href()).toBe("/post"); // unset: the path that negotiates, as before
    expect(localePageHref(prefixed, "/", { only: ["ja"] })).toBe("/ja"); // a locale home
  });
});

// Every URL a page has on this host: its sitemap entries (#417).
describe("localePageHrefs: the URLs a sitemap submits for a page", () => {
  const at = (only?: false | string[], currentHost = "example.com") =>
    localePageHrefs(i18n, "/about", { currentHost, only });

  test("one per locale the page exists in, on this host; localePageHref's first", () => {
    expect(at()).toEqual(["/about", "/de/about"]); // fr, ja, zh-TW live on their own domains
    expect(at(["de", "en"])).toEqual(["/about", "/de/about"]);
    expect(at(["de", "fr"])).toEqual(["/de/about"]);
    expect(at()[0]).toBe(localePageHref(i18n, "/about", { currentHost: "example.com" }));
  });

  test("on a locale's own domain, only that domain's locales", () => {
    expect(at(undefined, "example.fr")).toEqual(["/about"]);
    expect(at(undefined, "example.com.tw")).toEqual(["/about", "/tw/about"]); // the bare path, and zh-TW's own
    expect(at(["zh-TW", "fr"], "example.com.tw")).toEqual(["/tw/about"]);
  });

  test("with no URL on this host, the one localePageHref falls back to", () => {
    expect(at(["ja", "fr"])).toEqual(["https://example.fr/about"]);
  });

  test("no locale links asked for, or no name the table has: the page's own path", () => {
    expect(at(false)).toEqual(["/about"]);
    expect(at([])).toEqual(["/about"]);
    expect(at(["ko"])).toEqual(["/about"]);
  });

  // A bare path no locale owns negotiates: several languages at one URL, which
  // no locale URL links back to. It is not an entry, on a server either.
  test("every locale under a prefix: each locale's URL, and never the bare path", () => {
    const prefixed: I18nConfig = {
      defaultLocale: "zh-TW",
      locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" }, ja: { path: "/ja" } },
    };
    const hrefs = (only?: false | string[]) => localePageHrefs(prefixed, "/post", { currentHost: "example.com", only });
    expect(matchPinnedLocale(prefixed, "example.com", "/post")).toBeNull();
    expect(hrefs(["zh-TW", "en", "ja"])).toEqual(["/zh-tw/post", "/en/post", "/ja/post"]);
    expect(hrefs(["ja", "en"])).toEqual(["/en/post", "/ja/post"]);
    expect(hrefs()).toEqual(["/zh-tw/post", "/en/post", "/ja/post"]);
    expect(hrefs(false)).toEqual(["/zh-tw/post", "/en/post", "/ja/post"]); // its one URL was the bare path
    expect(localePageHrefs(prefixed, "/", { only: ["ja", "en"] })).toEqual(["/en", "/ja"]); // locale homes
    // every entry pins one locale and strips back to the page
    for (const h of hrefs()) expect(matchPinnedLocale(prefixed, "example.com", h)?.pathname).toBe("/post");
    // the same under prefixDefaultLocale, and where the default locale is on another domain
    const implicit: I18nConfig = { defaultLocale: "en", prefixDefaultLocale: true, locales: { en: {}, de: { path: "/de" } } };
    expect(localePageHrefs(implicit, "/post", { currentHost: "example.com" })).toEqual(["/en/post", "/de/post"]);
    const abroad: I18nConfig = { defaultLocale: "en", locales: { en: { domain: "example.com" }, de: { path: "/de" } } };
    expect(localePageHrefs(abroad, "/post", { currentHost: "preview.example.dev" })).toEqual(["/de/post"]);
  });

  // Every locale on its own domain, read from a host that is none of them: no
  // locale URL of the page is on this host, so the bare path is all it has here.
  test("the unowned bare path stays where it is the page's only URL on this host", () => {
    const domains: I18nConfig = {
      defaultLocale: "en",
      locales: { en: { domain: "example.com" }, de: { domain: "example.de" } },
    };
    const hrefs = (currentHost: string, more: { only?: false; pinnedOnly?: boolean } = {}) =>
      localePageHrefs(domains, "/post", { currentHost, ...more });
    expect(hrefs("preview.example.dev")).toEqual(["/post"]);
    expect(hrefs("preview.example.dev", { only: false })).toEqual(["/post"]);
    expect(hrefs("preview.example.dev", { pinnedOnly: true })).toEqual([]); // no file there, no entry
    expect(hrefs("example.de")).toEqual(["/post"]); // on a locale's domain the bare path is that locale's
  });

  // Nested prefixes: with `de` at "/en/x", the English URL of the page "/x" is
  // the German home, so the page has no URL of its own. Locales do live on this
  // host, so its bare path is not its one URL here: it negotiates, and would
  // answer 404 to a reader negotiated into `de`.
  test("a page whose locale URLs are all another page's is not listed at the bare path", () => {
    const nested: I18nConfig = { defaultLocale: "en", locales: { en: { path: "/en" }, de: { path: "/en/x" } } };
    expect(matchPinnedLocale(nested, "example.com", "/en/x")).toEqual({ locale: "de", pathname: "/", pinned: true });
    expect(matchPinnedLocale(nested, "example.com", "/x")).toBeNull();
    expect(localePageHrefs(nested, "/x", { currentHost: "example.com", only: ["en"] })).toEqual([]);
    expect(localePageHrefs(nested, "/x", { currentHost: "example.com", only: ["en"], pinnedOnly: true })).toEqual([]);
    // the page in both locales keeps the URL that is its own
    expect(localePageHrefs(nested, "/x", { currentHost: "example.com" })).toEqual(["/en/x/x"]);
  });

  // The route "/en" beside a locale at "/en": its bare path is the English home.
  test("a path the resolver reads as another page is never this page's URL", () => {
    const prefixed: I18nConfig = {
      defaultLocale: "zh-TW",
      locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" }, ja: { path: "/ja" } },
    };
    const hrefs = (only?: false | string[], pinnedOnly?: boolean) =>
      localePageHrefs(prefixed, "/en", { currentHost: "example.com", only, pinnedOnly });
    expect(matchPinnedLocale(prefixed, "example.com", "/en")).toEqual({ locale: "en", pathname: "/", pinned: true });
    expect(hrefs()).toEqual(["/zh-tw/en", "/en/en", "/ja/en"]); // no "/en": that is the home
    expect(hrefs(undefined, true)).toEqual(["/zh-tw/en", "/en/en", "/ja/en"]);
    expect(hrefs(["ja"])).toEqual(["/ja/en"]);
    expect(hrefs(false)).toEqual(["/zh-tw/en", "/en/en", "/ja/en"]); // its one URL was the home's
    // every path returned strips back to the route
    for (const h of hrefs()) expect(matchPinnedLocale(prefixed, "example.com", h)?.pathname).toBe("/en");
  });

  // A static() build writes a page at its locale URLs and nowhere else. Where a
  // locale lives on the host, pinnedOnly and a server list the same URLs.
  test("pinnedOnly: a path that pins no locale is left out; the page stays listed where its files are", () => {
    const prefixed: I18nConfig = {
      defaultLocale: "zh-TW",
      locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" }, ja: { path: "/ja" } },
    };
    const hrefs = (only?: false | string[]) =>
      localePageHrefs(prefixed, "/post", { currentHost: "example.com", only, pinnedOnly: true });
    expect(hrefs()).toEqual(["/zh-tw/post", "/en/post", "/ja/post"]); // no bare "/post"
    expect(hrefs(["ja", "en"])).toEqual(["/en/post", "/ja/post"]); // already locale URLs
    expect(hrefs(false)).toEqual(["/zh-tw/post", "/en/post", "/ja/post"]); // not dropped: its files
    // an unprefixed default locale owns the bare path: nothing to leave out
    expect(localePageHrefs(i18n, "/about", { currentHost: "example.com", pinnedOnly: true })).toEqual([
      "/about",
      "/de/about",
    ]);
    expect(localePageHrefs(i18n, "/about", { currentHost: "example.com", only: false, pinnedOnly: true })).toEqual([
      "/about",
    ]);
  });
});

describe("writing direction", () => {
  test("dirForLang derives RTL from the primary subtag", () => {
    expect(dirForLang("ar")).toBe("rtl");
    expect(dirForLang("he-IL")).toBe("rtl");
    expect(dirForLang("FA")).toBe("rtl"); // case-insensitive
    expect(dirForLang("en")).toBe("ltr");
    expect(dirForLang("zh-TW")).toBe("ltr");
  });

  test("localeDir prefers a LocaleConfig.dir override", () => {
    const cfg: I18nConfig = {
      defaultLocale: "en",
      locales: { en: {}, ar: { path: "/ar" }, ku: { path: "/ku", dir: "rtl" } },
    };
    expect(localeDir("ar", cfg)).toBe("rtl"); // derived
    expect(localeDir("ku", cfg)).toBe("rtl"); // explicit override (ku isn't in the builtin set)
    expect(localeDir("en", cfg)).toBe("ltr");
    expect(localeDir("ar")).toBe("rtl"); // works without an i18n config (the floor)
  });
});

describe("localeHref — outbound, symmetric with the table", () => {
  test("default locale is unprefixed", () => {
    expect(localeHref(i18n, "/about", "en")).toBe("/about");
  });

  test("sub-path locale prepends its prefix", () => {
    expect(localeHref(i18n, "/about", "de")).toBe("/de/about");
    expect(localeHref(i18n, "/", "de")).toBe("/de");
  });

  test("cross-domain locale produces an absolute URL", () => {
    expect(localeHref(i18n, "/about", "fr", { currentHost: "example.com" })).toBe(
      "https://example.fr/about",
    );
  });

  test("same-domain stays relative (no needless absolute)", () => {
    expect(localeHref(i18n, "/about", "fr", { currentHost: "example.fr" })).toBe("/about");
  });

  test("mixed locale gets domain + path", () => {
    expect(localeHref(i18n, "/about", "zh-TW", { currentHost: "example.com" })).toBe(
      "https://example.com.tw/tw/about",
    );
  });

  test("protocol override (dev)", () => {
    expect(
      localeHref(i18n, "/x", "ja", { currentHost: "example.com", protocol: "http" }),
    ).toBe("http://ja.example.com/x");
  });

  test("unknown locale is a no-op", () => {
    expect(localeHref(i18n, "/about", "xx")).toBe("/about");
  });

  test("prefixDefaultLocale prefixes the default too", () => {
    const pref: I18nConfig = {
      defaultLocale: "en",
      prefixDefaultLocale: true,
      locales: { en: {}, de: { path: "/de" } },
    };
    expect(localeHref(pref, "/about", "en")).toBe("/en/about");
  });
});
