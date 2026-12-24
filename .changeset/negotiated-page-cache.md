---
"@junejs/server": patch
---

When a URL has no fixed locale, June now marks negotiated pages and their projections as private and non-storable and varies them by language and cookie. URLs that already select a locale keep their existing cache policy.

For these URLs, HTML, Markdown and JSON now point to the selected locale’s HTML URL as the default canonical. Explicit canonical overrides still take precedence.
