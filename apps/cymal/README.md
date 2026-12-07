<p>
  <img src="public/logo.svg" alt="Cymal" height="44" />
</p>

# Cymal (`apps/cymal`)

Open-source live-coding audiovisual playground built with **Strudel** (`@cymal/music-lite`), **PixiJS v8** (`@pixi/react`), and **custom GPU shader pipelines** (`@cymal/pixi-effect` + `@cymal/fxlang`).

## Quick Start

From the repository root:

```bash
pnpm install
pnpm dev:cymal          # http://localhost:5185
```

Or run typecheck / build / preview directly:

```bash
pnpm --filter @cymal/playground typecheck
pnpm --filter @cymal/playground build
pnpm --filter @cymal/playground preview   # http://localhost:4185
```

## Features

- **Pure Strudel WebAudio engine** (`@cymal/music-lite`) with real-time hot-swap (`⌘↵` / `Ctrl+Enter`).
- **Audio-reactive GPU visual presets** (`StagePostEffects` + `VisualPlaygroundScene`) — press `v` outside the editor to toggle the FX shader code overlay.
- **Audio Export (`.wav`)**: 100% client-side offline rendering via `renderPatternToWav`.
- **Video Export (`.mp4`)**: 100% client-side 1080p H.264 + AAC/Opus encoding & muxing via WebCodecs (`VideoEncoder` / `AudioEncoder`) + `mp4-muxer` — zero server or `ffmpeg` dependency, works directly on Cloudflare Pages.

## Repository Structure

| Path | Description |
| --- | --- |
| `apps/cymal` | Live-coding audiovisual playground (`@cymal/playground`: CodeMirror + PixiJS + client-side WAV/MP4 export) |
| `packages/audio` | Pure Strudel audio core (`@cymal/audio`), feature tracker, offline PCM/WAV renderer, and `ReplayEngine` |
| `packages/music-lite` | Lightweight pure Strudel WebAudio adapter (`@cymal/music-lite`) |
| `packages/fxlang` | Visual FX DSL compiler & Slang/WGSL/GLSL primitives (`@cymal/fxlang`) |
| `packages/pixi-effect` | PixiJS v8 multi-pass post-processing stack (`@cymal/pixi-effect`: `PostStack`, `FxEffect`) |

## Deploying to Cloudflare Pages

Cymal is a pure static Vite SPA and deploys directly to **Cloudflare Pages**:

| Setting | Value |
| --- | --- |
| **Root directory** | *(leave blank — repository root)* |
| **Build command** | `pnpm --filter @cymal/playground build` |
| **Build output directory** | `apps/cymal/dist` |
| **Environment variables** | `NODE_VERSION=24`, `PNPM_VERSION=10.28.0`, `VITE_WEBSITE_URL=https://<your-website-domain>` |

### Headers & Caching

[`public/_headers`](public/_headers) is automatically copied to `dist/_headers` by Vite and applied by Cloudflare Pages:

- `/assets/*` (content-hashed Vite bundles): `public, max-age=31536000, immutable`
- `/` and `/index.html`: `no-cache` so deploys take effect immediately
- Standard security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`)
- Intentionally omits `COEP: require-corp` so external Google Fonts and Strudel sample packs (`raw.githubusercontent.com`) load without CORS/CORP blocking.

## License

- The combined **Cymal** application (`apps/cymal`, incorporating Strudel) is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)** — see `LICENSE`.
- Individual workspace packages (`packages/*`) and shader assets carry their own licenses — see each package's `LICENSE` file and individual shader headers for details.
