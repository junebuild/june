---
"@junejs/server": patch
---

When a URL has no fixed locale, June now marks negotiated pages and their projections as private and non-storable and varies them by language and cookie. URLs that already select a locale keep their existing cache policy.
