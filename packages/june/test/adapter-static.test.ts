// The staticSite() target (GitHub Pages / any dumb file host): no server runs, so
// `june build` prerenders EVERY route + projection to disk. Units drive the adapter
// pieces + normalizeBase; one e2e runs a real juneBuild over fixtures/static-app
// (i18n + a dynamic catch-all with staticPaths) and asserts the published tree.
import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { PRERENDER_ORIGIN } from "@junejs/core/document";

import { staticSite } from "../src/adapter";
import { juneBuild, normalizeBase } from "../src/build";

// Every file a static build publishes, relative to dist/static.
async function publishedFiles(outDir: string): Promise<string[]> {
  const root = join(outDir, "static");
  const out: string[] = [];
  const walk = async (dir: string) => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) await walk(p);
      else out.push(p.slice(root.length + 1));
    }
  };
  await walk(root);
  return out;
}

// The regression guard for #238: the prerender host is a placeholder and must
// never reach a published file — pages, projections, feeds, discovery files.
async function expectNoPrerenderHost(outDir: string) {
  const leaks: string[] = [];
  for (const rel of await publishedFiles(outDir)) {
    const body = await readFile(join(outDir, "static", rel), "utf8");
    if (body.includes(new URL(PRERENDER_ORIGIN).host)) leaks.push(rel);
  }
  expect(leaks).toEqual([]);
}

