// The i18n WIRING in the render pipeline: the locale resolution step runs before
// routing, strips the locale prefix so the router matches the bare path, and sets
// ctx.locale — and it's completely inert when no `i18n` is configured. This is the
// dev/worker-shared seam (createPipeline), so testing it here covers both callers.

import { describe, expect, test } from "bun:test";
import React from "react";

import { resolveAgent } from "@junejs/core/config";
import { type I18nConfig } from "@junejs/core/i18n";
import { route, type LlmsEntry } from "@junejs/core/route";
import { type DocumentConfig } from "@junejs/core/document";

import { createPipeline, type RouteResolver } from "../src/pipeline";
import { createWorker } from "../src/worker";

const docConfig: DocumentConfig = {
  site: { name: "T" },
  speculationRules: null,
  speculationDelivery: "inline",
  viewTransitions: false,
};

const i18n: I18nConfig = {
  defaultLocale: "en",
  locales: {
    en: {},
    de: { path: "/de" },
    fr: { domain: "example.fr" },
  },
};

// A pipeline whose stub resolver records the pathname it was asked to match and
// whose single route echoes ctx.locale back through the .json projection.
function makePipeline(opts: { i18n?: I18nConfig } = {}) {
  let matched: string | undefined;
  const resolve: RouteResolver = async (pathname) => {
    matched = pathname;
    return {
      def: route({ json: (_data, ctx) => ({ locale: ctx.locale ?? null }) }),
      params: {},
      chain: [],
    };
  };
  const pipeline = createPipeline({
    docConfig,
    agent: resolveAgent(undefined),
    i18n: opts.i18n,
    routeList: () => [],
    resolve,
  });
  return {
    matchedPath: () => matched,
    get: (urlStr: string, headers?: Record<string, string>) =>
      pipeline.fetch(new Request(urlStr, { headers })),
  };
}

describe("i18n configured", () => {
  test("a sub-path locale is stripped before routing and set on ctx", async () => {
    const p = makePipeline({ i18n });
    const res = await p.get("http://example.com/de/thing.json");
    expect(await res.json()).toEqual({ locale: "de" });
    expect(p.matchedPath()).toBe("/thing"); // router saw the bare path
  });

  test("a domain locale pins without altering the path", async () => {
    const p = makePipeline({ i18n });
    const res = await p.get("http://example.fr/thing.json");
    expect(await res.json()).toEqual({ locale: "fr" });
    expect(p.matchedPath()).toBe("/thing");
  });

  // `en` is unprefixed, so the bare path is its URL: the address every outbound
  // surface publishes for it. One URL, one language, whoever asks.
  test("a bare path is the unprefixed default locale, whatever the reader asks for", async () => {
    const calls: string[] = [];
    const p = makePipeline({ i18n: { ...i18n, resolveLocale: ({ url }) => (calls.push(url.pathname), "fr") } });
    const asking: Array<Record<string, string> | undefined> = [
      undefined,
      { "accept-language": "de" },
      { cookie: "june-locale=fr" },
      { "accept-language": "fr", cookie: "june-locale=de" },
    ];
    for (const headers of asking) {
      const res = await p.get("http://example.com/thing.json", headers);
      expect(await res.json()).toEqual({ locale: "en" });
      expect(p.matchedPath()).toBe("/thing");
    }
    expect(calls).toEqual([]); // the URL pinned it: the hook has nothing to decide
  });
});

