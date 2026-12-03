// The i18n WIRING in the render pipeline: the locale resolution step runs before
// routing, strips the locale prefix so the router matches the bare path, and sets
// ctx.locale — and it's completely inert when no `i18n` is configured. This is the
// dev/worker-shared seam (createPipeline), so testing it here covers both callers.

import { describe, expect, test } from "bun:test";
import React from "react";

import { resolveAgent } from "@junejs/core/config";
import { type I18nConfig } from "@junejs/core/i18n";
import { route } from "@junejs/core/route";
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

  test("an ambiguous path negotiates via Accept-Language, path untouched", async () => {
    const p = makePipeline({ i18n });
    const res = await p.get("http://example.com/thing.json", { "accept-language": "de" });
    expect(await res.json()).toEqual({ locale: "de" });
    expect(p.matchedPath()).toBe("/thing");
  });

  test("the june-locale cookie wins the ambiguous case", async () => {
    const p = makePipeline({ i18n });
    const res = await p.get("http://example.com/thing.json", { cookie: "june-locale=fr" });
    expect(await res.json()).toEqual({ locale: "fr" });
  });

  test("no signal → defaultLocale", async () => {
    const p = makePipeline({ i18n });
    const res = await p.get("http://example.com/thing.json");
    expect(await res.json()).toEqual({ locale: "en" });
  });

  test("resolveLocale hook decides the ambiguous case (and only then)", async () => {
    const calls: string[] = [];
    const withHook: I18nConfig = {
      ...i18n,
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
    expect(html).toContain('rel="alternate" hrefLang="de" href="/de/page"');
    expect(html).toContain('rel="alternate" hrefLang="fr" href="https://example.fr/page"');
    expect(html).toContain('hrefLang="x-default" href="/page"');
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
    return (path: string) => pipeline.fetch(new Request(`https://example.com${path}`));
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
      ["zh-TW", "/zh-tw/local"],
      ["x-default", "/zh-tw/local"],
    ]);
    for (const [, href] of links) expect((await get(href)).status).toBe(200);
    // a fully translated entry keeps the full set
    expect(hreflangs(await (await get("/ja/everywhere")).text())).toHaveLength(5);
  });

  test("a page not written in the default locale gets no x-default", async () => {
    const get = fetcher((locales) => ({ alternates: locales }));
    const links = hreflangs(await (await get("/ja/abroad")).text());
    expect(links).toEqual([
      ["en", "/en/abroad"],
      ["ja", "/ja/abroad"],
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
