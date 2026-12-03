---
"@junejs/core": patch
"@junejs/server": patch
---

With `i18n`, `/sitemap.xml` lists a page once per locale (#417). Each locale's URL of the page is a `<url>` of its own, and all of them carry the same `hreflang` links, which is the form Google documents for localized pages in a sitemap.

Before, a page was one `<url>`: its `<loc>` was the page in one locale, and every other locale's URL was in the file only as an `hreflang` alternate of it. A sitemap submits the URLs in `<loc>`, so those were never submitted, and Search Console never reported them. On a site with eight locales, a page in all eight had one of its eight URLs listed.

```xml
<url>
  <loc>https://example.com/zh-tw/post</loc>
  <xhtml:link rel="alternate" hreflang="zh-TW" href="https://example.com/zh-tw/post"/>
  <xhtml:link rel="alternate" hreflang="en" href="https://example.com/en/post"/>
  <xhtml:link rel="alternate" hreflang="x-default" href="https://example.com/zh-tw/post"/>
</url>
<url>
  <loc>https://example.com/en/post</loc>
  <!-- the same three links -->
</url>
```

- A page that narrowed its locales (`alternates` on its `llms` entry or its static `metadata`, or entries listed per locale) gets a `<url>` for each locale it listed. `alternates: false` still gives one `<url>` with no links.
- A locale on its own domain is linked from every entry but is not a `<loc>`: that domain serves its own sitemap.
- On a server nothing is removed. The URL that was a page's `<loc>` is still its first entry. Where every locale has a path prefix, a page that named no locales keeps its bare path as an entry beside the locale URLs.
- **A `static()` build no longer lists a bare path it never wrote.** Where every locale has a path prefix, the build writes a page at `/en/about` and `/de/about` and nothing at `/about`, yet the sitemap listed `/about`, a 404 on a static host. It now lists the locale URLs only, so the prerendered sitemap names exactly the files that exist.
- **A `static()` build lists a dynamic route's page only where it wrote a file.** A dynamic route is prerendered at the paths its `staticPaths` returns and no others, so with `staticPaths: ["/post"]` there is no `/de/post`. The page is listed at the locale URLs among those paths; one with no file is left out. Static routes are prerendered in every locale and are listed in every locale.
- A route whose own path is a locale's prefix (the route `/en` beside a locale at `/en`) is listed at its locale URLs, `/en/en` and `/de/en`, never at the bare `/en`, which is that locale's home page.
- `@junejs/core/i18n` exports `localePageHrefs`, the list this is built from. `sitemapXml` takes `{ staticBuild }` as a fourth argument, and a `SitemapPage` can carry `prerendered`, the paths a static build wrote for it.

No migration is needed. The sitemap gets longer: about one entry per page per locale.