// A bare path that is no locale's URL: the default locale has a prefix too.
describe("i18n configured, a bare path no locale owns", () => {
  const prefixed: I18nConfig = { ...i18n, prefixDefaultLocale: true };

  test("the default locale's prefix pins it like any other", async () => {
    const p = makePipeline({ i18n: prefixed });
    const res = await p.get("http://example.com/en/thing.json", { "accept-language": "de" });
    expect(await res.json()).toEqual({ locale: "en" });
    expect(p.matchedPath()).toBe("/thing");
  });

  test("an ambiguous path negotiates via Accept-Language, path untouched", async () => {
    const p = makePipeline({ i18n: prefixed });
    const res = await p.get("http://example.com/thing.json", { "accept-language": "de" });
    expect(await res.json()).toEqual({ locale: "de" });
    expect(p.matchedPath()).toBe("/thing");
  });

  test("the june-locale cookie wins the ambiguous case", async () => {
    const p = makePipeline({ i18n: prefixed });
    const res = await p.get("http://example.com/thing.json", { cookie: "june-locale=fr" });
    expect(await res.json()).toEqual({ locale: "fr" });
  });

  test("no signal → defaultLocale", async () => {
    const p = makePipeline({ i18n: prefixed });
    const res = await p.get("http://example.com/thing.json");
    expect(await res.json()).toEqual({ locale: "en" });
  });

  test("resolveLocale hook decides the ambiguous case (and only then)", async () => {
    const calls: string[] = [];
    const withHook: I18nConfig = {
      ...prefixed,
      resolveLocale: ({ url }) => {
        calls.push(url.pathname);
        return "fr";
      },
    };
    const p = makePipeline({ i18n: withHook });
    // ambiguous → hook runs, forces fr
    expect(await (await p.get("http://example.com/thing.json")).json()).toEqual({ locale: "fr" });
    // URL pins de → hook must NOT run
    expect(await (await p.get("http://example.com/de/thing.json")).json()).toEqual({
      locale: "de",
    });
    // hook called once, for the ambiguous request only; it sees the RAW request
    // URL (the projection extension isn't stripped until after locale resolution).
    expect(calls).toEqual(["/thing.json"]);
  });
});

describe("built worker (manifest.i18n → createWorker, parity with dev)", () => {
  test("the frozen locales table resolves in the worker too", async () => {
    const worker = createWorker({
      routes: { "/thing": route({ json: (_d, ctx) => ({ locale: ctx.locale ?? null }) }) },
      document: docConfig,
      agent: resolveAgent(undefined),
      i18n,
    });
    // domain locale + sub-path locale both resolve against the same manifest.
    expect(await (await worker.fetch(new Request("http://example.fr/thing.json"))).json()).toEqual({
      locale: "fr",
    });
    expect(
      await (await worker.fetch(new Request("http://example.com/de/thing.json"))).json(),
    ).toEqual({ locale: "de" });
  });
});

describe("i18n absent (off by absence)", () => {
  test("ctx.locale is undefined and the path is never stripped", async () => {
    const p = makePipeline(); // no i18n
    const res = await p.get("http://example.com/de/thing.json");
    expect(await res.json()).toEqual({ locale: null });
    expect(p.matchedPath()).toBe("/de/thing"); // '/de' is just a path segment
  });
});

// Phase 2: the resolved locale drives <html lang>/<html dir>, with a site.lang
// floor for single-locale apps.
describe("document <html lang>/<dir>", () => {
  const viewPipeline = (opts: { i18n?: I18nConfig; siteLang?: string } = {}) => {
    const doc: DocumentConfig = { ...docConfig, site: { name: "T", lang: opts.siteLang } };
    const pipeline = createPipeline({
      docConfig: doc,
      agent: resolveAgent(undefined),
      i18n: opts.i18n,
      routeList: () => [],
      resolve: async () => ({
        def: route({ view: () => React.createElement("p", null, "hi") }),
        params: {},
        chain: [],
      }),
    });
    return (urlStr: string) => pipeline.fetch(new Request(urlStr));
  };

  const rtlI18n: I18nConfig = {
    defaultLocale: "en",
    locales: { en: {}, ar: { path: "/ar" } },
  };

  test("the resolved locale becomes <html lang>", async () => {
    const html = await (await viewPipeline({ i18n })("http://example.com/de/page")).text();
    expect(html).toContain('<html lang="de">'); // LTR → no dir attribute
  });

  test("an RTL locale also sets dir=rtl", async () => {
    const html = await (await viewPipeline({ i18n: rtlI18n })("http://example.com/ar/page")).text();
    expect(html).toContain('<html lang="ar" dir="rtl">');
  });

  test("the site.lang floor sets lang without any i18n", async () => {
    const html = await (await viewPipeline({ siteLang: "ja" })("http://example.com/page")).text();
    expect(html).toContain('<html lang="ja">');
  });

  test("no i18n and no site.lang → the 'en' floor, byte-identical to today", async () => {
    const html = await (await viewPipeline()("http://example.com/page")).text();
    expect(html).toContain('<html lang="en">');
    expect(html).not.toContain("dir=");
  });

  test("i18n view emits hreflang alternates in the head (locale-stripped path)", async () => {
    // https request → cross-origin alternates inherit the scheme. React keeps the
    // typed hrefLang prop's casing (HTML attrs are case-insensitive → crawler-safe).
    const html = await (await viewPipeline({ i18n })("https://example.com/de/page")).text();
    expect(html).toContain('rel="alternate" hrefLang="de" href="https://example.com/de/page"');
    expect(html).toContain('rel="alternate" hrefLang="fr" href="https://example.fr/page"');
    expect(html).toContain('hrefLang="x-default" href="https://example.com/page"');
  });

  test("no i18n → no hreflang", async () => {
    const html = await (await viewPipeline()("http://example.com/page")).text();
    // (the markdown twin's rel="alternate" type="text/markdown" is not hreflang)
    expect(html).not.toContain("hrefLang");
  });
});

