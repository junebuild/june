// collectLlmsLinks — each route's `llms` export → /llms.txt links. A fake resolver
// hands back route definitions by pathname, so every rule is exercised in isolation.
import { describe, expect, test } from "bun:test";

import type { I18nConfig } from "@junejs/core/i18n";
import { route, type BrandedRoute, type LlmsEntry } from "@junejs/core/route";
import { collectLlmsLinks, collectSitemapPages } from "../src/llms-links";
import type { RouteResolver } from "../src/pipeline";

const ORIGIN = "https://site.test";
const resolverOf = (defs: Record<string, BrandedRoute>): RouteResolver => async (p) =>
  defs[p] ? { def: defs[p]!, params: {}, chain: [] } : null;
const view = () => null;

// Every locale under a path prefix, the default included (#412's shape), and one
// with an unprefixed default plus a locale on its own domain.
const prefixedAll: I18nConfig = {
  defaultLocale: "zh-TW",
  locales: { "zh-TW": { path: "/zh-tw" }, en: { path: "/en" }, ja: { path: "/ja" } },
};
const mixed: I18nConfig = {
  defaultLocale: "en",
  locales: { en: {}, de: { path: "/de" }, fr: { domain: "example.fr" } },
};

describe("collectLlmsLinks", () => {
  test("a static route with no llms export → one 'Pages' link from its static metadata", async () => {
    const links = await collectLlmsLinks(ORIGIN, ["/about"], resolverOf({
      "/about": route({ view, metadata: { title: "About us", description: "Who we are." } }),
    }));
    expect(links).toEqual([
      { title: "About us", url: `${ORIGIN}/about.md`, description: "Who we are.", section: "Pages", optional: false },
    ]);
  });

  test('"/" links /index.md; a metadata FUNCTION (needs data) falls back to the path as title', async () => {
    const links = await collectLlmsLinks(ORIGIN, ["/", "/live"], resolverOf({
      "/": route({ view, metadata: { title: "Home" } }),
      "/live": route({ view, metadata: () => ({ title: "computed" }) }),
    }));
    expect(links.map((l) => [l.title, l.url])).toEqual([
      ["Home", `${ORIGIN}/index.md`],
      ["/live", `${ORIGIN}/live.md`],
    ]);
  });

  test("a static route can set its section, description, and optional flag", async () => {
    const links = await collectLlmsLinks(ORIGIN, ["/changelog"], resolverOf({
      "/changelog": route({ view, metadata: { title: "Changelog" }, llms: { section: "Project", optional: true } }),
    }));
    expect(links).toEqual([
      { title: "Changelog", url: `${ORIGIN}/changelog.md`, description: undefined, section: "Project", optional: true },
    ]);
  });

  test("a dynamic template is skipped unless it lists its real pages", async () => {
    const pages = [
      { path: "/docs/intro", title: "Intro", description: "Start.", section: "Get started" },
      { path: "/docs/auth", title: "Auth", section: "Concepts" },
    ];
    const links = await collectLlmsLinks(ORIGIN, ["/docs/[slug]", "/posts/[slug]"], resolverOf({
      "/docs/[slug]": route({ view, llms: async () => pages }), // may be async
      "/posts/[slug]": route({ view }), //                         no llms → not listed
    }));
    expect(links).toEqual([
      { title: "Intro", url: `${ORIGIN}/docs/intro.md`, description: "Start.", section: "Get started", optional: false },
      { title: "Auth", url: `${ORIGIN}/docs/auth.md`, description: undefined, section: "Concepts", optional: false },
    ]);
  });

  test("a dynamic entry without a path is dropped (there is no page to link)", async () => {
    const links = await collectLlmsLinks(ORIGIN, ["/x/[id]"], resolverOf({
      "/x/[id]": route({ view, llms: [{ title: "no path" }] }),
    }));
    expect(links).toEqual([]);
  });

  test("llms: false drops a route; md: false links the page itself; resource routes are skipped", async () => {
    const resolve: RouteResolver = async (p) =>
      p === "/rss"
        ? { handler: async () => new Response(""), params: {} } // a resource route
        : resolverOf({
            "/admin": route({ view, llms: false }),
            "/raw": route({ view, md: false, metadata: { title: "Raw" } }),
          })(p);
    const links = await collectLlmsLinks(ORIGIN, ["/admin", "/raw", "/rss"], resolve);
    expect(links.map((l) => l.url)).toEqual([`${ORIGIN}/raw`]);
  });

  test("paths that render the same URL (/a and /a/ → /a.md) are one page", async () => {
    const links = await collectLlmsLinks(ORIGIN, ["/x/[s]"], resolverOf({
      "/x/[s]": route({ view, llms: [{ path: "/a", title: "A" }, { path: "/a/", title: "A slash" }] }),
    }));
    expect(links.map((l) => [l.title, l.url])).toEqual([["A", `${ORIGIN}/a.md`]]);
  });

  test("the same page listed twice (e.g. by two routes) appears once", async () => {
    const links = await collectLlmsLinks(ORIGIN, ["/a", "/b/[s]"], resolverOf({
      "/a": route({ view, metadata: { title: "A" } }),
      "/b/[s]": route({ view, llms: [{ path: "/a", title: "A again" }] }),
    }));
    expect(links.map((l) => l.title)).toEqual(["A"]);
  });

  // #412: a link must not land on a path that negotiates a locale the page isn't in.
  describe("under i18n", () => {
    const urls = async (i18n: I18nConfig, entries: LlmsEntry[], origin = ORIGIN) =>
      (await collectLlmsLinks(origin, ["/p/[s]"], resolverOf({ "/p/[s]": route({ view, llms: entries }) }), i18n)).map(
        (l) => l.url,
      );

    test("a page that narrowed its locales is linked at a URL it listed; any other at its route path", async () => {
      const links = await urls(prefixedAll, [
        { path: "/only-zh", alternates: ["zh-TW"] },
        { path: "/abroad", alternates: ["ja", "en"] }, // not in the default locale: the first listed, in table order
        { path: "/all", alternates: ["zh-TW", "en", "ja"] },
        { path: "/unsaid" },
        { path: "/no-links", alternates: false },
      ]);
      expect(links).toEqual([
        `${ORIGIN}/zh-tw/only-zh.md`,
        `${ORIGIN}/en/abroad.md`,
        `${ORIGIN}/zh-tw/all.md`,
        `${ORIGIN}/unsaid.md`,
        `${ORIGIN}/no-links.md`,
      ]);
    });

    test("a path that carries a locale's prefix is that locale's URL: linked as written", async () => {
      const links = await urls(prefixedAll, [
        { path: "/en/post" },
        { path: "/ja/post", alternates: ["zh-TW"] }, // its own URL, whatever else the page is in
        { path: "/en/slash/" },
        { path: "/ja" }, // a locale's home
        { path: "/english" }, // a segment that only starts like a prefix is a route path
      ]);
      expect(links).toEqual([
        `${ORIGIN}/en/post.md`,
        `${ORIGIN}/ja/post.md`,
        `${ORIGIN}/en/slash.md`,
        `${ORIGIN}/ja/index.md`,
        `${ORIGIN}/english.md`,
      ]);
    });

    test("a static route narrows by its own entry or its static metadata; a narrowed home links <locale>/index.md", async () => {
      const links = await collectLlmsLinks(ORIGIN, ["/", "/about", "/raw", "/team"], resolverOf({
        "/": route({ view, metadata: { alternates: ["ja"] } }),
        "/about": route({ view, metadata: { alternates: ["ja"] }, llms: { alternates: ["en"] } }), // the entry wins
        "/raw": route({ view, md: false, metadata: { alternates: ["en"] } }),
        "/team": route({ view }),
      }), prefixedAll);
      expect(links.map((l) => l.url)).toEqual([
        `${ORIGIN}/ja/index.md`,
        `${ORIGIN}/en/about.md`,
        `${ORIGIN}/en/raw`,
        `${ORIGIN}/team.md`,
      ]);
    });

    test("a locale on another domain is linked there, outside this site's basePath", async () => {
      const base = "https://example.com/repo";
      const links = await urls(mixed, [
        { path: "/french", alternates: ["fr"] },
        { path: "/", alternates: ["fr"] },
        { path: "/both", alternates: ["fr", "de"] }, // one on this host comes first
        { path: "/de/german" },
      ], base);
      expect(links).toEqual([
        "https://example.fr/french.md",
        "https://example.fr/index.md",
        `${base}/de/both.md`,
        `${base}/de/german.md`,
      ]);
    });

    test("the static route that serves a path decides its locales, as in the sitemap", async () => {
      const links = await collectLlmsLinks(ORIGIN, ["/docs/[slug]", "/docs/about"], resolverOf({
        "/docs/about": route({ view, metadata: { alternates: ["de"] } }),
        "/docs/[slug]": route({ view, llms: [{ path: "/docs/about", alternates: ["fr"] }] }),
      }), mixed);
      expect(links.map((l) => l.url)).toEqual([`${ORIGIN}/de/docs/about.md`]);
    });

    test("a page's locales are one answer for every entry naming it, the sitemap's answer", async () => {
      const entries: LlmsEntry[] = [{ path: "/en/post", alternates: ["en"] }, { path: "/post" }];
      // the bare entry is the same page: linked where the sitemap's <loc> is, not at a path that negotiates
      expect(await urls(prefixedAll, entries)).toEqual([`${ORIGIN}/en/post.md`]);
      expect(
        await collectSitemapPages(["/p/[s]"], resolverOf({ "/p/[s]": route({ view, llms: entries }) }), {
          i18n: prefixedAll,
          host: "site.test",
        }),
      ).toEqual([{ path: "/post", alternates: ["en"] }]);
    });

    test("a static route: an entry that names it by a locale's URL is its own; its own path is never a locale's", async () => {
      const resolve = resolverOf({
        // listed by its English URL: the entry's word and date are the page's
        "/about": route({ view, llms: { path: "/en/about", alternates: ["en"], lastModified: "2026-11-02" } }),
        // a route that happens to be called like a locale's prefix, with no `llms` export
        "/en": route({ view, metadata: { alternates: ["ja"] } }),
      });
      const routes = ["/about", "/en"];
      const links = await collectLlmsLinks(ORIGIN, routes, resolve, prefixedAll);
      // /ja/en.md is the page "/en" in ja, not the English home (/en/index.md)
      expect(links.map((l) => l.url)).toEqual([`${ORIGIN}/en/about.md`, `${ORIGIN}/ja/en.md`]);
      expect(await collectSitemapPages(routes, resolve, { i18n: prefixedAll, host: "site.test" })).toEqual([
        { path: "/about", lastModified: "2026-11-02", alternates: ["en"] },
        { path: "/en", alternates: ["ja"] },
      ]);
    });

    test("with no public origin the links stay root-relative and read the same way", async () => {
      const links = await urls(prefixedAll, [{ path: "/x", alternates: ["en"] }, { path: "/ja/x" }], "/repo");
      expect(links).toEqual(["/repo/en/x.md", "/repo/ja/x.md"]);
    });
  });
});

