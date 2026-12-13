---
title: "The data model"
nav: "Data model"
description: Resources are declared, not wired. db / kv / blob ride an ambient scope — never ctx, which is identity only. Bring Juno or your own.
date: 2026-06-13
section: Concepts
order: "13"
sources: [packages/db/**, packages/juno/**]
---
## Declared, not wired

Data is a declaration. Naming a resource in `june.config.ts` enables it — omit
it and it doesn't exist; an unused one compiles away. Each gets a zero-config
local default in `june dev` and a deploy binding on each server target (a
static target has no runtime, so it rejects data resources at build time).

```ts
// june.config.ts
import { defineJune } from "@junejs/core/config";
import { sqlite } from "@junejs/server/db";

export default defineJune({
  resources: {
    db: sqlite(), // dev: ./.june/dev.sqlite · deploy: D1 / Turso
  },
});
```

## `db` is ambient — never on `ctx`

You reach a resource with an **ambient** handle. There is no request object to
thread:

```ts
import { db } from "@junejs/db";

// the SAME import works in a loader, a view, a defineAction(), or a plain
// model file three calls deep — nothing to pass down.
const users = await db.query("select id, name from users order by id");
```

Keeping `db` off `ctx` is deliberate — it's the line that makes the whole model
coherent:

> **`ctx` is identity; `db` / `kv` / `blob` are capability.** `ctx` answers
> *who is calling* (user, session, url, params) — what authorization needs. The
> resources answer *what tools exist*. Mixing them onto one object forces every
> helper to thread `ctx` just to touch the database (the Express `req.db`
> anti-pattern). Instead the host runs each request inside a scope that holds
> the opened resources, and `db` / `kv` / `blob` read it through
> `AsyncLocalStorage` — so domain code never sees the request, and stays
> edge-safe (the async context loads lazily; nothing pulls a static `node:*`
> into the worker).

This is why an agent and a human run identical data code: there is no `ctx` to
thread or mock, and the authorization that matters lives in one place —
`run(input, ctx)` (see [Auth & the scoped principal](/docs/concept-auth)).

## Services June doesn't model

`db` / `kv` / `blob` are the resources June models. For everything else an app
reaches for — Vectorize, Workers AI, a ledger writer, a signing secret — the
same scope carries an app-defined **`services`** bag, read ambiently with
`currentServices()`:

```ts
import { currentServices } from "@junejs/db";

type AppServices = { retriever: Retriever };

// Soft read: undefined outside a scope or when no bag was seeded — so the app
// wraps this in its own typed accessor that decides whether a missing service
// throws. Works anywhere the scope is active: a loader, an action, an agent tool.
const retriever = currentServices<AppServices>()?.retriever;
```

The host seeds the bag at each isolate entry from that isolate's `env`, so the
app builds it where `env` lives and types it at the read — `@junejs/db` carries
it opaquely and never inspects it. A tool reaches these resources with neither a
module-global setter nor an `env` on `ctx`.

## Background work with `waitUntil`

When a route loader, resource route, or `defineAction()` (`/api` or `/mcp`)
needs to schedule short asynchronous work after the response is sent — such as
writing telemetry or audit logs — use `ctx.waitUntil` or the ambient
`waitUntil()` helper from `@junejs/db` (or `@junejs/server`):

```ts
import { waitUntil } from "@junejs/server";
import { defineAction } from "@junejs/core/agent";

export const trackEvent = defineAction({
  id: "trackEvent",
  description: "Record an event without blocking the response",
  input: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  run: ({ name }, ctx) => {
    ctx.waitUntil?.(writeTelemetry(name));
    // Or ambiently from helpers inside the request scope:
    waitUntil(writeTelemetry(name));
    return { ok: true };
  },
});
```

On Cloudflare Workers, `waitUntil` binds to the current request's
`ExecutionContext.waitUntil` while keeping Worker `env` and other platform
bindings private. On native hosts (Node/Bun, `june dev`) where there is no
`ExecutionContext`, `waitUntil` falls back to running the promise detached
without blocking the HTTP response and logs any rejection via `console.error`.

## Bring your own

The default layer is **Juno**, but the magic — auto-batched reads and
auto-invalidated cache (see [Queries & caching](/docs/features-queries-caching)) —
is a property of a small public *trace contract* (`recordTableRead` /
`recordTableWrite`), not of Juno:

- **Tier 1** — bring Prisma or Drizzle untouched.
- **Tier 2** — run them over the same connection to share config.
- **Tier 3** — add a thin shim that names the table read or written, and get the
  same auto-cache behavior.

## Why it matters

The data layer is the part of an app an agent writes most — and the part where a
threaded request object or a forgotten `revalidate()` does the most damage.
Making `db` ambient (nothing to thread) and invalidation automatic (nothing to
remember) removes both failure modes by construction, for humans and agents
alike.

> Status: **Changing** — the model above is settled; the query/resource surface
> is still being refined. See [Stability](/docs/stability).