// #406: the i18n table lists the SITE's locales. A page that exists in only some
// of them says which (Metadata.alternates), so its head never links to a 404.
describe("hreflang alternates narrowed by the page (Metadata.alternates)", () => {
  // The issue's shape: path-prefixed locales, and a route whose loader 404s for a
  // locale its entry wasn't written in.
  const wide: I18nConfig = {
    defaultLocale: "zh-TW",
    prefixDefaultLocale: true,
    locales: Object.fromEntries(["zh-TW", "zh-HK", "en", "ja"].map((l) => [l, { path: `/${l.toLowerCase()}` }])),
  };
  const entries: Record<string, string[]> = {
    "/local": ["zh-TW"],
    "/abroad": ["en", "ja"],
    "/everywhere": ["zh-TW", "zh-HK", "en", "ja"],
  };
  type Alternates = { alternates?: false | string[] };
  const fetcher = (metadata: Alternates | ((locales: string[]) => Alternates), opts: { loading?: boolean } = {}) => {
    const pipeline = createPipeline({
      docConfig,
      agent: resolveAgent(undefined),
      i18n: wide,
      routeList: () => [],
      resolve: async (pathname) => ({
        def: route({
          load: (ctx): unknown => {
            const locales = entries[pathname];
            if (!locales?.includes(ctx.locale!)) throw new Error("no entry in this locale");
            return { locales };
          },
          view: () => React.createElement("p", null, "hi"),
          metadata:
            typeof metadata === "function" ? (data) => metadata((data as { locales: string[] }).locales) : metadata,
        }),
        params: {},
        chain: [],
        ...(opts.loading ? { loading: () => React.createElement("i", null, "…") } : {}),
      }),
    });
    return (path: string) => pipeline.fetch(new Request(new URL(path, "https://example.com")));
  };
  const hreflangs = (html: string) =>
    [...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1]!, m[2]!] as const);

  test("unset → every locale, as before: links to locales the page doesn't exist in 404", async () => {
    const get = fetcher({});
    const links = hreflangs(await (await get("/zh-tw/local")).text());
    expect(links.map(([l]) => l)).toEqual(["zh-TW", "zh-HK", "en", "ja", "x-default"]);
    const statuses = await Promise.all(links.map(async ([, href]) => (await get(href)).status));
    expect(statuses).toEqual([200, 404, 404, 404, 200]);
  });

  test("an array → only those locales, plus x-default when the default is among them; none 404s", async () => {
    const get = fetcher((locales) => ({ alternates: locales }));
    const links = hreflangs(await (await get("/zh-tw/local")).text());
    expect(links).toEqual([
      ["zh-TW", "https://example.com/zh-tw/local"],
      ["x-default", "https://example.com/zh-tw/local"],
    ]);
    for (const [, href] of links) expect((await get(href)).status).toBe(200);
    // a fully translated entry keeps the full set
    expect(hreflangs(await (await get("/ja/everywhere")).text())).toHaveLength(5);
  });

  test("a page not written in the default locale gets no x-default", async () => {
    const get = fetcher((locales) => ({ alternates: locales }));
    const links = hreflangs(await (await get("/ja/abroad")).text());
    expect(links).toEqual([
      ["en", "https://example.com/en/abroad"],
      ["ja", "https://example.com/ja/abroad"],
    ]);
    for (const [, href] of links) expect((await get(href)).status).toBe(200);
  });

  test("false → no hreflang links", async () => {
    const res = await fetcher({ alternates: false })("/zh-tw/local");
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("hrefLang");
  });

  test("a streamed page (loading.tsx, static metadata) narrows the same way", async () => {
    const get = fetcher({ alternates: ["zh-tw", "EN"] }, { loading: true });
    const html = await (await get("/zh-tw/everywhere")).text();
    expect(hreflangs(html).map(([l]) => l)).toEqual(["zh-TW", "en", "x-default"]);
  });
});

