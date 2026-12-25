---
"@junejs/core": patch
"@junejs/server": patch
---

Set `i18n.redirectUnownedPaths: true` to send GET and HEAD page requests without a fixed locale to the negotiated locale URL with a temporary 302. June preserves the query and Markdown or JSON projection. Existing apps keep rendering in place by default. URLs with a fixed locale and static exports are unchanged.
