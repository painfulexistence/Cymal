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
- **Tooltips in the editor**: hover a function, a method, a mini-notation symbol, a sound or a note to see what it does; on a phone, touch the word for a moment (a fraction of a second, well before iOS starts selecting text). The texts are Cymal's own (`src/editor/musicDocs.ts`, `src/editor/fxlangDocs.ts`).
- **Completion**: methods after `.`, functions and your own names, sound names inside `s("…")`, drum machines inside `.bank("…")` and scales inside `.scale("C:…")`, each with its description. Both also know the visual half of a snippet: fxlang sources and effects (`osc`, `fbm`, `.kaleid`, `.out()`), `m.*` music features, `v.*` scene timing, `time`, `speed` and `stitch(scene(…))`. A method that exists on both sides, like `.scale`, is explained for the chain it is on (`src/editor/fxlangDocs.ts`). On a phone the list opens only after `.` or inside those strings, never at every letter.
- **Your files in the browser**: Save keeps the code in this browser (`⌘S`); Open lists those files, newest first, to open or delete, and loads a file from your computer. On a phone, Open, Save and Update are icon buttons.
- **Audio-reactive GPU visual presets** (`StagePostEffects` + `VisualPlaygroundScene`). A visual written in the code (a `.out()` chain, or its last top-level chain) replaces the preset, and the Visual menu is hidden while it does.
- **Easter egg:** press `v` outside the editor to show the playing snippet, music and visual, golfed: as short and cryptic as it gets without changing what it does (`golfSnippet` from fxlang: one line, shortest free names, the music language's short aliases such as `.lp` and `.o`, functions turned into arrows, frequent globals hoisted into one-letter names (`let _=note`), frequent methods called by bracketed name (`let $='gain'` … `[$](.5)`), repeated chain tails and literals pulled into names declared up front (`let a=.35,F=x=>x.s("pad").lp(2e3)`), `!0`/`!1`, shorter numbers). It is also drawn into exported videos.
- **Audio Export (`.wav`)**: 100% client-side offline rendering via `renderPatternToWav`.
- **Video Export (`.mp4`)**: 100% client-side 1080p encoding & muxing via WebCodecs (`VideoEncoder` / `AudioEncoder`) + `mp4-muxer`, in `packages/mp4-exporter`: H.264 (AV1 or VP9 where the browser has no H.264 encoder) and AAC/Opus — zero server or `ffmpeg` dependency, works directly on Cloudflare Pages.

## Repository Structure

| Path | Description |
| --- | --- |
| `apps/cymal` | Live-coding audiovisual playground (`@cymal/playground`: CodeMirror + PixiJS + client-side WAV/MP4 export) |
| `packages/audio` | Web Audio core (`@cymal/audio`, MIT): `AudioContext` lifecycle and iOS reconnect, engine types, feature tracker, WAV encoder, and `ReplayEngine` |
| `packages/strudel` | Strudel binding (`@cymal/strudel`): pattern evaluation, Superdough runtime, `Cyclist` helpers, and the offline PCM/WAV renderer |
| `packages/music-lite` | Lightweight pure Strudel WebAudio adapter (`@cymal/music-lite`) |
| `packages/fxlang` | Visual FX DSL compiler & Slang/WGSL/GLSL primitives (`@cymal/fxlang`) |
| `packages/pixi-effect` | PixiJS v8 multi-pass post-processing stack (`@cymal/pixi-effect`: `PostStack`, `FxEffect`) |
| `packages/mp4-exporter` | Frame-exact `.mp4` export in the browser (`@cymal/mp4-exporter`, MIT): WebCodecs encoding and `mp4-muxer` |

## License

- The **Cymal** application `apps/cymal` is licensed under the **AGPL-3.0-only**, except the below parts:
  - Each visual preset's code starts with its title, author and license.
  - Each demo song's license is stated in its code.
  - Workspace packages (`packages/*`) carry their own licenses: see each package's `LICENSE` file.
  - Third-party sounds and their licenses are listed in [CREDITS.md](CREDITS.md).

## Contributing

Issues are welcome: [bug reports](.github/ISSUE_TEMPLATE/bug_report.yml),
[proposals](.github/ISSUE_TEMPLATE/proposal.yml), and
[tracks](.github/ISSUE_TEMPLATE/music.yml) to ship with Cymal. Pull requests cannot be merged here:
this repository is a one-way mirror. See [CONTRIBUTING.md](CONTRIBUTING.md).
