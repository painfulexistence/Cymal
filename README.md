<p>
  <img src="apps/cymal/public/logo.svg" alt="Cymal" height="44" />
</p>

# Cymal

Open-source live-coding audiovisual playground built with **Strudel** and **PixiJS v8**.

## Quick Start

From the repository root:

```bash
pnpm install
pnpm dev          # http://localhost:5185
```

Or run typecheck / build / preview directly:

```bash
pnpm typecheck
pnpm build
pnpm preview   # http://localhost:4185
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
| `packages/audio` | Web Audio core (`@cymal/audio`, MIT): `AudioContext` lifecycle and iOS reconnect, engine types, feature tracker, WAV encoder, and `ReplayEngine` |
| `packages/strudel` | Strudel binding (`@cymal/strudel`): pattern evaluation, Superdough runtime, `Cyclist` helpers, and the offline PCM/WAV renderer |
| `packages/music-lite` | Lightweight pure Strudel WebAudio adapter (`@cymal/music-lite`) |
| `packages/fxlang` | Visual FX DSL compiler & Slang/WGSL/GLSL primitives (`@cymal/fxlang`) |
| `packages/pixi-effect` | PixiJS v8 multi-pass post-processing stack (`@cymal/pixi-effect`: `PostStack`, `FxEffect`) |

## License

- The **Cymal** application `apps/cymal` is licensed under the **AGPL-3.0-only**, except the below parts:
  - Each visual preset's code starts with its title, author and license.
  - Workspace packages (`packages/*`) carry their own licenses: see each package's `LICENSE` file.
  - Third-party sounds and their licenses are listed in [CREDITS.md](CREDITS.md).

## Contributing

Issues are welcome: [bug reports](.github/ISSUE_TEMPLATE/bug_report.yml),
[proposals](.github/ISSUE_TEMPLATE/proposal.yml), and
[tracks](.github/ISSUE_TEMPLATE/music.yml) to ship with Cymal. Pull requests cannot be merged here:
this repository is a one-way mirror. See [CONTRIBUTING.md](CONTRIBUTING.md).
