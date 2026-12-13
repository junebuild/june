---
"@junejs/core": patch
"@junejs/db": patch
"@junejs/server": patch
---

- **WebMCP error handling (`@junejs/core`)**: `WEBMCP_SCRIPT` now rejects with a descriptive `Error` carrying the JSON-RPC `code`, `message`, `data`, and HTTP `status` on JSON-RPC protocol errors, HTTP failures, or malformed responses — instead of silently resolving `execute()` to `undefined` while preserving successful `result` payloads and `result.isError` tool-execution errors (#441).
- **Request-scoped `waitUntil` (`@junejs/core`, `@junejs/db`, `@junejs/server`)**: Expose optional `ctx.waitUntil` on `RouteContext` (loaders, streaming routes, resource routes) and `ActionContext` (`/api` and `/mcp` `defineAction` handlers), plus an ambient `waitUntil(promise)` helper from `@junejs/db` / `@junejs/server`. On Cloudflare Workers, `createWorker` binds to each invocation's `ExecutionContext.waitUntil` without exposing `env` or raw bindings; on native hosts, it falls back to a detached non-blocking promise whose rejections are logged (#442).
