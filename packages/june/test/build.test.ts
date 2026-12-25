// `june build` produces a workerd-ready bundle from the fixture, and the
// prerendered output renders THROUGH the worker — so what ships is what the
// parity test verified. Runs the real Rolldown build once (≈1.5s).

import { beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { encodePublicPath, juneBuild, workerName, type BuildResult } from "../src/build";
import { juneDeploy } from "../src/deploy";

describe("workerName (wrangler-valid name from a package/dir name)", () => {
  test("a SCOPED package name drops its scope (no leading dash → wrangler accepts it)", () => {
    expect(workerName("@kurajs/example-docs")).toBe("example-docs"); // was "-kurajs-example-docs"
    expect(workerName("@acme/My App")).toBe("my-app");
  });
  test("plain names pass through; punctuation collapses; edges trim; empty → fallback", () => {
    expect(workerName("website")).toBe("website");
    expect(workerName("My_Cool.Site")).toBe("my-cool-site");
    expect(workerName("--weird--")).toBe("weird");
    expect(workerName("@scope/___")).toBe("app");
  });
  test("the result is always a valid wrangler worker name", () => {
    const ok = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
    for (const n of ["@kurajs/example-docs", "website", "@a/b c", "...", "Foo"]) {
      expect(workerName(n)).toMatch(ok);
    }
  });
});
import { createApp } from "../src/app";
import { loadJuneConfig } from "../src/config-loader";

const ROOT = fileURLToPath(new URL("../../../examples/basic", import.meta.url));
const DIST = join(ROOT, "dist");

let result: BuildResult;

beforeAll(async () => {
  result = await juneBuild(ROOT);
});

describe("juneBuild()", () => {
  test("reports the frozen route + content shape", () => {
    expect(result.routes).toContain("/");
    expect(result.routes).toContain("/users");
    expect(result.dynamicRoutes).toContain("/posts/[slug]");
    expect(result.contentCollections).toContain("posts");
    expect(result.prerendered).toContain("/");
  });

  test("emits a self-contained worker bundle", async () => {
    expect(existsSync(result.outFile)).toBe(true);
    const code = await readFile(result.outFile, "utf8");
    expect(code.length).toBeGreaterThan(1000);
    // The worker graph must not statically import node:* (reminder #4): the only
    // host touch is cache's non-literal "bun" specifier, left external.
    expect(/from\s*["']node:/.test(code)).toBe(false);
  });

  test("writes a wrangler config with nodejs_compat + assets", async () => {
    const wrangler = JSON.parse(await readFile(join(DIST, "wrangler.jsonc"), "utf8"));
    expect(wrangler.main).toBe("./worker.js");
    expect(wrangler.compatibility_flags).toContain("nodejs_compat");
    expect(wrangler.assets.directory).toBe("./assets");
  });

  test("prerenders / THROUGH the worker — render-equivalent to the dev home", async () => {
    const indexHtml = await readFile(join(DIST, "assets", "index.html"), "utf8");
    expect(indexHtml).toContain(`<meta charSet="utf-8"/>`);
    expect(indexHtml).toContain("Hello from June");

    const dev = createApp({ appDir: join(ROOT, "app"), config: await loadJuneConfig(ROOT) });
    const devHome = await (await dev.fetch(new Request("https://prerender.june/"))).text();
    // Render structure is identical; only the hashed asset HREFs differ (build
    // hashes for immutable caching, dev keeps stable URLs). Normalize the hash
    // out and the documents are byte-equal — parity is about render, not caching.
    const unhash = (h: string) => h.replace(/\/_june\/(client|global)\.[a-f0-9]{8}\.(js|css)/g, "/_june/$1.$2");
    expect(unhash(indexHtml)).toBe(devHome);
  });

  test("bundles app/_client.tsx into a content-hashed /_june/client.<hash>.js (NODE_ENV baked)", async () => {
    const name = (await readdir(join(DIST, "assets", "_june"))).find((f) => /^client\.[a-f0-9]{8}\.js$/.test(f));
    expect(name).toBeTruthy(); // hashed, not the stable dev name
    const clientJs = await readFile(join(DIST, "assets", "_june", name!), "utf8");
    expect(clientJs).toContain("june-island"); // the hydration runtime is in there
    expect(clientJs).not.toContain("process.env.NODE_ENV"); // browsers have no process
  });

  test("the frozen document loads the hashed client bundle (prerendered pages included)", async () => {
    const indexHtml = await readFile(join(DIST, "assets", "index.html"), "utf8");
    expect(indexHtml).toMatch(/<script type="module" src="\/_june\/client\.[a-f0-9]{8}\.js">/);
  });

  test("writes the default PNG icons, byte-equal to what dev serves, and links them", async () => {
    // examples/basic has no icon of its own, so June generates the set ("June
    // Basic" → J, bundled Inter: no network).
    const dev = createApp({ appDir: join(ROOT, "app"), config: await loadJuneConfig(ROOT) });
    for (const [file, type] of [
      ["apple-touch-icon.png", "image/png"],
      ["icon.png", "image/png"],
      ["favicon.ico", "image/x-icon"],
      ["icon-192.png", "image/png"],
      ["icon-512.png", "image/png"],
    ] as const) {
      const built = new Uint8Array(await readFile(join(DIST, "assets", file)));
      const res = await dev.fetch(new Request(`https://prerender.june/${file}`));
      expect(res.headers.get("content-type")).toBe(type);
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(built);
    }
    const indexHtml = await readFile(join(DIST, "assets", "index.html"), "utf8");
    expect(indexHtml).toContain(`<link rel="icon" href="/icon.png" type="image/png" sizes="32x32"/>`);
    expect(indexHtml).toContain(`<link rel="apple-touch-icon" href="/apple-touch-icon.png"/>`);
    expect(indexHtml).toContain(`<link rel="manifest" href="/manifest.webmanifest"/>`);
    // The worker (not an asset) answers the manifest, same bytes as dev.
    const mod = (await import(`${result.outFile}?manifest`)) as { default: { fetch(r: Request): Promise<Response> } };
    const built = await mod.default.fetch(new Request("https://june.test/manifest.webmanifest"));
    const devManifest = await dev.fetch(new Request("https://june.test/manifest.webmanifest"));
    expect(built.headers.get("content-type")).toBe("application/manifest+json");
    expect(await built.text()).toBe(await devManifest.text());
  });

  test("the bundled worker executes and serves /", async () => {
    const mod = (await import(`${result.outFile}?t=${result.routes.length}`)) as {
      default: { fetch(r: Request): Promise<Response> };
    };
    const res = await mod.default.fetch(new Request("https://june.test/"));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Hello from June");
  });

  test("encodePublicPath encodes spaces, Unicode, literal %, ?, and # to match URL.pathname", () => {
    expect(encodePublicPath("data/my sample.json")).toBe("/data/my%20sample.json");
    expect(encodePublicPath("notes/中文.md")).toBe("/notes/%E4%B8%AD%E6%96%87.md");
    expect(encodePublicPath("reports/50%.json")).toBe("/reports/50%25.json");
    expect(encodePublicPath("reports/100%20.json")).toBe("/reports/100%2520.json");
    expect(encodePublicPath("q?a#b.json")).toBe("/q%3Fa%23b.json");
  });

  test("generated worker entry wires siteOrigin, twinRobots, basePath, encoded excludeTwins, and twinCanonicals", async () => {
    const pkgDir = fileURLToPath(new URL("..", import.meta.url));
    const appDir = await mkdtemp(join(pkgDir, ".tmp-build-twins-"));
    try {
      await mkdir(join(appDir, "app", "alias"), { recursive: true });
      await mkdir(join(appDir, "app", "secret"), { recursive: true });
      await mkdir(join(appDir, "public", "data"), { recursive: true });
      await writeFile(
        join(appDir, "app", "page.tsx"),
        `export default function Home() { return <main>Hi</main>; }\n`,
      );
      await writeFile(
        join(appDir, "app", "alias", "page.tsx"),
        `export const prerender = true;
        export const metadata = { title: "Alias", canonical: "/preferred" };
        export default function Alias() { return <main>Alias</main>; }\n`,
      );
      await writeFile(
        join(appDir, "app", "secret", "page.tsx"),
        `export const prerender = true;
        export const metadata = { title: "Secret", robots: "noindex" };
        export default function Secret() { return <main>Secret</main>; }\n`,
      );
      await writeFile(join(appDir, "public", "data", "my sample.json"), '{"ok":true}\n');
      await writeFile(join(appDir, "public", "data", "50%.md"), "# 50%\n");
      await writeFile(
        join(appDir, "june.config.js"),
        `export default {
          site: { name: "Twins", url: "https://twins.example/" },
          basePath: "/sub",
          agent: { twinRobots: false },
        };\n`,
      );
      await juneBuild(appDir);
      const entry = await readFile(join(appDir, ".june", "worker-entry.tsx"), "utf8");
      expect(entry).toContain('siteOrigin: "https://twins.example"');
      expect(entry).toContain("twinRobots: false");
      expect(entry).toContain('basePath: "/sub"');
      expect(entry).toContain('"/data/my%20sample.json"');
      expect(entry).toContain('"/data/50%25.md"');
      expect(entry).toContain('"/alias.md":"/preferred"');
      expect(entry).toContain('"/secret.md":null');
    } finally {
      await rm(appDir, { recursive: true, force: true });
    }
  });
});

test("a prerendered page that negotiates must reach the worker for its redirect (#423)", async () => {
  const root = await mkdtemp(join(fileURLToPath(new URL("..", import.meta.url)), ".tmp-locale-redirect-"));
  try {
    await mkdir(join(root, "app", "about"), { recursive: true });
    await writeFile(join(root, "app/about/page.tsx"),
      'export const prerender = true; export default function About() { return <main>About</main>; }');
    await writeFile(join(root, "june.config.ts"), `export default {
      i18n: { defaultLocale: "en", locales: { en: {}, de: { path: "/de" } },
        prefixDefaultLocale: true, redirectUnownedPaths: true }
    };`);
    const built = await juneBuild(root);
    expect(built.prerendered).not.toContain("/about");
    expect(existsSync(join(root, "dist/assets/about.html"))).toBe(false);
    const { default: worker } = await import(built.outFile);
    const res = await worker.fetch(new Request("https://example.com/about", {
      headers: { "accept-language": "de" },
    }));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/de/about");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("absent optional parameters still use dynamic locale listings in dev and the bundle (#423)", async () => {
  const root = await mkdtemp(join(fileURLToPath(new URL("..", import.meta.url)), ".tmp-optional-locale-"));
  try {
    const appDir = join(root, "app");
    for (const [name, segment] of [["posts", "[[slug]]"], ["docs", "[[...rest]]"]] as const) {
      const dir = join(appDir, name, segment);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, "page.tsx"), `
        export const llms = [{ path: "/de/${name}" }];
        export function loader({ locale }) {
          if (locale !== "de") throw new Error("missing translation");
          return { locale };
        }
        export default function Page() { return <main>Hallo</main>; }
      `);
    }
    await writeFile(join(root, "june.config.ts"), `export default {
      i18n: { defaultLocale: "en", locales: { en: {}, de: { path: "/de" } },
        prefixDefaultLocale: true, redirectUnownedPaths: true }
    };`);
    const dev = createApp({ appDir, config: await loadJuneConfig(root) });
    const { default: worker } = await import((await juneBuild(root)).outFile);
    for (const app of [dev, worker]) {
      for (const path of ["/posts", "/docs", "/posts.md", "/docs.json"]) {
        const res = await app.fetch(new Request("https://example.com" + path, { headers: { "accept-language": "en" } }));
        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe("/de" + path);
        const final = await app.fetch(new Request("https://example.com/de" + path));
        expect(final.status).toBe(200);
        expect(await final.text()).toContain(path.includes(".") ? '"de"' : "Hallo");
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

describe("juneDeploy()", () => {
  test("rejects an unknown deploy target before any build/wrangler call", async () => {
    // The target check is the adapter seam: it runs FIRST, so an invalid target
    // throws without touching the network — that is what we assert (a real
    // wrangler --dry-run needs network + auth and isn't a unit test).
    const dir = await mkdtemp(join(tmpdir(), "june-deploy-"));
    await writeFile(join(dir, "june.config.js"), `export default { deploy: { target: "bogus" } };\n`);
    await expect(juneDeploy(dir)).rejects.toThrow("unknown deploy target: bogus");
  });
});