// #412: one `llms` export feeds /sitemap.xml and /llms.txt. Whichever way a route
// names its pages, every URL either file publishes has to answer, for any reader.
describe("llms entries for pages in some locales: sitemap.xml and llms.txt both resolve", () => {
  // The issue's shape: every locale under a path prefix, the default included, so
  // a bare path pins nothing and negotiates.
  const prefixed: I18nConfig = {
    defaultLocale: "zh-TW",
    locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" }, ja: { path: "/ja" } },
  };
  const posts = [
    { slug: "only-in-zh", locales: ["zh-TW"] },
    { slug: "everywhere", locales: ["zh-TW", "en", "ja"] },
  ];
  const site = (llms: () => LlmsEntry[], table = prefixed, written = posts) => {
    const def = route({
      load: (ctx): unknown => {
        const post = written.find((p) => p.slug === ctx.params.slug);
        if (!post?.locales.includes(ctx.locale!)) throw new Error("no entry in this locale");
        return { slug: post.slug, locale: ctx.locale };
      },
      view: () => React.createElement("p", null, "hi"),
      md: (data) => `# ${(data as { slug: string }).slug} in ${(data as { locale: string }).locale}\n`,
      llms,
    });
    const pipeline = createPipeline({
      docConfig,
      agent: resolveAgent(undefined),
      i18n: table,
      routeList: () => ["/[slug]"],
      resolve: async (pathname) => {
        const slug = pathname.slice(1);
        if (!slug || slug.includes("/")) return null;
        const params: Record<string, string> = pathname === "/[slug]" ? {} : { slug };
        return { def, params, chain: [] };
      },
    });
    const get = (path: string, headers?: Record<string, string>) =>
      pipeline.fetch(new Request(`https://example.com${path}`, { headers }));
    const paths = async (file: string, pattern: RegExp) =>
      [...(await (await get(file)).text()).matchAll(pattern)].map((m) => new URL(m[1]!).pathname);
    return {
      get,
      locs: () => paths("/sitemap.xml", /<loc>([^<]+)<\/loc>/g),
      hreflangs: () => paths("/sitemap.xml", /hreflang="[^"]+" href="([^"]+)"/g),
      links: () => paths("/llms.txt", /\]\((https:\/\/example\.com\/[^)]+\.md)\)/g),
    };
  };
  // A reader with no preference, and one whose language a page may not be in.
  const readers = [undefined, { "accept-language": "en" }, { "accept-language": "ja" }];
  const sitemapPaths = ["/zh-tw/only-in-zh", "/zh-tw/everywhere", "/en/everywhere", "/ja/everywhere"];

  const cases: Array<[name: string, llms: () => LlmsEntry[], links: string[]]> = [
    [
      "one entry per page, its locales in `alternates`",
      () => posts.map((p) => ({ path: `/${p.slug}`, alternates: p.locales })),
      ["/zh-tw/only-in-zh.md", "/zh-tw/everywhere.md"],
    ],
    [
      "one entry per locale, each path under its locale's prefix",
      () => posts.flatMap((p) => p.locales.map((l) => ({ path: `${prefixed.locales[l]!.path}/${p.slug}` }))),
      ["/zh-tw/only-in-zh.md", "/zh-tw/everywhere.md", "/en/everywhere.md", "/ja/everywhere.md"],
    ],
  ];

  for (const [name, llms, links] of cases) {
    test(name, async () => {
      const { get, locs, hreflangs, links: llmsLinks } = site(llms);

      // one <url> per locale URL of each page (#417): everything the file names
      expect(await locs()).toEqual(sitemapPaths);
      expect([...new Set(await hreflangs())].sort()).toEqual([...sitemapPaths].sort());
      expect(await llmsLinks()).toEqual(links);

      for (const path of [...sitemapPaths, ...links]) {
        for (const headers of readers) {
          const res = await get(path, headers);
          expect([path, headers?.["accept-language"], res.status]).toEqual([path, headers?.["accept-language"], 200]);
        }
      }
      // the link's locale is the page it reads, whatever the reader asked for
      expect(await (await get(links[0]!, { "accept-language": "en" })).text()).toContain("only-in-zh in zh-TW");
    });
  }

  // A page that named no locales is in all of them. Its bare path still answers
  // here, but as a different page per reader, so the sitemap does not submit it.
  test("a page in every locale: listed at each locale's URL, never at the bare path that negotiates", async () => {
    const { get, locs, hreflangs } = site(() => [{ path: "/everywhere" }]);
    const published = ["/zh-tw/everywhere", "/en/everywhere", "/ja/everywhere"];
    expect(await locs()).toEqual(published);
    // every entry is in the hreflang set the entries share
    expect([...new Set(await hreflangs())].sort()).toEqual([...published].sort());

    const md = async (path: string, headers?: Record<string, string>) => (await get(`${path}.md`, headers)).text();
    for (const path of published) {
      const answers = await Promise.all(readers.map((headers) => md(path, headers)));
      expect([path, new Set(answers).size]).toEqual([path, 1]); // one page, whoever asks
    }
    // the bare path: three pages at one URL
    const bare = await Promise.all(readers.map((headers) => md("/everywhere", headers)));
    expect(bare.map((text) => / in (\S+)/.exec(text)?.[1])).toEqual(["zh-TW", "en", "ja"]);
  });

  // The same promise where the default locale has no prefix. Its URL is the bare
  // path, which used to negotiate: a page only in `en` answered 404 at the very
  // address both files published for it, to a reader who asked for `de`.
  test("an unprefixed default locale: its bare path is a URL that answers every reader", async () => {
    const table: I18nConfig = { defaultLocale: "en", locales: { en: {}, de: { path: "/de" }, ja: { path: "/ja" } } };
    const written = [
      { slug: "only-in-en", locales: ["en"] },
      { slug: "only-in-de", locales: ["de"] },
      { slug: "everywhere", locales: ["en", "de", "ja"] },
    ];
    const { get, locs, hreflangs, links } = site(
      () => written.map((p) => ({ path: `/${p.slug}`, alternates: p.locales })),
      table,
      written,
    );

    const published = ["/only-in-en", "/de/only-in-de", "/everywhere", "/de/everywhere", "/ja/everywhere"];
    expect(await locs()).toEqual(published); // one <url> per locale URL (#417)
    expect([...new Set(await hreflangs())].sort()).toEqual([...published].sort());
    expect(await links()).toEqual(["/only-in-en.md", "/de/only-in-de.md", "/everywhere.md"]);

    const asking: Array<Record<string, string> | undefined> = [
      undefined,
      { "accept-language": "de" },
      { "accept-language": "ja" },
      { cookie: "june-locale=de" },
    ];
    for (const path of [...published, ...(await links())]) {
      for (const headers of asking) {
        const res = await get(path, headers);
        expect([path, headers, res.status]).toEqual([path, headers, 200]);
      }
    }
    // one URL, one language: the bare path is `en` for the reader who prefers `de`
    for (const headers of asking) {
      expect(await (await get("/everywhere.md", headers)).text()).toContain("everywhere in en");
    }
    // and a page that isn't in the default locale has no page at the bare path
    expect((await get("/only-in-de", { "accept-language": "de" })).status).toBe(404);
  });
});

