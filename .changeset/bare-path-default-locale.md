---
"@junejs/core": patch
"@junejs/server": patch
---

**Behaviour change in `i18n` routing:** with an unprefixed default locale, a bare path now always serves that locale. It no longer negotiates a language from the `june-locale` cookie or `Accept-Language`.

With `{ defaultLocale: "en", locales: { en: {}, de: { path: "/de" } } }`, `/about` is the English page for every reader, and `/de/about` the German one. Before, `/about` served German to a reader whose browser asked for it. That made one URL several pages:

- A page that exists only in the default locale answered 404 to that reader at the address `sitemap.xml`, `llms.txt` and its own `hreflang` link published for it. This closes the limitation noted in 0.2.4.
- The response varied by language without saying so, so a cache keyed by URL could hand one reader's language to the next.
- A `static()` build already wrote the bare path as the default locale. The dev server and the worker now agree with it.

`matchPinnedLocale` returns the default locale for such a path, where it used to return `null`.

**Migrating.** Nothing changes where the default locale has a prefix: with `prefixDefaultLocale: true`, or a `path` on every locale, a bare path is still no locale's URL and negotiates as before (the `resolveLocale` hook, then the cookie, then `Accept-Language`). If you relied on `/` picking the reader's language while the default locale sat at `/`, either move to that setup or redirect the reader to their locale's URL yourself in `app/_middleware`, which runs before routing and may return a `Response`. Redirect only a visit that starts outside your site (`Sec-Fetch-Site` is not `same-origin`): a redirect on every request sends a reader who clicks your "English" link straight back. `resolveLocale` is no longer called for a bare path that the default locale owns.
