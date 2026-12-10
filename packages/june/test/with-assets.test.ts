// withAssets is the deployed worker's outer layer: it makes prerendered pages
// (served from the ASSETS binding, bypassing the pipeline) still carry the
// agent-ready signals — Link header, Accept:markdown negotiation, token count.
import { describe, expect, test } from "bun:test";

import { withAssets } from "../src/worker";

const LINK = '</.well-known/api-catalog>; rel="api-catalog"';

// A fake ASSETS binding backed by a path→[body, contentType] map.
function fakeAssets(files: Record<string, [string, string]>) {
  return {
    fetch: async (req: Request) => {
      // Mimic Cloudflare's asset resolution: `/why` → `/why.html`, `/` → `/index.html`.
      const p = new URL(req.url).pathname;
      const hit = files[p] ?? files[`${p}.html`] ?? files[`${p === "/" ? "" : p}/index.html`];
      return hit
        ? new Response(hit[0], { status: 200, headers: { "content-type": hit[1] } })
        : new Response("not found", { status: 404 });
    },
  };
}

const pipeline = { fetch: async () => new Response("DYNAMIC", { status: 200 }) };
const get = (path: string, headers?: Record<string, string>) =>
  new Request(`https://x${path}`, { headers });

describe("withAssets", () => {
  const env = {
    ASSETS: fakeAssets({
      "/index.html": ["<html><body>home</body></html>", "text/html; charset=utf-8"],
      "/index.md": ["# Home\n", "text/markdown"],
      "/why.html": ["<html><body>why</body></html>", "text/html; charset=utf-8"],
    }),
  };
  const worker = withAssets(pipeline, { link: LINK });

  test("Accept: text/markdown on the homepage serves the prerendered .md asset", async () => {
    const res = await worker.fetch(get("/", { accept: "text/markdown" }), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(res.headers.get("x-markdown-tokens")).toBeTruthy();
    expect(res.headers.get("link")).toBe(`${LINK}, <https://x/>; rel="canonical"`);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.text()).toContain("# Home");
  });

  test("a prerendered HTML page gets the Link header injected", async () => {
    const res = await worker.fetch(get("/why"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("link")).toBe(LINK);
  });

  test("a request with no matching asset falls through to the pipeline", async () => {
    const res = await worker.fetch(get("/api/dynamic"), env);
    expect(await res.text()).toBe("DYNAMIC");
  });

  test("Accept: text/markdown with no prerendered .md falls through to the pipeline", async () => {
    const res = await worker.fetch(get("/api/dynamic", { accept: "text/markdown" }), env);
    expect(await res.text()).toBe("DYNAMIC");
  });

  // One URL, two bodies chosen by Accept — a cache that ignores Accept hands an
  // agent the HTML (or a browser the Markdown).
  test("both variants of a page path carry Vary: Accept", async () => {
    const md = await worker.fetch(get("/", { accept: "text/markdown" }), env);
    expect(md.headers.get("vary")).toBe("accept");
    const html = await worker.fetch(get("/why"), env);
    expect(html.headers.get("vary")).toBe("accept");
  });

  test("Vary: Accept merges with the asset layer's own Vary", async () => {
    const assets = {
      fetch: async () =>
        new Response("<html></html>", { headers: { "content-type": "text/html", vary: "Accept-Encoding" } }),
    };
    const res = await withAssets(pipeline).fetch(get("/why"), { ASSETS: assets });
    expect(res.headers.get("vary")).toBe("Accept-Encoding, accept");
  });

  // /docs/index is its own route (twin: /docs/index.md). With no /docs.md asset
  // (dynamic /docs, or md = false), Accept: text/markdown /docs must reach the
  // pipeline — never be answered with the /docs/index page's markdown.
  test("a nested index route's .md is never served for its parent path", async () => {
    const assets = fakeAssets({ "/docs/index.md": ["# docs/index page\n", "text/markdown"] });
    const res = await withAssets(pipeline).fetch(get("/docs", { accept: "text/markdown" }), { ASSETS: assets });
    expect(await res.text()).toBe("DYNAMIC");
  });

  // A prerendered route with md = false has an HTML asset but no .md. A client
  // that PREFERS markdown must get the pipeline's answer (404 for the disabled
  // projection), not the HTML it ranked lower; one that prefers HTML gets the asset.
  describe("md-disabled prerendered route", () => {
    const assets = fakeAssets({ "/plain.html": ["<html>plain</html>", "text/html; charset=utf-8"] });
    const md404 = {
      fetch: async () => new Response("# 404 — Not found\n", { status: 404, headers: { "content-type": "text/markdown" } }),
    };
    const w = withAssets(md404);

    test("pure markdown Accept → the pipeline's 404, not the HTML asset", async () => {
      const res = await w.fetch(get("/plain", { accept: "text/markdown" }), { ASSETS: assets });
      expect(res.status).toBe(404);
      expect(await res.text()).toBe("# 404 — Not found\n");
    });

    test("markdown preferred over HTML → still the pipeline", async () => {
      const res = await w.fetch(get("/plain", { accept: "text/markdown, text/html;q=0.9" }), { ASSETS: assets });
      expect(res.status).toBe(404);
    });

    test("HTML preferred over markdown → the HTML asset", async () => {
      const res = await w.fetch(get("/plain", { accept: "text/html, text/markdown;q=0.5" }), { ASSETS: assets });
      expect(res.status).toBe(200);
      expect(await res.text()).toBe("<html>plain</html>");
    });
  });

  // Every negotiated target gets its own representation or the pipeline's
  // answer — never the prerendered HTML document.
  describe("json and fragment targets on a prerendered page", () => {
    const assets = fakeAssets({
      "/why.html": ["<!DOCTYPE html><html><body><div data-june-root>why</div></body></html>", "text/html"],
      "/data.html": ["<html>data</html>", "text/html"],
      "/data.json": ['{"n":1}', "application/json"],
    });
    const echo = { fetch: async (req: Request) => new Response(`PIPELINE ${req.headers.get("accept")}`) };
    const w = withAssets(echo, { link: LINK });

    test("Accept: application/json → the prerendered .json asset (a json() route)", async () => {
      const res = await w.fetch(get("/data", { accept: "application/json" }), { ASSETS: assets });
      expect(await res.text()).toBe('{"n":1}');
      expect(res.headers.get("content-type")).toBe("application/json");
      expect(res.headers.get("vary")).toBe("accept");
      expect(res.headers.get("link")).toBe(`${LINK}, <https://x/data>; rel="canonical"`);
      expect(res.headers.get("x-robots-tag")).toBe("noindex, follow");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Accept: application/json with no .json asset → the pipeline, not the HTML", async () => {
      const res = await w.fetch(get("/why", { accept: "application/json" }), { ASSETS: assets });
      expect(await res.text()).toBe("PIPELINE application/json");
    });

    // The client router morphs the response body in as [data-june-root]'s INNER
    // html; the HTML asset is a whole document (nested root, head tags in body).
    test("the soft-nav fragment Accept → the pipeline's fragment, not the document asset", async () => {
      const res = await w.fetch(get("/why", { accept: "text/vnd.june.fragment+html" }), { ASSETS: assets });
      expect(await res.text()).toBe("PIPELINE text/vnd.june.fragment+html");
    });

    test("a browser's Accept still gets the HTML asset", async () => {
      const res = await w.fetch(
        get("/why", { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }),
        { ASSETS: assets },
      );
      expect(await res.text()).toContain("data-june-root");
    });

    test("HEAD with a markdown Accept → the pipeline, not the HTML asset", async () => {
      const res = await w.fetch(new Request("https://x/why", { method: "HEAD", headers: { accept: "text/markdown" } }), {
        ASSETS: assets,
      });
      expect(await res.text()).toBe("PIPELINE text/markdown");
    });
  });

  test("HTML preferred over markdown on a page WITH a .md asset → the HTML asset", async () => {
    const res = await worker.fetch(get("/", { accept: "text/html, text/markdown;q=0.5" }), env);
    expect(res.headers.get("content-type")).toContain("text/html");
  });

  test("a file asset (extension) gets no Vary: Accept", async () => {
    const assets = fakeAssets({ "/logo.svg": ["<svg/>", "image/svg+xml"] });
    const res = await withAssets(pipeline).fetch(get("/logo.svg"), { ASSETS: assets });
    expect(res.headers.get("vary")).toBeNull();
  });

  test("no ASSETS binding → transparent pass-through to the pipeline", async () => {
    const res = await withAssets(pipeline, { link: LINK }).fetch(get("/why"), {});
    expect(await res.text()).toBe("DYNAMIC");
  });
});

// On workerd, handing the incoming Request to env.ASSETS.fetch() transfers its body
// stream: a 404 from assets then leaves the pipeline a Request whose body is already
// used, so POST /mcp answered -32700 "Parse error" and actions lost their input — but
// only when deployed (the Bun dev host has no ASSETS). This fake models that: it
// drains any body it's handed, and records every method it was asked to serve.
describe("withAssets: non-GET requests keep their body", () => {
  function drainingAssets() {
    const methods: string[] = [];
    return {
      methods,
      binding: {
        fetch: async (req: Request) => {
          methods.push(req.method);
          if (req.body) await req.text(); // the binding consumes the stream, as on workerd
          return new Response("not found", { status: 404 });
        },
      },
    };
  }
  // The pipeline echoes the body it receives — or reports that it had none left.
  const echo = {
    fetch: async (req: Request) => (req.bodyUsed ? new Response("BODY ALREADY USED", { status: 500 }) : new Response(await req.text())),
  };
  const rpc = '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}';

  test("POST /mcp reaches the pipeline with its JSON body intact", async () => {
    const assets = drainingAssets();
    const req = new Request("https://x/mcp", { method: "POST", headers: { "content-type": "application/json" }, body: rpc });
    const res = await withAssets(echo, { link: LINK }).fetch(req, { ASSETS: assets.binding });
    expect(await res.text()).toBe(rpc);
    expect(assets.methods).toEqual([]); // assets never see a write — they only serve reads
  });

  for (const method of ["PUT", "PATCH", "DELETE"]) {
    test(`${method} bypasses the assets and keeps its body`, async () => {
      const assets = drainingAssets();
      const req = new Request("https://x/some/action", { method, body: "payload" });
      const res = await withAssets(echo).fetch(req, { ASSETS: assets.binding });
      expect(await res.text()).toBe("payload");
      expect(assets.methods).toEqual([]);
    });
  }

  test("GET and HEAD are still served from the assets first", async () => {
    const assets = drainingAssets();
    const worker = withAssets(echo);
    await worker.fetch(get("/why"), { ASSETS: assets.binding });
    await worker.fetch(new Request("https://x/why", { method: "HEAD" }), { ASSETS: assets.binding });
    expect(assets.methods).toEqual(["GET", "HEAD"]);
  });
});

describe("withAssets: twin SEO headers and edge-cache safety", () => {
  test("Step 1 overrides any ASSETS Cache-Control with private, no-store", async () => {
    const assets = {
      fetch: async () =>
        new Response("# Home\n", {
          status: 200,
          headers: { "content-type": "text/markdown", "cache-control": "public, max-age=3600" },
        }),
    };
    const w = withAssets(pipeline, { link: LINK });
    const res = await w.fetch(get("/", { accept: "text/markdown" }), { ASSETS: assets });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(res.headers.get("link")).toBe(`${LINK}, <https://x/>; rel="canonical"`);

    const jsonAssets = {
      fetch: async () =>
        new Response('{"ok":true}', {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" },
        }),
    };
    const jsonRes = await withAssets(pipeline).fetch(get("/data", { accept: "application/json" }), { ASSETS: jsonAssets });
    expect(jsonRes.headers.get("cache-control")).toBe("private, no-store");
    expect(jsonRes.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(jsonRes.headers.get("link")).toBe('<https://x/data>; rel="canonical"');
  });

  test("Step 2 direct twin assets emit X-Robots-Tag and canonical Link while preserving Cache-Control", async () => {
    const assets = {
      fetch: async (req: Request) => {
        const p = new URL(req.url).pathname;
        if (p === "/index.md" || p === "/why.md") {
          return new Response("# Twin\n", {
            status: 200,
            headers: { "content-type": "text/markdown", "cache-control": "public, max-age=3600" },
          });
        }
        if (p === "/data.json") {
          return new Response('{"n":1}', {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "public, max-age=600" },
          });
        }
        return new Response("not found", { status: 404 });
      },
    };
    const w = withAssets(pipeline, { link: LINK });

    const homeMd = await w.fetch(get("/index.md"), { ASSETS: assets });
    expect(homeMd.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(homeMd.headers.get("link")).toBe('<https://x/>; rel="canonical"');
    expect(homeMd.headers.get("cache-control")).toBe("public, max-age=3600");

    const whyMd = await w.fetch(get("/why.md"), { ASSETS: assets });
    expect(whyMd.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(whyMd.headers.get("link")).toBe('<https://x/why>; rel="canonical"');
    expect(whyMd.headers.get("cache-control")).toBe("public, max-age=3600");

    const dataJson = await w.fetch(get("/data.json"), { ASSETS: assets });
    expect(dataJson.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(dataJson.headers.get("link")).toBe('<https://x/data>; rel="canonical"');
    expect(dataJson.headers.get("cache-control")).toBe("public, max-age=600");
  });

  test("twinRobots: false omits X-Robots-Tag while keeping canonical Link", async () => {
    const assets = fakeAssets({
      "/index.md": ["# Home\n", "text/markdown"],
      "/why.md": ["# Why\n", "text/markdown"],
    });
    const w = withAssets(pipeline, { twinRobots: false });

    const step1 = await w.fetch(get("/", { accept: "text/markdown" }), { ASSETS: assets });
    expect(step1.headers.get("x-robots-tag")).toBeNull();
    expect(step1.headers.get("link")).toBe('<https://x/>; rel="canonical"');

    const step2 = await w.fetch(get("/why.md"), { ASSETS: assets });
    expect(step2.headers.get("x-robots-tag")).toBeNull();
    expect(step2.headers.get("link")).toBe('<https://x/why>; rel="canonical"');
  });

  test("siteOrigin and basePath override canonical origin and subpath", async () => {
    const assets = fakeAssets({
      "/index.md": ["# Home\n", "text/markdown"],
      "/why.md": ["# Why\n", "text/markdown"],
    });
    const w = withAssets(pipeline, { siteOrigin: "https://docs.example", basePath: "/docs" });

    const home = await w.fetch(get("/", { accept: "text/markdown" }), { ASSETS: assets });
    expect(home.headers.get("link")).toBe('<https://docs.example/docs/>; rel="canonical"');

    const why = await w.fetch(get("/why.md"), { ASSETS: assets });
    expect(why.headers.get("link")).toBe('<https://docs.example/docs/why>; rel="canonical"');
  });

  test("non-twin JSON/MD assets (/.well-known/*, /openapi.json, excludeTwins) get no twin headers", async () => {
    const assets = fakeAssets({
      "/.well-known/ai-catalog.json": ["{}", "application/json"],
      "/openapi.json": ["{}", "application/json"],
      "/data/sample.json": ['{"sample":true}', "application/json"],
      "/notes/raw.md": ["# Raw", "text/markdown"],
    });
    const w = withAssets(pipeline, { excludeTwins: ["/data/sample.json", "/notes/raw.md"] });

    for (const path of ["/.well-known/ai-catalog.json", "/openapi.json", "/data/sample.json", "/notes/raw.md"]) {
      const res = await w.fetch(get(path), { ASSETS: assets });
      expect(res.status).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBeNull();
      expect(res.headers.get("link")).toBeNull();
    }
  });

  test("Step 1 skips excluded public files (/data/sample + Accept: application/json falls through to pipeline)", async () => {
    const assets = fakeAssets({
      "/data/sample.json": ['{"sample":true}', "application/json"],
      "/notes/raw.md": ["# Raw", "text/markdown"],
    });
    const w = withAssets(pipeline, { excludeTwins: ["/data/sample.json", "/notes/raw.md"] });

    const jsonRes = await w.fetch(get("/data/sample", { accept: "application/json" }), { ASSETS: assets });
    expect(await jsonRes.text()).toBe("DYNAMIC");
    expect(jsonRes.headers.get("x-robots-tag")).toBeNull();
    expect(jsonRes.headers.get("link")).toBeNull();

    const mdRes = await w.fetch(get("/notes/raw", { accept: "text/markdown" }), { ASSETS: assets });
    expect(await mdRes.text()).toBe("DYNAMIC");
  });

  test("twinCanonicals honors prerender metadata.canonical and noindex overrides in both Step 1 and Step 2", async () => {
    const assets = fakeAssets({
      "/alias.md": ["# Alias\n", "text/markdown"],
      "/ext.json": ['{"ext":true}', "application/json"],
      "/secret.md": ["# Secret\n", "text/markdown"],
    });
    const w = withAssets(pipeline, {
      siteOrigin: "https://site.example",
      basePath: "/sub",
      twinCanonicals: {
        "/alias.md": "/preferred",
        "/ext.json": "https://other.example/p",
        "/secret.md": null,
      },
    });

    const aliasStep1 = await w.fetch(get("/alias", { accept: "text/markdown" }), { ASSETS: assets });
    expect(aliasStep1.headers.get("link")).toBe('<https://site.example/sub/preferred>; rel="canonical"');
    const aliasStep2 = await w.fetch(get("/alias.md"), { ASSETS: assets });
    expect(aliasStep2.headers.get("link")).toBe('<https://site.example/sub/preferred>; rel="canonical"');

    const extStep1 = await w.fetch(get("/ext", { accept: "application/json" }), { ASSETS: assets });
    expect(extStep1.headers.get("link")).toBe('<https://other.example/p>; rel="canonical"');
    const extStep2 = await w.fetch(get("/ext.json"), { ASSETS: assets });
    expect(extStep2.headers.get("link")).toBe('<https://other.example/p>; rel="canonical"');

    const secretStep1 = await w.fetch(get("/secret", { accept: "text/markdown" }), { ASSETS: assets });
    expect(secretStep1.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(secretStep1.headers.get("link")).toBeNull();
    const secretStep2 = await w.fetch(get("/secret.md"), { ASSETS: assets });
    expect(secretStep2.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(secretStep2.headers.get("link")).toBeNull();
  });
});
