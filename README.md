<p>
  <img src="apps/cymal/public/logo.svg" alt="Cymal" height="44" />
</p>

# Cymal

Open-source live-coding audiovisual playground powered by **Strudel** (`@cymal/music-lite`), **PixiJS v8** (`@pixi/react`), **GPU shader pipelines** (`@cymal/pixi-effect` + `@cymal/fxlang`), and **100% client-side WAV & MP4 export** (WebCodecs + `mp4-muxer`).

## Quick Start

```bash
pnpm install
pnpm dev        # http://localhost:5185
```

### Scripts

```bash
pnpm typecheck  # Type-check all packages and apps/cymal
pnpm build      # Production Vite bundle -> apps/cymal/dist
pnpm preview    # Preview production bundle -> http://localhost:4185
pnpm test       # Run unit tests (fxlang, effect)
```

## Repository Structure

| Path | Description |
| --- | --- |
| `apps/cymal` | Live-coding audiovisual playground (`@cymal/playground`: CodeMirror + PixiJS + client-side WAV/MP4 export) |
| `packages/audio` | Pure Strudel audio core (`@cymal/audio`), feature tracker, offline PCM/WAV renderer, and `ReplayEngine` |
| `packages/music-lite` | Lightweight pure Strudel WebAudio adapter (`@cymal/music-lite`) |
| `packages/fxlang` | Visual FX DSL compiler & Slang/WGSL/GLSL primitives (`@cymal/fxlang`) |
| `packages/pixi-effect` | PixiJS v8 multi-pass post-processing stack (`@cymal/pixi-effect`: `PostStack`, `FxEffect`) |

## Deploying to Cloudflare Pages

| Setting | Value |
| --- | --- |
| **Build command** | `pnpm build` |
| **Build output directory** | `apps/cymal/dist` |
| **Environment variables** | `NODE_VERSION=24`, `PNPM_VERSION=10.28.0` |

## License

- The combined **Cymal** application (`apps/cymal`, incorporating Strudel) is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)** — see [LICENSE](LICENSE).
- Individual workspace packages (`packages/audio`, `packages/music-lite`, `packages/fxlang`, `packages/pixi-effect`) are licensed under the **MIT License** (Copyright © 2026 painfulexistence) — see each package's `LICENSE` file.
