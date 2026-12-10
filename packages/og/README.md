# @junejs/og

Cross-platform OG image generation for June. Import `ImageResponse`,
`loadDefaultFonts`, `loadGoogleFont`, `hasCJK`, and `OG_HEADERS` from
`@junejs/og`; export conditions select the right renderer automatically across
Cloudflare Workers, Edge runtimes, and Node.js / Bun.

## Node.js / Bun install

`satori` and `@resvg/resvg-js` are optional `peerDependencies` loaded lazily by
the default Node/Bun backend, so Workers and Edge builds stay dependency-light.
For local image generation on Node.js or Bun, install them in your app:

```bash
bun add satori @resvg/resvg-js
# or
npm install satori @resvg/resvg-js
```

## Usage

```tsx
import { ImageResponse, loadDefaultFonts } from "@junejs/og";

export async function GET() {
  const title = "Hello from June";
  const fonts = await loadDefaultFonts(title);

  return new ImageResponse(
    <div style={{ display: "flex", fontSize: 64 }}>{title}</div>,
    { width: 1200, height: 630, fonts },
  );
}
```
