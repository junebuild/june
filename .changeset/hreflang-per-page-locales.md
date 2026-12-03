---
"@junejs/core": patch
"@junejs/server": patch
---

A page that exists in only some `i18n` locales can now say which, so its `hreflang` links stop pointing at URLs that answer 404 (#406). Before this, every page listed every locale in the table plus `x-default`, and nothing in app code could remove one.

Set `metadata.alternates` to the locales the page exists in:

```ts
export const metadata = ({ entry }: Loaded<typeof loader>) => ({
  title: entry.title,
  alternates: entry.locales, // e.g. ["zh-TW", "ja"]
});
```

Unset keeps every locale, as before. An array keeps only those locales: include the page's own, names match the `i18n` table case-insensitively, and a name the table doesn't have is ignored. `x-default` stays only when the default locale is in the list. `false` emits no `hreflang` links.

The sitemap follows the same field. A static route's static `metadata.alternates` applies to its sitemap entry. A dynamic page listed through `llms` entries takes `alternates` on its entry, because its metadata needs a load the sitemap doesn't run:

```ts
export const llms = () => posts.map((p) => ({ path: `/blog/${p.slug}`, alternates: p.locales }));
```

A narrowed entry's `<loc>` is always a URL the page listed: its own path when that is one of them, otherwise the default locale's URL when that locale is listed, else the first listed locale's. So a list without the default locale no longer leaves a `<loc>` with no page, and with `prefixDefaultLocale` a narrowed page gets `/en/page` instead of the bare path that negotiates a locale. Nothing changes for an app that sets neither field.