// Social tags see the MATCHED route and the locale's own domain, not the raw URL.
describe("document social tags under i18n", () => {
  const socialPipeline = () => {
    const doc: DocumentConfig = {
      ...docConfig,
      site: { name: "T", url: "https://example.com" },
    };
    const pipeline = createPipeline({
      docConfig: doc,
      agent: resolveAgent(undefined),
      i18n,
      routeList: () => [],
      resolve: async () => ({
        def: route({ view: () => React.createElement("p", null, "hi") }),
        params: {},
        chain: [],
      }),
    });
    return async (urlStr: string) => (await pipeline.fetch(new Request(urlStr))).text();
  };

  test("a locale-prefixed home (/de) and the /index alias are home: WebSite JSON-LD", async () => {
    const get = socialPipeline();
    expect(await get("https://example.com/de")).toContain(`"@type":"WebSite"`);
    expect(await get("https://example.com/index")).toContain(`"@type":"WebSite"`);
    // a non-home page carries no WebSite node — its JSON-LD is only its breadcrumb trail
    const page = await get("https://example.com/de/page");
    expect(page).not.toContain(`"@type":"WebSite"`);
    expect(page).toContain(`"@type":"BreadcrumbList"`);
  });

  test("a locale page's breadcrumb starts at the locale's home, on the locale's domain", async () => {
    const get = socialPipeline();
    const crumbs = (html: string) =>
      JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]!)["@graph"][0].itemListElement.map(
        (i: { item: string }) => i.item,
      );
    expect(crumbs(await get("https://example.com/de/page"))).toEqual([
      "https://example.com/de",
      "https://example.com/de/page",
    ]);
    // a locale on its own domain (fr → example.fr) has no path prefix: its home is "/"
    expect(crumbs(await get("https://example.fr/page"))).toEqual(["https://example.fr/", "https://example.fr/page"]);
  });

  test("the home JSON-LD's inLanguage is the resolved locale, not the site default", async () => {
    const get = socialPipeline();
    expect(await get("https://example.com/de")).toContain(`"inLanguage":"de"`);
    expect(await get("https://example.com/")).toContain(`"inLanguage":"en"`);
  });

  test("a locale's own domain is its public origin, over site.url", async () => {
    const get = socialPipeline();
    expect(await get("https://example.fr/page")).toContain(`rel="canonical" href="https://example.fr/page"`);
    // A path locale on the default origin keeps site.url.
    expect(await get("https://example.com/de/page")).toContain(`rel="canonical" href="https://example.com/de/page"`);
  });
});

