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
    routes: {
      "/": page, "/about": page, "/x": page,
      "/off": route({ view: () => "off", json: false, md: false }),
      "/only": route({ ...page, metadata: { alternates: ["en"] } }),
      "/listed": route({ ...page, llms: { alternates: ["fr"] } }),
    },
  }, { staticBuild });
  return {
    loads: () => loads,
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
    for (const path of ["/de/about", "https://example.fr/about", "/sitemap.xml"]) {
      expect((await get(path)).status).toBe(200);
    }
    for (const path of ["/off.md", "/off.json", "/missing", "/api/missing"]) {
      expect((await get(path)).status).toBe(404);
    }
    expect((await get("/about", {}, "POST")).status).toBe(200);
    expect((await fixture(config, "", true).get("/about")).status).toBe(200);
    expect((await fixture({ ...config, prefixDefaultLocale: false }).get("/about", { "accept-language": "de" })).status).toBe(200);
  });

  test("a longer prefix that claims the target keeps the original response", async () => {
    const { get } = fixture({ ...config, locales: { en: {}, de: { path: "/en/x" } } });
    expect((await get("/x")).status).toBe(200);
    expect((await get("/x.md")).status).toBe(200);
  });
});
