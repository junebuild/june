---
"@junejs/core": patch
"@junejs/server": patch
---

Emit `X-Robots-Tag: noindex, follow` (configurable via `agent.twinRobots`) and `Link: <...>; rel="canonical"` on `.md`/`.json` twin responses, guard `Accept`-negotiated clean URLs with `Cache-Control: private, no-store` against edge-cache poisoning, default HTML `robots` to `max-image-preview:large` (`site.robots`), and support `<image:image>` entries in `/sitemap.xml`.
