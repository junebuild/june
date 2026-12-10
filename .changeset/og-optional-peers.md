---
"@junejs/og": patch
---

Declare `satori` and `@resvg/resvg-js` as optional `peerDependencies` so Node and Bun consumers get peer resolution and compatibility ranges without adding native dependencies for Workers or Edge builds.
