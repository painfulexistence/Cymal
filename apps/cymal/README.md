<p>
  <img src="public/logo.svg" alt="Cymal" height="44" />
</p>

# Cymal (`apps/cymal`)

Live-coding audiovisual playground built with **Strudel** (`@cymal/music-lite`), **PixiJS v8** (`@pixi/react`), and **custom GPU shaders** (`@cymal/pixi-effect`).

*(The marketing landing page lives separately in [`apps/cymal-website`](../cymal-website) so `apps/cymal` has zero `@pixi-lab/render3d` or `@pixi-lab/splash` dependencies and is ready to be open-sourced standalone under AGPL-3.0.)*

## Quick Start (Local)

From the monorepo root:

```bash
pnpm install
pnpm dev:cymal          # http://localhost:5185
```

Or run build / typecheck / preview directly:

```bash
pnpm --filter @cymal/playground typecheck
pnpm --filter @cymal/playground build
pnpm --filter @cymal/playground preview   # http://localhost:4185
```

## Features

- **Pure Strudel WebAudio engine** (`@cymal/music-lite`) with real-time hot-swap (`⌘↵` / `Ctrl+Enter`).
- **10 audio-reactive visual presets** (`StagePostEffects` + `VisualPlaygroundScene`), press `v` outside the editor to toggle the FX shader code overlay.
- **Audio Export (`.wav`)**: 100% client-side offline rendering via `renderPatternToWav`.
- **Video Export (`.mp4`)**: 100% client-side 1080p H.264 + AAC/Opus encoding & muxing via WebCodecs (`VideoEncoder` / `AudioEncoder`) + `mp4-muxer` (MIT) — zero server or `ffmpeg` dependency, works directly on Cloudflare Pages.

## Deploying to Cloudflare Pages

Cymal is a pure static Vite SPA and deploys directly from this monorepo to **Cloudflare Pages** (free unlimited bandwidth):

| Setting | Value |
| --- | --- |
| **Root directory** | *(leave blank — monorepo root)* |
| **Build command** | `pnpm --filter @cymal/playground build` |
| **Build output directory** | `apps/cymal/dist` |
| **Environment variables** | `NODE_VERSION=24`, `PNPM_VERSION=10.28.0`, `VITE_WEBSITE_URL=https://<your-website-domain>` |

### Headers & Caching

[`public/_headers`](public/_headers) is automatically copied to `dist/_headers` by Vite and applied by Cloudflare Pages:

- `/assets/*` (content-hashed Vite bundles): `public, max-age=31536000, immutable`
- `/` and `/index.html`: `no-cache` so deploys take effect immediately
- Standard security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`)
- Intentionally omits `COEP: require-corp` so external Google Fonts and Strudel sample packs (`raw.githubusercontent.com`) load without CORS/CORP blocking.