describe("collectSitemapPages", () => {
  const docs = () =>
    resolverOf({
      "/": route({ view }),
      "/docs/[slug]": route({
        view,
        llms: [{ path: "/docs/intro", lastModified: "2026-06-12" }],
        // the static() producer hands over every locale × slug, already prefixed
        staticPaths: ["/docs/intro", "/docs/extra", "/de/docs/intro"],
      }),
    });

  test("runtime (the default): dynamic pages come from llms entries only; staticPaths never run", async () => {
    let ran = false;
    const resolve = resolverOf({
      "/docs/[slug]": route({
        view,
        llms: [{ path: "/docs/intro" }],
        staticPaths: () => {
          ran = true;
          return ["/docs/extra"];
        },
      }),
    });
    expect(await collectSitemapPages(["/docs/[slug]"], resolve)).toEqual([{ path: "/docs/intro" }]);
    expect(ran).toBe(false);
  });

  test("llms = false keeps a static route; on a dynamic route it drops its pages at runtime (static build: staticPaths)", async () => {
    const resolve = resolverOf({
      "/about": route({ view, llms: false }),
      "/notes/[id]": route({ view, llms: false, staticPaths: ["/notes/1"] }),
    });
    const routes = ["/about", "/notes/[id]"];
    expect(await collectSitemapPages(routes, resolve)).toEqual([{ path: "/about" }]);
    expect(await collectSitemapPages(routes, resolve, { staticPaths: true })).toEqual([
      { path: "/about" },
      { path: "/notes/1" },
    ]);
  });

  test("static build: staticPaths join the llms pages, deduped", async () => {
    const pages = await collectSitemapPages(["/", "/docs/[slug]"], docs(), { staticPaths: true });
    expect(pages).toEqual([
      { path: "/" },
      { path: "/docs/intro", lastModified: "2026-06-12" },
      { path: "/docs/extra" },
      { path: "/de/docs/intro" },
    ]);
  });

  // #406: the locales a page exists in reach the sitemap from what needs no load.
  test("alternates: a static route's static metadata, or the llms entry naming the page", async () => {
    const resolve = resolverOf({
      "/about": route({ view, metadata: { title: "About", alternates: ["en", "de"] } }),
      "/legal": route({ view, metadata: { alternates: ["en"] }, llms: { alternates: false } }), // the entry wins
      "/live": route({ view, metadata: () => ({ alternates: ["en"] }) }), // a metadata fn needs data: unknown here
      "/docs/[slug]": route({
        view,
        llms: [{ path: "/docs/intro", alternates: ["en"] }, { path: "/docs/guide" }],
      }),
    });
    expect(await collectSitemapPages(["/about", "/legal", "/live", "/docs/[slug]"], resolve)).toEqual([
      { path: "/about", alternates: ["en", "de"] },
      { path: "/legal", alternates: false },
      { path: "/live" },
      { path: "/docs/intro", alternates: ["en"] },
      { path: "/docs/guide" },
    ]);
  });

  test("alternates: the static route that serves a URL decides, whatever a dynamic entry says or when", async () => {
    const resolve = resolverOf({
      // a static route wins the URL over a [slug] match, so its word is the page's
      "/docs/about": route({ view, metadata: { alternates: ["en"] } }),
      "/docs/team": route({ view }), // unset: it renders in every locale
      "/docs/[slug]": route({
        view,
        llms: [
          { path: "/docs/about", alternates: ["fr"] },
          { path: "/docs/team", alternates: ["fr"] },
        ],
      }),
    });
    const expected = [{ path: "/docs/about", alternates: ["en"] }, { path: "/docs/team" }];
    const byPath = (pages: Array<{ path: string }>) => [...pages].sort((a, b) => a.path.localeCompare(b.path));
    for (const routes of [
      ["/docs/about", "/docs/team", "/docs/[slug]"],
      ["/docs/[slug]", "/docs/about", "/docs/team"],
    ]) {
      expect(byPath(await collectSitemapPages(routes, resolve))).toEqual(expected);
    }
  });

  test("static build with i18n: locale-prefixed staticPaths are skipped; canonical llms pages stay", async () => {
    const pages = await collectSitemapPages(["/", "/docs/[slug]"], docs(), { staticPaths: true, i18n: mixed });
    expect(pages.map((p) => p.path)).toEqual(["/", "/docs/intro"]);
  });

  // #412: an entry path under a locale's prefix used to be prefixed again
  // (/zh-tw/en/post), a URL that exists in no locale.
  describe("entries that name a page by its locale URL", () => {
    const pagesOf = (i18n: I18nConfig | undefined, entries: LlmsEntry[], host = "site.test") =>
      collectSitemapPages(["/p/[s]"], resolverOf({ "/p/[s]": route({ view, llms: entries }) }), { i18n, host });

    test("one page under its route path, in the locales its entries listed", async () => {
      const pages = await pagesOf(prefixedAll, [
        { path: "/zh-tw/only-zh" },
        { path: "/zh-tw/all" },
        { path: "/en/all", lastModified: "2026-11-02" },
        { path: "/ja/all/", lastModified: "2026-12-01" }, // the first date stays
        { path: "/ja" }, // a locale's home
      ]);
      expect(pages).toEqual([
        { path: "/only-zh", alternates: ["zh-TW"] },
        { path: "/all", lastModified: "2026-11-02", alternates: ["zh-TW", "en", "ja"] },
        { path: "/", alternates: ["ja"] },
      ]);
    });

    test("`alternates` on an entry is the page's word, over the locales listed", async () => {
      const pages = await pagesOf(prefixedAll, [
        { path: "/en/post", alternates: ["en", "ja"] },
        { path: "/zh-tw/hidden", alternates: false },
      ]);
      expect(pages).toEqual([
        { path: "/post", alternates: ["en", "ja"] },
        { path: "/hidden", alternates: false },
      ]);
    });

    test("a bare path beside them is the default locale's URL where the default is unprefixed", async () => {
      expect(await pagesOf(mixed, [{ path: "/post" }, { path: "/de/post" }])).toEqual([
        { path: "/post", alternates: ["en", "de"] },
      ]);
      // where the bare path negotiates instead, it is every locale, as it always was
      expect(await pagesOf(prefixedAll, [{ path: "/post" }, { path: "/en/post" }])).toEqual([{ path: "/post" }]);
      // and alone it still says nothing
      expect(await pagesOf(mixed, [{ path: "/post" }])).toEqual([{ path: "/post" }]);
    });

    test("a prefix counts on the host that serves it", async () => {
      const split: I18nConfig = {
        defaultLocale: "en",
        locales: { en: {}, fr: { domain: "example.fr", path: "/fr" } },
      };
      expect(await pagesOf(split, [{ path: "/fr/post" }], "example.fr")).toEqual([
        { path: "/post", alternates: ["fr"] },
      ]);
      // on the default origin /fr is no locale's prefix: a route path like any other
      expect(await pagesOf(split, [{ path: "/fr/post" }], "example.com")).toEqual([{ path: "/fr/post" }]);
    });

    test("on a locale's own domain a bare path is that locale's URL, not the default's", async () => {
      const shared: I18nConfig = {
        defaultLocale: "en",
        locales: { en: {}, "en-CA": { domain: "example.ca" }, "fr-CA": { domain: "example.ca", path: "/fr" } },
      };
      expect(await pagesOf(shared, [{ path: "/post" }, { path: "/fr/post" }], "example.ca")).toEqual([
        { path: "/post", alternates: ["en-CA", "fr-CA"] },
      ]);
    });

    test("the static route that serves the page still decides", async () => {
      const resolve = resolverOf({
        "/docs/about": route({ view }), // unset: it renders in every locale
        "/docs/[slug]": route({ view, llms: [{ path: "/de/docs/about" }] }),
      });
      for (const routes of [
        ["/docs/about", "/docs/[slug]"],
        ["/docs/[slug]", "/docs/about"],
      ]) {
        expect(await collectSitemapPages(routes, resolve, { i18n: mixed, host: "site.test" })).toEqual([
          { path: "/docs/about" },
        ]);
      }
    });

    test("without i18n a path is never a locale's", async () => {
      expect(await pagesOf(undefined, [{ path: "/en/post" }])).toEqual([{ path: "/en/post" }]);
    });
  });

  test("images: collects from static metadata, static llms, and dynamic llms entries, deduplicated in order", async () => {
    const resolve = resolverOf({
      "/about": route({
        view,
        metadata: { images: ["/hero.png", { loc: " https://cdn.example/a.jpg " }] },
        llms: { images: [{ loc: "/hero.png" }, "/team.png"] },
      }),
      "/plain": route({ view, metadata: { images: ["   "] } }),
      "/posts/[slug]": route({
        view,
        llms: [
          { path: "/posts/one", images: ["/one.png", "/one.png", { loc: "https://cdn.example/one.webp" }] },
          { path: "/posts/two" },
        ],
      }),
    });
    const pages = await collectSitemapPages(["/about", "/plain", "/posts/[slug]"], resolve);
    expect(pages).toEqual([
      { path: "/about", images: ["/hero.png", { loc: "https://cdn.example/a.jpg" }, "/team.png"] },
      { path: "/plain" },
      { path: "/posts/one", images: ["/one.png", { loc: "https://cdn.example/one.webp" }] },
      { path: "/posts/two" },
    ]);
  });
});
