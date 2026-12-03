---
"@junejs/core": patch
"@junejs/server": patch
---

One `llms` export now leaves both `/sitemap.xml` and `/llms.txt` correct for a page that exists in only some `i18n` locales (#412). Before, with every locale under a path prefix, you had to pick which file to break.

- **`llms.txt` links a narrowed page at a URL it listed.** An entry with `alternates: ["zh-TW"]` and `path: "/post"` used to be linked as `/post.md`, a path that negotiates the reader's locale and answers 404 for a reader whose language the page isn't in. It is now linked at the same URL the sitemap's `<loc>` uses (`/zh-tw/post.md`). The same goes for a static route narrowed by `metadata.alternates`. A page that hasn't narrowed its locales is linked as before.
- **An entry `path` under a locale's prefix is that locale's URL.** Listing a page once per locale (`/zh-tw/post`, `/en/post`) used to put `/zh-tw/en/post` in the sitemap, a URL that exists nowhere. Those entries are now one sitemap page, `/post`, whose `hreflang` links are the locales you listed (or the entry's `alternates`, when set). `llms.txt` links each one as written, and a locale's home (`path: "/ja"`) as `/ja/index.md`.
- **A narrowed page's `<loc>` prefers its own host.** With some locales on their own domains, the `<loc>` could name a URL on another domain while the page had one on the sitemap's host. It now picks from this host first.

One thing to check: a page whose own path starts with a locale's prefix (the slug `en` beside a locale at `/en`) now reads as that locale's home when listed bare. List it by a locale URL instead (`path: "/en/en"`).
