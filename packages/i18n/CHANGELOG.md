# @junejs/i18n

## 0.2.13

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.13

## 0.2.12

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.12

## 0.2.11

### Patch Changes

- Updated dependencies [[`7303a2f`](https://github.com/junebuild/june/commit/7303a2f0ca25777c33f31066f080fbf6f87bf3c3)]:
  - @junejs/db@0.2.11

## 0.2.10

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.10

## 0.2.9

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.9

## 0.2.8

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.8

## 0.2.7

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.7

## 0.2.6

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.6

## 0.2.5

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.5

## 0.2.4

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [[`e84546c`](https://github.com/junebuild/june/commit/e84546c8e14b87a8cee4a004d67764bc6b17c806)]:
  - @junejs/db@0.1.0

## 0.0.30-dev.1

### Patch Changes

- Updated dependencies [[`e84546c`](https://github.com/junebuild/june/commit/e84546c8e14b87a8cee4a004d67764bc6b17c806)]:
  - @junejs/db@0.1.0-dev.2

## 0.0.30-dev.0

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.0.34-dev.0

## 0.0.29

### Patch Changes

- [`b3b6122`](https://github.com/junebuild/june/commit/b3b6122d68fe0ac68d8cb753bae07293b602eafd) Thanks [@linyiru](https://github.com/linyiru)! - Ship compiled JS + `.d.ts` from the remaining packages so plain Node can consume
  them too.

  Completes the dual-export rollout started with `@junejs/core`. `@junejs/db`,
  `@junejs/juno`, `@junejs/i18n`, `@junejs/og`, and `@junejs/cli` now build to
  `dist/` (ESM JS + `.d.ts`) via tsdown and use **dual-condition exports**:
  `source`/`bun` still serve `src/*.ts` (the zero-build inner loop, Bun, opt-in
  bundlers), while `default`/`types` serve built JS + declarations for Node and
  external `tsc`. Notes per package:

  - `@junejs/og` keeps its per-runtime backend selection — `workerd`/`edge-light`/
    `default` each map to the right built entry; the OG renderers (`workers-og`,
    `@vercel/og`) stay external so their WASM is never bundled.
  - `@junejs/cli` builds only its `.` export (`run(argv)`); the `june` bin still
    runs `src/june.ts` raw under Bun.

  `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` is now closed across the whole
  workspace.

- Updated dependencies [[`9950e93`](https://github.com/junebuild/june/commit/9950e93ec899bc117682d2c73169176bb0f195fa), [`b3b6122`](https://github.com/junebuild/june/commit/b3b6122d68fe0ac68d8cb753bae07293b602eafd)]:
  - @junejs/db@0.0.33

## 0.0.29-dev.1

### Patch Changes

- [`b3b6122`](https://github.com/junebuild/june/commit/b3b6122d68fe0ac68d8cb753bae07293b602eafd) Thanks [@linyiru](https://github.com/linyiru)! - Ship compiled JS + `.d.ts` from the remaining packages so plain Node can consume
  them too.

  Completes the dual-export rollout started with `@junejs/core`. `@junejs/db`,
  `@junejs/juno`, `@junejs/i18n`, `@junejs/og`, and `@junejs/cli` now build to
  `dist/` (ESM JS + `.d.ts`) via tsdown and use **dual-condition exports**:
  `source`/`bun` still serve `src/*.ts` (the zero-build inner loop, Bun, opt-in
  bundlers), while `default`/`types` serve built JS + declarations for Node and
  external `tsc`. Notes per package:

  - `@junejs/og` keeps its per-runtime backend selection — `workerd`/`edge-light`/
    `default` each map to the right built entry; the OG renderers (`workers-og`,
    `@vercel/og`) stay external so their WASM is never bundled.
  - `@junejs/cli` builds only its `.` export (`run(argv)`); the `june` bin still
    runs `src/june.ts` raw under Bun.

  `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` is now closed across the whole
  workspace.

- Updated dependencies [[`b3b6122`](https://github.com/junebuild/june/commit/b3b6122d68fe0ac68d8cb753bae07293b602eafd)]:
  - @junejs/db@0.0.33-dev.1

## 0.0.29-dev.0

### Patch Changes

- Updated dependencies []:
  - @junejs/db@0.0.33-dev.0
