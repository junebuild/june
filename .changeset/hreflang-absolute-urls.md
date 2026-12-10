---
"@junejs/core": patch
---

Emit fully-qualified absolute URLs in `<link rel="alternate" hreflang>` tags when a public origin is available (`site.url`, deploy domain, or live request origin), matching `/sitemap.xml` and satisfying Google Search Central's hreflang guidelines and Lighthouse's `hreflang` audit. Falls back to root-relative paths when no public origin is known.
