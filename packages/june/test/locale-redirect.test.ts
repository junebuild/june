// Redirect only ambiguous page requests. Follow the Location through the same
// worker to catch loops, lost projection suffixes and locale prefix collisions.
import { describe, expect, test } from "bun:test";
import { resolveAgent } from "@junejs/core/config";
import type { I18nConfig } from "@junejs/core/i18n";
import { route } from "@junejs/core/route";
import { createWorker } from "../src/worker";

const config: I18nConfig = {
  defaultLocale: "en",
  locales: { en: {}, de: { path: "/de" }, fr: { domain: "example.fr" } },
  prefixDefaultLocale: true,
  redirectUnownedPaths: true,
};

function fixture(i18n = config, basePath = "", staticBuild = false) {
  let loads = 0;
  let discoveries = 0;
  const page = route<unknown>({
    load: (ctx) => {
      loads++;
      return { locale: ctx.locale };
    },
    view: () => "hello",
  });
  const worker = createWorker({
    document: { site: { name: "Demo" }, basePath, speculationRules: null, speculationDelivery: "inline", viewTransitions: false },
    agent: resolveAgent(undefined),
    i18n,
    resourceRoutes: [{ pattern: "/raw", handler: () => new Response("raw") }],
    dynamicRoutes: [{
      pattern: "/posts/[slug]",
      def: route({
        ...page,
        llms: [
          { path: "/posts/a", alternates: ["fr", "de"] },
          { path: "/de/posts/b" },
          { path: "/de/posts/café" },
          { path: "/posts/a/b", alternates: ["en"] },
          { path: "/de/posts/a%2Fb" },
          { path: "/de/posts/100%" },
        ],
      }),
    }],
    routes: {
      "/": page, "/about": page, "/x": page,
      "/off": route({ view: () => "off", json: false, md: false }),
      "/only": route({ ...page, metadata: { alternates: ["en"] } }),
      "/computed": route({
        ...page,
        llms: () => { discoveries++; return {}; },
        metadata: () => { throw new Error("metadata callback ran during redirect"); },
      }),
      "/special": route({ ...page, llms: { path: "/de/%73pecial", alternates: ["de"] } }),
      "/listed": route({ ...page, llms: { alternates: ["fr"] } }),
    },
  }, { staticBuild });
  return {
    loads: () => loads,
    discoveries: () => discoveries,
    get: (path: string, headers: Record<string, string> = {}, method = "GET") =>
      worker.fetch(new Request(new URL(path, "https://example.com"), { method, headers })),
  };
}

describe("opt-in locale redirects (#423)", () => {
  test("302 before loading, no cache reuse, query and projection survive one hop", async () => {
    for (const [path, target] of [
      ["/about?q=a%20b&q=c", "/de/about?q=a%20b&q=c"],
      ["/about.md", "/de/about.md"], ["/about.json", "/de/about.json"],
      ["/", "/de"], ["/index.md", "/de/index.md"], ["/index.json", "/de/index.json"],
    ] as const) {
      const app = fixture();
      const res = await app.get(path, { "accept-language": "de" });
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toBe(target);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(res.headers.get("vary")?.split(/, */).sort()).toEqual(["accept", "accept-language", "cookie"]);
      expect(await res.text()).toBe("");
      expect(app.loads()).toBe(0);
      const final = await app.get(target, { cookie: "june-locale=fr" });
      expect(final.status).toBe(200);
      expect(app.loads()).toBe(1);
      expect(await final.text()).toContain(path.includes(".") ? '"de"' : 'lang="de"');
    }
  });

  test("HEAD, Accept, locale priority, base path and dedicated domains", async () => {
    const { get } = fixture(config, "/docs");
    expect((await get("/about", {}, "HEAD")).headers.get("location")).toBe("/docs/en/about");
    expect((await get("/about", { accept: "application/json", "accept-language": "de" })).headers.get("location"))
      .toBe("/docs/de/about");
    const headers = { cookie: "june-locale=fr", "accept-language": "de" };
    expect((await get("/about.json?q=1", headers)).headers.get("location")).toBe("https://example.fr/docs/about.json?q=1");
    const forced = fixture({ ...config, resolveLocale: () => "en" });
    expect((await forced.get("/about", headers)).headers.get("location")).toBe("/en/about");
  });

  test("pinned URLs, disabled projections, non-GET, missing routes and static builds stay in place", async () => {
    const { get } = fixture();
    for (const path of ["/de/about", "https://example.fr/about", "/sitemap.xml", "/raw"]) {
      expect((await get(path)).status).toBe(200);
    }
    for (const path of ["/off.md", "/off.json", "/missing", "/api/missing"]) {
      expect((await get(path)).status).toBe(404);
    }
    expect((await get("/about", {}, "POST")).status).toBe(200);
    expect((await fixture(config, "", true).get("/about")).status).toBe(200);
    expect((await fixture({ ...config, prefixDefaultLocale: false }).get("/about", { "accept-language": "de" })).status).toBe(200);
  });

  test("use declared page locales without running the loader or discovery callbacks", async () => {
    const app = fixture();
    const de = { "accept-language": "de" };
    expect((await app.get("/computed", de)).headers.get("location")).toBe("/de/computed");
    expect((await app.get("/only", de)).headers.get("location")).toBe("/en/only");
    expect((await app.get("/listed.md", de)).headers.get("location")).toBe("https://example.fr/listed.md");
    expect((await app.get("/posts/a", { "accept-language": "en, de;q=0.8" })).headers.get("location"))
      .toBe("/de/posts/a");
    expect((await app.get("/posts/b.json")).headers.get("location")).toBe("/de/posts/b.json");
    expect((await app.get("/posts/unknown", de)).headers.get("location")).toBe("/de/posts/unknown");
    expect(app.loads()).toBe(0);
    expect(app.discoveries()).toBe(0);
  });

  test("compare decoded segments without splitting encoded slashes or decoding twice", async () => {
    const { get } = fixture();
    for (const path of ["/posts/caf%C3%A9", "/posts/caf%c3%a9.md", "/posts/a%2fb.json", "/posts/100%25"]) {
      expect((await get(path)).headers.get("location")).toBe("/de" + path);
    }
    expect((await get("/special")).headers.get("location")).toBe("/de/special");
    expect((await get("/posts/a%252Fb")).headers.get("location")).toBe("/en/posts/a%252Fb");
  });

  test("a prefixed index declaration restricts the optional root and its projections", async () => {
    const worker = createWorker({
      document: { site: { name: "Demo" }, speculationRules: null, speculationDelivery: "inline", viewTransitions: false },
      agent: resolveAgent(undefined),
      i18n: config,
      routes: {},
      dynamicRoutes: [{
        pattern: "/[[...rest]]",
        def: route({ view: () => "home", llms: [{ path: "/de/index" }, { path: "/de/docs/index" }] }),
      }],
    });
    for (const [path, expected] of [
      ["/", "/de"], ["/index", "/de"], ["/index.md", "/de/index.md"], ["/index.json", "/de/index.json"],
      ["/docs", "/en/docs"], ["/docs/index", "/de/docs/index"],
    ] as const) {
      const res = await worker.fetch(new Request("https://example.com" + path));
      expect(res.headers.get("location")).toBe(expected);
    }
  });

  test("a longer prefix that claims the target keeps the original response", async () => {
    const { get } = fixture({ ...config, locales: { en: {}, de: { path: "/en/x" } } });
    expect((await get("/x")).status).toBe(200);
    expect((await get("/x.md")).status).toBe(200);
  });
});
