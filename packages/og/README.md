# @junejs/og

Cross-platform OG image generation. Cloudflare Workers, Vercel Edge, and
Node.js / Bun all share one `ImageResponse` import; the matching backend is
selected at build or resolve time via `package.json` export conditions.

## Runtime backends

| Export condition | Target runtime | Backend |
| --- | --- | --- |
| `workerd` | Cloudflare Workers | `workers-og` |
| `edge-light` | Vercel Edge | `@vercel/og` |
| `default` | Node.js / Bun (local dev & Node servers) | `satori` + `@resvg/resvg-js` |

## Node / Bun install

`satori` and `@resvg/resvg-js` are optional `peerDependencies` loaded lazily by
the `default` backend, so Workers and Edge builds never pull native bindings.
For local image generation on Node or Bun, install them in your app:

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
