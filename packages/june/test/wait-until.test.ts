// Request-scoped background work hook (#442):
//   - Route loaders (normal + streaming Suspense), resource routes, /api/<id>, and
//     /mcp actions receive `ctx.waitUntil` (and can also call ambient `waitUntil`).
//   - On Cloudflare Workers (`createWorker` / `withAssets`), `ctx.waitUntil` binds
//     to the invocation's `ExecutionContext.waitUntil` without exposing `env` or
//     other ExecutionContext methods/properties.
//   - Concurrent interleaved requests keep isolated waitUntil targets and
//     responses never wait for scheduled background tasks.
//   - Native hosts (createPipeline without options.waitUntil, createWorker without
//     ctx, createApp) fall back to a detached non-blocking promise whose
//     rejections are logged rather than left unhandled.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import React from "react";

import { ACTION_REGISTRY, defineAction } from "@junejs/core/agent";
import { resolveAgent } from "@junejs/core/config";
import type { ActionContext } from "@junejs/core/context";
import type { DocumentConfig } from "@junejs/core/document";
import { route, type BrandedRoute, type RouteContext } from "@junejs/core/route";
import { waitUntil } from "@junejs/db";

import { createApp } from "../src/app";
import { createPipeline, type RouteResolver } from "../src/pipeline";
import { createWorker, withAssets, type WorkerExecutionContext } from "../src/worker";

const docConfig: DocumentConfig = {
  site: { name: "Demo" },
  speculationRules: null,
  speculationDelivery: "inline",
  viewTransitions: false,
};

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  let settled = false;
  const promise = new Promise<T>((res, rej) => {
    resolve = (v) => {
      settled = true;
      res(v);
    };
    reject = (e) => {
      settled = true;
      rej(e);
    };
  });
  return { promise, resolve, reject, isSettled: () => settled };
}

let preexisting = new Map(ACTION_REGISTRY);

beforeEach(() => {
  preexisting = new Map(ACTION_REGISTRY);
  ACTION_REGISTRY.clear();
});

afterEach(() => {
  ACTION_REGISTRY.clear();
  for (const [id, a] of preexisting) ACTION_REGISTRY.set(id, a);
});

