// End-to-end against the examples/i18n fixture: the whole i18n stack on one app —
// URL→locale resolution, ctx.locale, per-locale content with fallback, dynamic
// <html lang>, hreflang alternates, and the localized sitemap. Proves the pieces
// compose (each is unit-tested separately; this is the integration contract).

import { beforeAll, describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

import { createApp, type JuneApp } from "../src/app";
import { loadJuneConfig } from "../src/config-loader";

const APP_DIR = fileURLToPath(new URL("../../../examples/i18n/app", import.meta.url));

let app: JuneApp;
const get = (path: string, headers?: Record<string, string>) =>
  app.fetch(new Request(`http://june.test${path}`, { headers }));

beforeAll(async () => {
  const config = await loadJuneConfig(APP_DIR);
  app = createApp({ appDir: APP_DIR, config });
  await app.warmup();
});

describe("locale routing + per-locale content", () => {
  test("the default locale serves the flat content at the unprefixed URL", async () => {
    const html = await (await get("/docs/intro")).text();
    expect(html).toContain('<html lang="en">'); // ctx.locale = en
    expect(html).toContain('<h1 id="introduction">Introduction</h1>'); // the flat default file
    expect(html).not.toContain("Einführung");
  });

  test("a sub-path locale strips the prefix and serves its variant", async () => {
    const html = await (await get("/de/docs/intro")).text();
    expect(html).toContain('<html lang="de">'); // ctx.locale = de (prefix stripped)
    expect(html).toContain('<h1 id="einführung">Einführung</h1>'); // the German variant, not the default
    expect(html).not.toContain(">Introduction</h1>");
  });

  test("the .md projection is the resolved locale's authored source", async () => {
    const md = await (await get("/de/docs/intro.md")).text();
    expect(md).toContain("title: Einführung");
    expect(md.startsWith("---")).toBe(true);
  });

  test("a locale domain can fall back to English content while retaining its locale", async () => {
    const url = "http://june-fr.example/docs/intro";
    const html = await (await app.fetch(new Request(url))).text();
    expect(html).toContain('<html lang="fr">');
    expect(await (await app.fetch(new Request(url + ".json"))).json()).toMatchObject({ locale: "fr" });
    expect(await (await app.fetch(new Request(url + ".md"))).text()).toContain("title: Introduction");
    expect(html).toContain('<h1 id="introduction">Introduction</h1>');
  });
});

describe("document head", () => {
  test("the resolved locale drives <html lang>", async () => {
    expect(await (await get("/")).text()).toContain('<html lang="en">');
    expect(await (await get("/de")).text()).toContain('<html lang="de">'); // /de → home, German
  });

  test("hreflang alternates list every locale + x-default", async () => {
    const html = await (await get("/docs/intro")).text();
    expect(html).toContain('rel="alternate" hrefLang="de" href="http://june.test/de/docs/intro"');
    expect(html).toContain('rel="alternate" hrefLang="fr" href="http://june-fr.example/docs/intro"');
    expect(html).toContain('hrefLang="x-default" href="http://june.test/docs/intro"');
  });
});

describe("ICU messages (typed t, compiled)", () => {
  test("the default locale formats from messages/en.json", async () => {
    const html = await (await get("/greet")).text();
    expect(html).toContain("Hello, Ada!"); // {name} interpolation
    expect(html).toContain("3 items"); // plural → other
  });

  test("a sub-path locale formats from its catalog, plural in its language", async () => {
    const html = await (await get("/de/greet")).text();
    expect(html).toContain("Hallo, Ada!");
    expect(html).toContain("3 Einträge"); // de plural → other
  });
});

describe("sitemap", () => {
  test("each url carries xhtml:link hreflang alternates", async () => {
    const xml = await (await get("/sitemap.xml")).text();
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain('hreflang="de"');
    expect(xml).toContain('href="http://june-fr.example/"'); // fr home, absolute on its domain
  });
});

test("the sitemap's German greeting stays German across projections and reader preferences", async () => {
  const sitemap = await (await get("/sitemap.xml")).text();
  const page = "/de/greet";
  expect(sitemap).toContain(`<loc>http://june.test${page}</loc>`);
  const readers: Record<string, string>[] = [
    { "accept-language": "en" },
    { "accept-language": "de", cookie: "june-locale=en" },
  ];
  for (const headers of readers) {
    const html = await get(page, headers);
    const md = await get(page + ".md", headers);
    const json = await get(page + ".json", headers);
    expect([html.status, md.status, json.status]).toEqual([200, 200, 200]);
    const document = await html.text();
    expect(document).toContain('<html lang="de">');
    expect(document).toContain(`rel="canonical" href="http://june.test${page}"`);
    expect(document).toContain("Hallo, Ada!");
    expect(await md.text()).toContain('"locale": "de"');
    expect(await json.json()).toEqual({ locale: "de" });
  }
});
