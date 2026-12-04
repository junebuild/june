---
"@junejs/core": patch
"@junejs/server": patch
---

With `i18n` and every locale under a path prefix, a server's `/sitemap.xml` no longer lists a page's bare path. A page is listed at its locale URLs only, which is what a `static()` build already listed.

This applies where no locale owns the bare path: a `path` on every locale, `prefixDefaultLocale: true`, or a default locale on another domain. With an unprefixed default locale nothing changes, because there the bare path is the default locale's URL.

```xml
<!-- locales: en at /en, de at /de -->
<!-- before -->
<url><loc>https://example.com/about</loc>…</url>
<url><loc>https://example.com/en/about</loc>…</url>
<url><loc>https://example.com/de/about</loc>…</url>
<!-- after -->
<url><loc>https://example.com/en/about</loc>…</url>
<url><loc>https://example.com/de/about</loc>…</url>
```

The bare path still answers on a server, by negotiating a language, and that is why it is not a sitemap entry: it is one URL in several languages, it repeats the default locale's page under a second canonical URL (a crawler sends no `Accept-Language`), and it is not among its own `hreflang` links, which Google requires of each `<url>` and ignores otherwise.

- A page with `alternates: false` in such a table was listed at the bare path alone. It is now listed at each locale's URL, still with no `hreflang` links.
- One case keeps the bare path: a host where no locale lives (every locale on its own domain, the sitemap read from another host such as a preview deploy). The page has no other URL there.
- `llms.txt` is unchanged and still links such a page at its bare path.

No migration is needed. The sitemap gets shorter by one entry per page.