describe("request-scoped waitUntil on Workers (#442)", () => {
  test("route loader and resource route receive ctx.waitUntil and ambient waitUntil without leaking Worker bindings", async () => {
    let seenRouteCtxKeys: string[] = [];
    let loaderHasWaitUntil = false;
    let resourceHasWaitUntil = false;
    const scheduled: Promise<unknown>[] = [];

    const pageRoute = route({
      load: (ctx) => {
        seenRouteCtxKeys = Object.keys(ctx);
        loaderHasWaitUntil = typeof ctx.waitUntil === "function";
        const p1 = Promise.resolve("from-ctx");
        const p2 = Promise.resolve("from-ambient");
        ctx.waitUntil?.(p1);
        waitUntil(p2);
        return { ok: true, hasWaitUntil: loaderHasWaitUntil };
      },
      view: (data) => React.createElement("main", null, String((data as { ok: boolean }).ok)),
    }) as BrandedRoute;

    const worker = withAssets(
      createWorker({
        routes: { "/probe": pageRoute },
        resourceRoutes: [
          {
            pattern: "/hook",
            handler: (_req, ctx: RouteContext) => {
              resourceHasWaitUntil = typeof ctx.waitUntil === "function";
              ctx.waitUntil?.(Promise.resolve("from-resource"));
              return Response.json({ resource: true });
            },
          },
        ],
        document: docConfig,
        agent: resolveAgent({ enabled: true, api: true }),
      }),
    );

    const execCtx: WorkerExecutionContext & { passThroughOnException?: () => void; secret?: string } = {
      secret: "do-not-expose",
      passThroughOnException() {},
      waitUntil(p) {
        // Guard `this` binding exactly like workerd's ExecutionContext
        if (this !== execCtx) throw new TypeError("Illegal invocation");
        scheduled.push(p);
      },
    };

    const secretEnv = { SECRET_KEY: "top-secret" } as unknown as { ASSETS?: { fetch(r: Request): Promise<Response> } };
    const res = await worker.fetch(
      new Request("https://example.com/probe.json"),
      secretEnv,
      execCtx,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, hasWaitUntil: true });
    expect(loaderHasWaitUntil).toBe(true);
    expect(scheduled).toHaveLength(2);
    expect(await Promise.all(scheduled)).toEqual(["from-ctx", "from-ambient"]);

    // Worker bindings (`env` and extra ExecutionContext fields) stay private
    expect(seenRouteCtxKeys).not.toContain("env");
    expect(seenRouteCtxKeys).not.toContain("SECRET_KEY");
    expect(seenRouteCtxKeys).not.toContain("passThroughOnException");
    expect(seenRouteCtxKeys).not.toContain("secret");

    const hookRes = await worker.fetch(new Request("https://example.com/hook"), secretEnv, execCtx);
    expect(hookRes.status).toBe(200);
    expect(resourceHasWaitUntil).toBe(true);
    expect(scheduled).toHaveLength(3);
    expect(await scheduled[2]).toBe("from-resource");
  });

  test("streaming Suspense route loader receives bound ctx.waitUntil", async () => {
    const scheduled: Promise<unknown>[] = [];
    const streamingRoute = route({
      metadata: { title: "Stream" },
      load: (ctx) => {
        ctx.waitUntil?.(Promise.resolve("streamed-telemetry"));
        return { streamed: true };
      },
      view: (data) => React.createElement("main", null, String((data as { streamed: boolean }).streamed)),
    }) as BrandedRoute;

    const worker = createWorker({
      routes: { "/stream": streamingRoute },
      loadings: { "/stream": () => React.createElement("p", null, "loading") },
      document: docConfig,
      agent: resolveAgent(undefined),
    });

    const execCtx: WorkerExecutionContext = {
      waitUntil(p) {
        if (this !== execCtx) throw new TypeError("Illegal invocation");
        scheduled.push(p);
      },
    };

    const res = await worker.fetch(new Request("https://example.com/stream"), {}, execCtx);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("true");
    expect(scheduled).toHaveLength(1);
    expect(await scheduled[0]).toBe("streamed-telemetry");
  });

  test("defineAction receives ctx.waitUntil and ambient waitUntil on /api and /mcp (legacy + modern)", async () => {
    let seenActionCtxKeys: string[] = [];
    const scheduled: Promise<unknown>[] = [];

    defineAction({
      id: "probe",
      description: "Probe waitUntil",
      input: { type: "object", properties: { tag: { type: "string" } } },
      run: ({ tag }, ctx: ActionContext) => {
        seenActionCtxKeys = Object.keys(ctx);
        ctx.waitUntil?.(Promise.resolve(`ctx:${tag ?? "none"}`));
        waitUntil(Promise.resolve(`ambient:${tag ?? "none"}`));
        return { hasWaitUntil: typeof ctx.waitUntil === "function" };
      },
    });

    const worker = createWorker({
      routes: {},
      document: docConfig,
      agent: resolveAgent({ enabled: true, api: true, mcp: true }),
    });

    const execCtx: WorkerExecutionContext & { passThroughOnException?: () => void } = {
      passThroughOnException() {},
      waitUntil(p) {
        if (this !== execCtx) throw new TypeError("Illegal invocation");
        scheduled.push(p);
      },
    };

    // 1. REST API (/api/probe)
    const apiRes = await worker.fetch(
      new Request("https://example.com/api/probe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tag: "api" }),
      }),
      { API_TOKEN: "secret" },
      execCtx,
    );
    expect(apiRes.status).toBe(200);
    expect(await apiRes.json()).toEqual({ hasWaitUntil: true });
    expect(seenActionCtxKeys).not.toContain("env");
    expect(seenActionCtxKeys).not.toContain("passThroughOnException");

    // 2. Legacy MCP (/mcp)
    const legacyMcpRes = await worker.fetch(
      new Request("https://example.com/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "probe", arguments: { tag: "mcp-legacy" } },
        }),
      }),
      {},
      execCtx,
    );
    expect(legacyMcpRes.status).toBe(200);
    const legacyJson = (await legacyMcpRes.json()) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(legacyJson.result.content[0]!.text)).toEqual({ hasWaitUntil: true });

    // 3. Modern MCP 2026-07-28 (/mcp)
    const modernMcpRes = await worker.fetch(
      new Request("https://example.com/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": "tools/call",
          "mcp-name": "probe",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "probe",
            arguments: { tag: "mcp-modern" },
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      }),
      {},
      execCtx,
    );
    expect(modernMcpRes.status).toBe(200);
    const modernJson = (await modernMcpRes.json()) as { result: { content: Array<{ text: string }> } };
    expect(JSON.parse(modernJson.result.content[0]!.text)).toEqual({ hasWaitUntil: true });

    expect(scheduled).toHaveLength(6);
    expect(await Promise.all(scheduled)).toEqual([
      "ctx:api",
      "ambient:api",
      "ctx:mcp-legacy",
      "ambient:mcp-legacy",
      "ctx:mcp-modern",
      "ambient:mcp-modern",
    ]);
  });

  test("interleaved concurrent requests isolate waitUntil spies and responses never wait for background tasks", async () => {
    const gateA = deferred<void>();
    const pendingLoaderA = deferred<string>();
    const pendingLoaderB = deferred<string>();
    const pendingApiA = deferred<string>();
    const pendingMcpB = deferred<string>();

    const spyA: Promise<unknown>[] = [];
    const spyB: Promise<unknown>[] = [];

    const concurrentRoute = route({
      load: async (ctx) => {
        const who = ctx.url.searchParams.get("who");
        if (who === "A") {
          // Awaits while request B runs synchronously after A — AsyncLocalStorage
          // and ctx.waitUntil must stay isolated to A.
          await gateA.promise;
          ctx.waitUntil?.(pendingLoaderA.promise);
        } else {
          ctx.waitUntil?.(pendingLoaderB.promise);
        }
        return { who, hasWaitUntil: typeof ctx.waitUntil === "function" };
      },
    }) as BrandedRoute;

    defineAction({
      id: "telemetry",
      description: "Schedule background write",
      input: { type: "object", properties: { who: { type: "string" }, via: { type: "string" } } },
      run: async ({ who, via }, ctx) => {
        if (who === "A") {
          await gateA.promise;
          ctx.waitUntil?.(pendingApiA.promise);
          waitUntil(Promise.resolve("ambient-A"));
        } else {
          ctx.waitUntil?.(pendingMcpB.promise);
          waitUntil(Promise.resolve("ambient-B"));
        }
        return { who, via };
      },
    });

    const worker = createWorker({
      routes: { "/work": concurrentRoute },
      document: docConfig,
      agent: resolveAgent({ enabled: true, api: true, mcp: true }),
    });

    const execA: WorkerExecutionContext = { waitUntil: (p) => void spyA.push(p) };
    const execB: WorkerExecutionContext = { waitUntil: (p) => void spyB.push(p) };

    // Interleave loader A (paused) + loader B (completes first), then action A (paused) + MCP B
    const reqLoaderA = worker.fetch(new Request("https://example.com/work.json?who=A"), {}, execA);
    const reqLoaderB = worker.fetch(new Request("https://example.com/work.json?who=B"), {}, execB);
    const reqApiA = worker.fetch(
      new Request("https://example.com/api/telemetry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ who: "A", via: "api" }),
      }),
      {},
      execA,
    );
    const reqMcpB = worker.fetch(
      new Request("https://example.com/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "telemetry", arguments: { who: "B", via: "mcp" } },
        }),
      }),
      {},
      execB,
    );

    const [resLoaderB, resMcpB] = await Promise.all([reqLoaderB, reqMcpB]);
    expect(resLoaderB.status).toBe(200);
    expect(resMcpB.status).toBe(200);

    // Release A's await gates; responses must resolve BEFORE any pending background task settles
    gateA.resolve();
    const [resLoaderA, resApiA] = await Promise.all([reqLoaderA, reqApiA]);
    expect(resLoaderA.status).toBe(200);
    expect(resApiA.status).toBe(200);

    expect(pendingLoaderA.isSettled()).toBe(false);
    expect(pendingLoaderB.isSettled()).toBe(false);
    expect(pendingApiA.isSettled()).toBe(false);
    expect(pendingMcpB.isSettled()).toBe(false);

    // Each request's background tasks landed ONLY on its own spy
    expect(spyA).toHaveLength(3); // loaderA + apiA (ctx) + apiA (ambient)
    expect(spyB).toHaveLength(3); // loaderB + mcpB (ctx) + mcpB (ambient)
    expect(spyA).toContain(pendingLoaderA.promise);
    expect(spyA).toContain(pendingApiA.promise);
    expect(spyA).not.toContain(pendingLoaderB.promise);
    expect(spyA).not.toContain(pendingMcpB.promise);
    expect(spyB).toContain(pendingLoaderB.promise);
    expect(spyB).toContain(pendingMcpB.promise);
    expect(spyB).not.toContain(pendingLoaderA.promise);
    expect(spyB).not.toContain(pendingApiA.promise);

    // Now settle the deferred background tasks and verify they complete cleanly
    pendingLoaderA.resolve("done-loader-A");
    pendingLoaderB.resolve("done-loader-B");
    pendingApiA.resolve("done-api-A");
    pendingMcpB.resolve("done-mcp-B");
    expect((await Promise.all(spyA)).sort()).toEqual(["ambient-A", "done-api-A", "done-loader-A"]);
    expect((await Promise.all(spyB)).sort()).toEqual(["ambient-B", "done-loader-B", "done-mcp-B"]);
  });

  test("native host fallback (no ExecutionContext): response does not wait and rejections are logged", async () => {
    const bgLoader = deferred<string>();
    const bgAction = deferred<string>();
    let actionFinished = false;
    const originalError = console.error;
    const loggedErrors: unknown[][] = [];
    console.error = (...args: unknown[]) => {
      loggedErrors.push(args);
    };

    try {
      const probeRoute = route({
        load: (ctx) => {
          ctx.waitUntil?.(bgLoader.promise);
          return { hasWaitUntil: typeof ctx.waitUntil === "function" };
        },
      }) as BrandedRoute;
      defineAction({
        id: "bg",
        description: "Background action",
        input: { type: "object", properties: {} },
        run: (_, ctx) => {
          ctx.waitUntil?.(
            bgAction.promise.then((v) => {
              actionFinished = true;
              return v;
            }),
          );
          ctx.waitUntil?.(Promise.reject(new Error("native-bg-failure")));
          return { hasWaitUntil: typeof ctx.waitUntil === "function" };
        },
      });

      const resolve: RouteResolver = async (pathname) =>
        pathname === "/probe" ? { def: probeRoute, params: {}, chain: [] } : null;
      const pipeline = createPipeline({
        docConfig,
        agent: resolveAgent({ enabled: true, api: true }),
        routeList: () => ["/probe"],
        resolve,
      });

      // Native pipeline (no options.waitUntil)
      const loaderRes = await pipeline.fetch(new Request("https://example.com/probe.json"));
      expect(await loaderRes.json()).toEqual({ hasWaitUntil: true });
      expect(bgLoader.isSettled()).toBe(false);

      // Worker without ctx argument shares the same native fallback
      const worker = createWorker({
        routes: { "/probe": probeRoute },
        document: docConfig,
        agent: resolveAgent({ enabled: true, api: true }),
      });
      const apiRes = await worker.fetch(
        new Request("https://example.com/api/bg", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: "{}",
        }),
      );
      expect(await apiRes.json()).toEqual({ hasWaitUntil: true });
      expect(actionFinished).toBe(false);

      // Native app (createApp) shares the same detached fallback
      const tmp = mkdtempSync(join(tmpdir(), "june-waituntil-"));
      try {
        mkdirSync(join(tmp, "app", "probe"), { recursive: true });
        writeFileSync(
          join(tmp, "app", "probe", "page.ts"),
          `export function loader(ctx: { waitUntil?: (p: Promise<unknown>) => void }) {
  ctx.waitUntil?.(Promise.resolve("app-bg"));
  return { hasWaitUntil: typeof ctx.waitUntil === "function" };
}
`,
        );
        const app = createApp({ appDir: join(tmp, "app"), config: { site: { name: "Demo" } } });
        const appRes = await app.fetch(new Request("https://example.com/probe.json"));
        expect(appRes.status).toBe(200);
        expect(await appRes.json()).toEqual({ hasWaitUntil: true });
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }

      bgLoader.resolve("ok");
      bgAction.resolve("ok");
      await new Promise((r) => setTimeout(r, 10));
      expect(actionFinished).toBe(true);
      expect(loggedErrors.length).toBeGreaterThanOrEqual(1);
    } finally {
      console.error = originalError;
    }
  });
});
