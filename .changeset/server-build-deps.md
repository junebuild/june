---
"@junejs/server": patch
---

`@junejs/server` now depends on `@momiji-rs/sparkdown` `^0.1.0` (the Markdown renderer for content entries) and `oxc-parser` `^0.161.0` (the parser that finds islands at build time). Both install with the package, so there is nothing to change in an app. Content renders the same: the docs site's generated content is byte-identical under the new renderer.
