---
"@junejs/server": patch
---

When a URL has no fixed locale, June now marks negotiated pages and their projections as private and non-storable and varies them by language and cookie. URLs that already select a locale keep their existing cache policy.

On the server, HTML, Markdown and JSON now use the selected locale’s HTML URL as the default canonical when it resolves to the same page in that locale. Static exports keep the generated path. Explicit canonical overrides still take precedence.