describe("staticSite() adapter — units", () => {
  test("declares static capabilities + a portable edge-light condition (no server)", () => {
    const a = staticSite();
    expect(a.name).toBe("static");
    expect(a.capabilities).toEqual({ runtime: "static", persistentConnections: false, assets: "none" });
    expect(a.conditions[0]).toBe("source"); // June's own src/*.ts wins when bundling the app
    expect(a.conditions[1]).toBe("edge-light"); // react-dom server.edge.js, runs in the build host
    expect(a.conditions).not.toContain("workerd");
    expect(a.buildExternal).toContain("workers-og"); // defensive: never breaks the bundle
  });

  test("validate: a db resource is rejected (a static site has no server)", () => {
    const v = staticSite().validate!;
    const cfg = (kind?: string) => ({ plan: {}, config: kind ? { resources: { db: { kind } } } : {} }) as never;
    expect(() => v(cfg("sqlite"))).toThrow(/static.*has no runtime/s);
    expect(() => v(cfg("turso"))).toThrow(/static.*has no runtime/s);
    expect(() => v(cfg())).not.toThrow(); // no db → fine
  });

  test("entry: a valid no-op module wrapper (worker.js is never deployed on static)", () => {
    const e = staticSite().entry({ linkHeader: null });
    expect(e.imports).toEqual([]);
    expect(e.wrap("pipeline")).toContain("pipeline.fetch(request)");
  });

  test("emit copies outDir/assets → outDir/static and writes .nojekyll", async () => {
    const dir = await mkdtemp(join(tmpdir(), "june-static-emit-"));
    try {
      await mkdir(join(dir, "assets", "_june"), { recursive: true });
      await writeFile(join(dir, "assets", "index.html"), "<h1>hi</h1>");
      await writeFile(join(dir, "assets", "_june", "app.css"), ".a{}");
      const ctx = { appRoot: dir, outDir: dir, hasAssets: true, linkHeader: null, config: {}, plan: {}, defaultName: "s" };
      await staticSite().emit(ctx as never);
      expect(await readFile(join(dir, "static", "index.html"), "utf8")).toBe("<h1>hi</h1>");
      expect(existsSync(join(dir, "static", "_june", "app.css"))).toBe(true);
      // .nojekyll disables Jekyll so GitHub Pages doesn't strip the _june/ dir
      expect(existsSync(join(dir, "static", ".nojekyll"))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("normalizeBase", () => {
  test("leading slash added, trailing slash dropped, empty stays empty", () => {
    expect(normalizeBase(undefined)).toBe("");
    expect(normalizeBase("")).toBe("");
    expect(normalizeBase("/openab/docs")).toBe("/openab/docs");
    expect(normalizeBase("/openab/docs/")).toBe("/openab/docs");
    expect(normalizeBase("openab")).toBe("/openab");
  });
});

describe("staticSite() target — e2e (real juneBuild over an i18n app)", () => {
  const ROOT = dirname(fileURLToPath(new URL("./fixtures/static-app/app", import.meta.url)));
  let outDir: string | undefined;
  const read = (rel: string) => readFile(join(outDir!, "static", rel), "utf8");
  const has = (rel: string) => existsSync(join(outDir!, "static", rel));

  afterAll(async () => {
    if (outDir) await rm(outDir, { recursive: true, force: true });
    await rm(join(ROOT, ".june"), { recursive: true, force: true });
  });

  test("prerenders every route + locale variant + dynamic staticPaths to dist/static/", async () => {
    outDir = await mkdtemp(join(tmpdir(), "june-static-build-"));
    const r = await juneBuild(ROOT, { outDir });

    // dynamic catch-all is reported dynamic, yet its staticPaths pages are prerendered
    expect(r.dynamicRoutes).toContain("/[[...slug]]");
    expect(r.prerendered).toEqual(
      expect.arrayContaining(["/", "/de", "/about", "/de/about", "/guide/getting-started", "/de/guide/getting-started"]),
    );

    // clean directory-style URLs: <stem>/index.html for pages (home is index.html)
    expect(has("index.html")).toBe(true);
    expect(has("about/index.html")).toBe(true);
    expect(has("guide/getting-started/index.html")).toBe(true);
    // locale expansion of static routes (defaultLocale bare, others prefixed)
    expect(has("de/index.html")).toBe(true);
    expect(has("de/about/index.html")).toBe(true);
    // dynamic route pages the catch-all enumerated (incl. a locale-prefixed one)
    expect(has("guide/advanced/index.html")).toBe(true);
    expect(has("de/guide/getting-started/index.html")).toBe(true);

    // projections stay FLAT (exact-path negotiation, no rewrite server)
    expect(has("about.md")).toBe(true);
    // the LOCALE home's projections live under the prefix dir ("/de.md" has no "/" boundary for
    // the locale matcher, so it used to fall into the catch-all as a phantom "de.md" slug)
    expect(has("de/index.md")).toBe(true);
    expect(has("de.md")).toBe(false);
    expect(has("guide/getting-started.md")).toBe(true);
    expect(has("guide/getting-started.json")).toBe(true); // json is a function → emitted

    // static-host essentials
    expect(has(".nojekyll")).toBe(true);
    expect(has("404.html")).toBe(true);
    expect(has("favicon.svg")).toBe(true);
  });

  test("asset URLs in the HTML are prefixed with the deploy basePath (/base)", async () => {
    const html = await read("index.html");
    // the hashed global stylesheet + favicon resolve under the subpath
    expect(html).toMatch(/href="\/base\/_june\/global\.[a-f0-9]+\.css"/);
    expect(html).toContain('href="/base/favicon.svg"');
    // charset stays in the document (asset-served pages may lack the header param)
    expect(html).toContain('<meta charSet="utf-8"/>');
  });

  test("the German home renders in German (locale prefix stripped at prerender)", async () => {
    expect(await read("de/index.html")).toContain('<html lang="de">');
    expect(await read("index.html")).toContain('<html lang="en">');
  });

  test("a dynamic page renders its slug + resolved locale", async () => {
    // (React inserts a `<!-- -->` marker between adjacent text nodes, so assert the
    // slug + locale substrings rather than the joined "Guide: <slug>" string.)
    const en = await read("guide/getting-started/index.html");
    expect(en).toContain("guide/getting-started");
    expect(en).toContain('data-locale="en"');
    expect(await read("de/guide/getting-started/index.html")).toContain('data-locale="de"');
  });

  test("discovery files name the public origin + basePath, never the prerender host (#238)", async () => {
    const PUBLIC = "https://user.example.io/base";
    const xml = await read("sitemap.xml");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) expect(loc.startsWith(`${PUBLIC}/`)).toBe(true);
    expect(locs).toContain(`${PUBLIC}/about`);
    // i18n alternates resolve under the subpath too
    const alternates = [...xml.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    expect(alternates).toContainEqual(["de", `${PUBLIC}/de/about`]);
    for (const [, href] of alternates) expect(href!.startsWith(`${PUBLIC}/`)).toBe(true);

    const llms = await read("llms.txt");
    const links = [...llms.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]!);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(l.startsWith(`${PUBLIC}/`)).toBe(true);
    // robots.txt belongs at the domain root, which a basePath site doesn't own
    expect(has("robots.txt")).toBe(false);

    // the page head's hreflang alternates agree with the sitemap: absolute under the subpath
    const html = await read("about/index.html");
    const head = [...html.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    expect(head).toContainEqual(["de", `${PUBLIC}/de/about`]);
    expect(head).toContainEqual(["en", `${PUBLIC}/about`]);
    expect(head).toContainEqual(["x-default", `${PUBLIC}/about`]);
    for (const [lang, href] of head) {
      expect(alternates).toContainEqual([lang, href]);
    }

    await expectNoPrerenderHost(outDir!);
  });
});

describe("staticSite() — staticPaths feed prerender AND the sitemap (no i18n)", () => {
  const PKG_DIR = fileURLToPath(new URL("..", import.meta.url));
  let root: string | undefined;
  let outDir: string | undefined;
  afterAll(async () => {
    for (const d of [root, outDir]) if (d) await rm(d, { recursive: true, force: true });
  });

  test("a producer runs exactly once; the sitemap lists exactly the prerendered set", async () => {
    // under the package so the fixture's JSX resolves June's jsx runtime
    root = await mkdtemp(join(PKG_DIR, ".tmp-static-sp-"));
    const files: Record<string, string> = {
      "june.config.ts": `export default { site: { name: "SP", url: "https://sp.example" }, deploy: { target: "static" } };\n`,
      "app/page.tsx": "export default function Home(){return <main>home</main>;}\n",
      "app/guide/[slug]/page.tsx":
        "export const staticPaths = () => {\n" +
        "  (globalThis as any).__juneSpCalls = ((globalThis as any).__juneSpCalls ?? 0) + 1;\n" +
        "  return ['/guide/a', '/guide/b'];\n" +
        "};\n" +
        "export default function G(){return <main>guide</main>;}\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      await mkdir(dirname(join(root, rel)), { recursive: true });
      await writeFile(join(root, rel), body);
    }
    (globalThis as any).__juneSpCalls = 0;
    outDir = await mkdtemp(join(tmpdir(), "june-static-sp-"));
    const r = await juneBuild(root, { outDir });

    expect((globalThis as any).__juneSpCalls).toBe(1);
    const xml = await readFile(join(outDir, "static", "sitemap.xml"), "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    expect(locs.sort()).toEqual([...r.prerendered].sort());
    expect(locs).toContain("/guide/a");
    expect(xml).toContain("<loc>https://sp.example/guide/a</loc>");
    await expectNoPrerenderHost(outDir);
  });
});

// #417: with i18n the sitemap lists a page once per locale. On a static host a
// listed URL is a file or a 404, so the list has to be the prerendered set.
describe("staticSite() — the sitemap lists each locale's URL of a page, and only files", () => {
  const PKG_DIR = fileURLToPath(new URL("..", import.meta.url));
  const dirs: string[] = [];
  afterAll(async () => {
    for (const d of dirs) await rm(d, { recursive: true, force: true });
  });
  const build = async (locales: string, more: Record<string, string> = {}) => {
    const root = await mkdtemp(join(PKG_DIR, ".tmp-static-locs-"));
    const outDir = await mkdtemp(join(tmpdir(), "june-static-locs-"));
    dirs.push(root, outDir);
    const files: Record<string, string> = {
      "june.config.ts":
        `export default { site: { name: "L", url: "https://l.example" }, ` +
        `i18n: { defaultLocale: "en", locales: ${locales} }, deploy: { target: "static" } };\n`,
      "app/page.tsx": "export default function Home(){return <main>home</main>;}\n",
      "app/about/page.tsx": "export default function About(){return <main>about</main>;}\n",
      ...more,
    };
    for (const [rel, body] of Object.entries(files)) {
      await mkdir(dirname(join(root, rel)), { recursive: true });
      await writeFile(join(root, rel), body);
    }
    const r = await juneBuild(root, { outDir });
    const xml = await readFile(join(outDir, "static", "sitemap.xml"), "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    const file = (path: string) => join(outDir, "static", path === "/" ? "index.html" : `${path.slice(1)}/index.html`);
    return { outDir, locs, prerendered: r.prerendered, missing: locs.filter((p) => !existsSync(file(p))) };
  };

  test("an unprefixed default locale: the bare path and each prefixed URL", async () => {
    const { locs, prerendered, missing } = await build(`{ en: {}, de: { path: "/de" } }`);
    expect(locs.sort()).toEqual(["/", "/about", "/de", "/de/about"]);
    expect(locs.sort()).toEqual([...prerendered].sort());
    expect(missing).toEqual([]);
  });

  test("every locale under a prefix: each locale's URL, and no bare path the build never wrote", async () => {
    const { locs, prerendered, missing } = await build(`{ en: { path: "/en" }, de: { path: "/de" } }`);
    expect(locs.sort()).toEqual(["/de", "/de/about", "/en", "/en/about"]);
    expect(locs.sort()).toEqual([...prerendered].sort());
    expect(missing).toEqual([]);
  });

  // A dynamic route's files are the paths its staticPaths listed, verbatim. A
  // page it lists for every locale but prerenders in some is a file in those.
  const post = (staticPaths: string[]) => ({
    "app/posts/[slug]/page.tsx":
      "export default function P(){return <main>post</main>;}\n" +
      "export const llms = () => [{ path: '/posts/a' }, { path: '/posts/b' }];\n" +
      `export const staticPaths = ${JSON.stringify(staticPaths)};\n`,
  });

  test("a bare staticPaths entry keeps its published canonical when all locales have prefixes", async () => {
    const { outDir } = await build(`{ en: { path: "/en" }, de: { path: "/de" } }`, post(["/posts/a"]));
    const dir = join(outDir, "static");
    expect(existsSync(join(dir, "en/posts/a/index.html"))).toBe(false);
    const html = await readFile(join(dir, "posts/a/index.html"), "utf8");
    const md = await readFile(join(dir, "posts/a.md"), "utf8");
    expect(html).toContain('rel="canonical" href="https://l.example/posts/a"');
    expect(md).toContain('canonical: "https://l.example/posts/a"');
  });

  test("a dynamic page prerendered in some locales is listed at those URLs only", async () => {
    const { locs, missing } = await build(`{ en: {}, de: { path: "/de" } }`, post(["/posts/a", "/de/posts/a", "/posts/b"]));
    expect(missing).toEqual([]);
    expect(locs.filter((p) => p.includes("/posts/")).sort()).toEqual(["/de/posts/a", "/posts/a", "/posts/b"]);
  });

  test("the same where every locale has a prefix; a listed page with no file is left out", async () => {
    const { locs, missing } = await build(`{ en: { path: "/en" }, de: { path: "/de" } }`, post(["/en/posts/a"]));
    expect(missing).toEqual([]);
    expect(locs.filter((p) => p.includes("/posts/"))).toEqual(["/en/posts/a"]);
  });

  // A route whose own path is a locale's prefix: the bare "/en" is the English
  // home's URL, never this page's.
  test("a route named like a locale's prefix is listed at its locale URLs, not at the locale's home", async () => {
    const { locs, missing } = await build(`{ en: { path: "/en" }, de: { path: "/de" } }`, {
      "app/en/page.tsx": "export default function E(){return <main>the page called en</main>;}\n",
    });
    expect(missing).toEqual([]);
    expect(locs.sort()).toEqual(["/de", "/de/about", "/de/en", "/en", "/en/about", "/en/en"]);
    expect(new Set(locs).size).toBe(locs.length); // "/en" once: the home's
  });
});

describe("staticSite() — a locale on its own domain", () => {
  const PKG_DIR = fileURLToPath(new URL("..", import.meta.url));
  let root: string | undefined;
  let outDir: string | undefined;
  afterAll(async () => {
    for (const d of [root, outDir]) if (d) await rm(d, { recursive: true, force: true });
  });

  test("is refused with a clear message (one file tree serves one host), not a prerender 404", async () => {
    root = await mkdtemp(join(PKG_DIR, ".tmp-static-domain-"));
    const files: Record<string, string> = {
      "june.config.ts":
        `export default { site: { name: "D", url: "https://example.com" }, basePath: "/repo", ` +
        `i18n: { defaultLocale: "en", locales: { en: {}, fr: { domain: "example.fr" } } }, deploy: { target: "static" } };\n`,
      "app/page.tsx": "export default function H(){return <main>h</main>;}\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      await mkdir(dirname(join(root, rel)), { recursive: true });
      await writeFile(join(root, rel), body);
    }
    outDir = await mkdtemp(join(tmpdir(), "june-static-domain-"));
    await expect(juneBuild(root, { outDir })).rejects.toThrow(/own domain are not supported \(fr\)/);
  });
});

describe("staticSite() — no public origin configured (#238)", () => {
  const PKG_DIR = fileURLToPath(new URL("..", import.meta.url));
  let root: string | undefined;
  let outDir: string | undefined;
  afterAll(async () => {
    for (const d of [root, outDir]) if (d) await rm(d, { recursive: true, force: true });
  });

  test("llms.txt links are root-relative, no sitemap.xml is written (with a warning), nothing names the prerender host", async () => {
    root = await mkdtemp(join(PKG_DIR, ".tmp-static-noorigin-"));
    const files: Record<string, string> = {
      "june.config.ts": `export default { site: { name: "No Origin" }, deploy: { target: "static" } };\n`,
      "app/page.tsx": "export default function Home(){return <main>home</main>;}\n",
      "app/about/page.tsx": "export default function About(){return <main>about</main>;}\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      await mkdir(dirname(join(root, rel)), { recursive: true });
      await writeFile(join(root, rel), body);
    }
    outDir = await mkdtemp(join(tmpdir(), "june-static-noorigin-"));
    const warnings: string[] = [];
    const warn = console.warn;
    console.warn = (...a: unknown[]) => void warnings.push(a.map(String).join(" "));
    try {
      await juneBuild(root, { outDir });
    } finally {
      console.warn = warn;
    }

    expect(existsSync(join(outDir, "static", "sitemap.xml"))).toBe(false);
    expect(warnings.some((w) => w.includes("no sitemap.xml") && w.includes("site.url"))).toBe(true);
    const llms = await readFile(join(outDir, "static", "llms.txt"), "utf8");
    expect(llms).toContain("](/about.md)");
    await expectNoPrerenderHost(outDir);
  });
});

describe("staticSite() target — agent catalogs", () => {
  const ROOT = dirname(fileURLToPath(new URL("./fixtures/static-root-app/app", import.meta.url)));
  const BASE_ROOT = dirname(fileURLToPath(new URL("./fixtures/static-app/app", import.meta.url)));
  const OFF_ROOT = dirname(fileURLToPath(new URL("./fixtures/static-nodiscovery-app/app", import.meta.url)));
  const dirs: string[] = [];

  afterAll(async () => {
    for (const d of dirs) await rm(d, { recursive: true, force: true });
    for (const r of [ROOT, BASE_ROOT, OFF_ROOT]) await rm(join(r, ".june"), { recursive: true, force: true });
  });

  test("agent.discovery off publishes no catalog file, even with a catch-all route that answers any path", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "june-static-catalogs-off-"));
    dirs.push(outDir);
    await juneBuild(OFF_ROOT, { outDir });
    expect(existsSync(join(outDir, "static", ".well-known"))).toBe(false);
    expect(await readFile(join(outDir, "static", "index.html"), "utf8")).not.toContain('rel="ai-catalog"');
  });

  test("a root deploy prerenders the ARD catalog + skills naming the public origin, never the prerender host", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "june-static-catalogs-"));
    dirs.push(outDir);
    await juneBuild(ROOT, { outDir });
    const read = (rel: string) => readFile(join(outDir, "static", rel), "utf8");

    const catalog = await read(".well-known/ai-catalog.json");
    expect(await read(".well-known/ard.json")).toBe(catalog);
    expect(JSON.parse(catalog).host.identifier).toBe("did:web:static.example");

    const index = JSON.parse(await read(".well-known/agent-skills/index.json"));
    const entry = index.skills[0];
    expect(entry.url).toBe("https://static.example/.well-known/agent-skills/static-example/SKILL.md");
    const md = await readFile(join(outDir, "static", ".well-known/agent-skills/static-example/SKILL.md"));
    expect(entry.digest).toBe(`sha256:${new Bun.CryptoHasher("sha256").update(md).digest("hex")}`);

    for (const f of [catalog, JSON.stringify(index), md.toString("utf8")]) expect(f).not.toContain(PRERENDER_ORIGIN);

    // A static host runs no /mcp: the app's tool is projected out of everything
    // published — the catalog, the skill, llms.txt, and the pages' WebMCP script.
    expect(JSON.parse(catalog).entries.map((e: { type: string }) => e.type)).toEqual(["application/agent-skills+md"]);
    const llms = await read("llms.txt");
    const html = await read("index.html");
    for (const f of [md.toString("utf8"), llms]) expect(f).not.toContain("/mcp");
    // …nor any HTTP API (POST /api/<id>, /openapi.json): that is runtime-only too
    for (const f of [catalog, JSON.stringify(index), md.toString("utf8"), llms, html]) {
      expect(f).not.toContain("openapi");
      expect(f).not.toContain("/api/");
    }
    expect(existsSync(join(outDir, "static", "openapi.json"))).toBe(false);
    // …and nothing is prerendered for the /api namespace (no index, no error pages)
    for (const f of ["api", "api.html", "api.json", "api.md"]) {
      expect(existsSync(join(outDir, "static", f)), f).toBe(false);
    }
    for (const f of [md.toString("utf8"), llms, html]) expect(f).not.toContain("lookup");
    // (the HTML still names /mcp in its speculation-rules EXCLUSIONS — not an advertisement)
    expect(html).not.toContain("modelContext");
    // the page links the catalog it ships with
    expect(html).toContain('<link rel="ai-catalog" href="/.well-known/ai-catalog.json"');

    // #238: the root deploy's llms.txt and sitemap name the deploy domain
    expect(llms).toContain("(https://static.example/");
    expect(await read("sitemap.xml")).toContain("<loc>https://static.example/</loc>");
    await expectNoPrerenderHost(outDir);
  });

  test("a basePath deploy publishes no /.well-known catalogs (it doesn't own the domain root)", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "june-static-catalogs-base-"));
    dirs.push(outDir);
    await juneBuild(BASE_ROOT, { outDir });
    expect(existsSync(join(outDir, "static", ".well-known", "ai-catalog.json"))).toBe(false);
    expect(existsSync(join(outDir, "static", ".well-known", "agent-skills"))).toBe(false);
    // …and no page advertises the catalog it doesn't ship
    const html = await readFile(join(outDir, "static", "index.html"), "utf8");
    expect(html).not.toContain('rel="ai-catalog"');
  });
});