describe("negotiated page responses (#423)", () => {
  const pipeline = createPipeline({
    docConfig,
    agent: resolveAgent(undefined),
    i18n: { ...i18n, prefixDefaultLocale: true },
    routeList: () => [],
    resolve: async (path) => path === "/missing" ? null : {
      def: route<unknown>({
        metadata: path === "/custom" ? { canonical: "/preferred" } :
          path === "/hidden" ? { robots: "noindex" } : undefined,
        load: (ctx) => {
          if (path === "/only-en" && ctx.locale !== "en") throw new Error("untranslated");
          return { locale: ctx.locale };
        },
        view: () => React.createElement("p", null, "hi"),
      }),
      loading: path === "/stream" ? () => null : undefined,
      params: {},
      chain: [],
    },
  });
  const get = (path: string, headers: Record<string, string> = { "accept-language": "de" }) =>
    pipeline.fetch(new Request("http://example.com" + path, { headers }));

  test("negotiation guards pages, streams, projections and localized errors against cache reuse", async () => {
    for (const path of ["/thing", "/thing.md", "/thing.json", "/stream", "/only-en", "/missing"]) {
      const res = await get(path);
      expect(res.status).toBe(["/only-en", "/missing"].includes(path) ? 404 : 200);
      expect(res.headers.get("vary")?.split(/, */).sort()).toEqual(["accept", "accept-language", "cookie"]);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      await res.text();
    }
    const pinned = await get("/de/thing.json");
    expect(pinned.headers.get("vary")).toBe("accept");
    expect(pinned.headers.get("cache-control")).toBeNull();
  });

  test("HTML, streams and twins identify the selected locale without redirecting", async () => {
    for (const path of ["/thing", "/stream", "/"]) {
      const url = "http://example.com/de" + (path === "/" ? "" : path);
      const html = await (await get(path + "?q=1")).text();
      expect(html).toContain(`rel="canonical" href="${url}"`);
      const stem = path === "/" ? "/index" : path;
      for (const suffix of [".md", ".json"]) {
        const res = await get(stem + suffix);
        expect(res.headers.get("link")).toContain(`<${url}>; rel="canonical"`);
        if (suffix === ".md") expect(await res.text()).toContain(`canonical: "${url}"`);
      }
    }
  });

  test("nested prefixes cannot redirect the canonical to another locale's home", async () => {
    const app = createPipeline({
      docConfig,
      agent: resolveAgent(undefined),
      i18n: { defaultLocale: "en", locales: { en: { path: "/en" }, de: { path: "/en/x" } } },
      routeList: () => [],
      resolve: async () => ({ def: route({ view: () => "page", json: (_, ctx) => ctx.locale }), params: {}, chain: [] }),
    });
    for (const [lang, path] of [["en", "/x"], ["de", "/en/x/x"]] as const) {
      const request = (suffix: string) => app.fetch(new Request("https://example.com/x" + suffix, {
        headers: { "accept-language": lang },
      }));
      const canonical = "https://example.com" + path;
      expect(await (await request("")).text()).toContain(`rel="canonical" href="${canonical}"`);
      expect(await (await request(".md")).text()).toContain(`canonical: "${canonical}"`);
      const json = await request(".json");
      expect(json.headers.get("link")).toContain(`<${canonical}>; rel="canonical"`);
      expect(await json.json()).toBe(lang);
    }
  });

  test("cookie-selected domains, Accept negotiation and author metadata", async () => {
    const headers = { cookie: "june-locale=fr", "accept-language": "de" };
    const url = "http://example.fr/thing";
    expect(await (await get("/thing", headers)).text()).toContain(`rel="canonical" href="${url}"`);
    const md = await get("/thing", { ...headers, accept: "text/markdown" });
    expect(await md.text()).toContain(`canonical: "${url}"`);
    expect((await get("/custom.json")).headers.get("link")).toContain("<http://example.com/preferred>");
    expect((await get("/hidden.md")).headers.get("link")).toBeNull();
  });

  test("the worker uses the public base path once on both local and dedicated locale origins", async () => {
    const worker = createWorker({
      routes: { "/thing": route({ json: (_data, ctx) => ({ locale: ctx.locale }) }) },
      document: { ...docConfig, site: { name: "T", url: "https://app.example" }, basePath: "/base" },
      agent: resolveAgent(undefined),
      i18n: { ...i18n, prefixDefaultLocale: true },
    });
    for (const [lang, canonical] of [
      ["de", "https://app.example/base/de/thing"],
      ["fr", "https://example.fr/base/thing"],
    ] as const) {
      const headers = { "accept-language": lang };
      const res = await worker.fetch(new Request("https://preview.example/thing.json", { headers }));
      expect(res.status).toBe(200);
      expect(res.headers.get("link")).toContain(`<${canonical}>; rel="canonical"`);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
  });

  test("disabled projections vary while resource and API responses keep their own headers", async () => {
    const app = createPipeline({
      docConfig,
      agent: resolveAgent(undefined),
      i18n: { ...i18n, prefixDefaultLocale: true },
      routeList: () => [],
      resolve: async (path) => {
        if (path === "/raw") return {
          params: {},
          handler: () => new Response("raw", { headers: { vary: "origin", "cache-control": "public" } }),
        };
        if (path === "/page") return {
          params: {},
          chain: [],
          def: route({ view: () => "page", md: false, json: false }),
        };
        return null;
      },
    });
    const fetchPath = (path: string) => app.fetch(new Request("https://example.com" + path));
    for (const path of ["/page.md", "/page.json"]) {
      const miss = await fetchPath(path);
      expect(miss.status).toBe(404);
      expect(miss.headers.get("vary")).toContain("accept-language");
      expect(miss.headers.get("cache-control")).toBe("private, no-store");
    }
    const raw = await fetchPath("/raw");
    expect(raw.headers.get("vary")).toBe("origin");
    expect(raw.headers.get("cache-control")).toBe("public");
    const api = await fetchPath("/api/missing");
    expect(api.status).toBe(404);
    expect(api.headers.get("vary") ?? "").not.toContain("accept-language");
  });
});
