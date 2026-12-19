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

### Tests

`pnpm --filter @cymal/playground test` runs two projects (`vitest.config.ts`):

- **unit**: the app's logic, in Node.
- **golden**: the twelve demo songs, in headless Chrome (`CHROME_PATH` picks another Chromium).
  - `src/golden/music/<id>.txt` lists every note a demo plays over its whole length.
  - `src/golden/__screenshots__/` holds the stage at 1 s and 4 s for each demo, at 240×135, rendered frame by frame as a video export renders it. Chrome draws them on the CPU (SwiftShader) on every machine, so one set of images serves every platform.
  - A change that alters how a demo sounds or looks fails. When the change is meant, update the goldens with `pnpm --filter @cymal/playground test -u` and review their diff.

`test:unit` and `test:golden` run one project each, and `CYMAL_GOLDEN=0` leaves the golden one out of `test`. The golden tests take minutes where WebGL runs on the CPU, as on CI's runners.

## Features

- **Pure Strudel WebAudio engine** (`@cymal/music-lite`) with real-time hot-swap (`⌘↵` / `Ctrl+Enter`).
- **Tooltips in the editor**: hover a function, a method, a mini-notation symbol, a sound or a note to see what it does; on a phone, touch the word for a moment (a fraction of a second, well before iOS starts selecting text). The texts are Cymal's own (`packages/pattern-editor/src/musicDocs.ts`, `packages/pattern-editor/src/fxlangDocs.ts`), and only names Strudel's evaluator implements are shown.
- **Completion**: methods after `.`, functions and your own names, sound names inside `s("…")`, built-in drum banks inside `.bank("…")` and scales inside `.scale("C:…")`, each with its description. Both also know the visual half of a snippet: fxlang sources and effects (`osc`, `fbm`, `.kaleid`, `.out()`), `m.*` music features, `v.*` scene timing, `time`, `speed` and `stitch(scene(…))`. A method that exists on both sides, like `.scale`, is explained for the chain it is on (`packages/pattern-editor/src/fxlangDocs.ts`). On a phone the list opens only after `.` or inside those strings, never at every letter.
- **Song files**: Save (`⌘S`) writes the song to a `.json` file (`{ format: "cymal", version, title, audio: { code } }`; Audiovisual's `song.json` is the same format with `"audiovisual"`. Fields Cymal doesn't know are kept on save, and so is the file's format). Desktop Chrome and Edge write back to the file you picked; other browsers download it. Open reads these files and Audiovisual's `song.json`. The browser keeps only an autosave of what the editor holds, restored on your next visit. Songs an earlier Cymal kept in the browser are offered as files once per visit until you remove them. On a phone, Open, Save, Export and Update are icon buttons.
- **Tweaks and position**: a knob button opens tempo, LPF, reverb and delay knobs (live only, never saved; loading a track resets them; double-click a knob to go back to the track's value). A line under the editor's header shows where the music is in the code's `arrange()` length (or one loop of it); drag it to seek, to whole bars (Shift: quarter bars).
- **Export**: opens a drawer with Audiovisual's three choices: Visual Only (`.mp4`, no audio track), Music Only (`.wav`) and Full Audiovisual (`.mp4`); nothing is rendered until Confirm.
- **Hide the UI**: double-click (double-tap on a phone) the stage, or press Esc outside the editor.
- **Audio-reactive GPU visual presets** (`StagePostEffects` + `VisualPlaygroundScene`). A visual written in the code (a `.out()` chain, or its last top-level chain) replaces the preset, and the Visual menu is hidden while it does.
- **Easter egg:** press `v` outside the editor to show the playing snippet, music and visual, golfed: as short and cryptic as it gets without changing what it does (`golfSnippet` from fxlang: one line, shortest free names, the music language's short aliases such as `.lp` and `.o`, functions turned into arrows, frequent globals hoisted into one-letter names (`let _=note`), frequent methods called by bracketed name (`let $='gain'` … `[$](.5)`), repeated chain tails and literals pulled into names declared up front (`let a=.35,F=x=>x.s("pad").lp(2e3)`), `!0`/`!1`, shorter numbers). It is also drawn into exported videos.
- **Audio export (`.wav`)**: 100% client-side offline rendering via `renderPatternToWav`.
- **Video export (`.mp4`)**: 100% client-side 1080p encoding & muxing via WebCodecs (`VideoEncoder` / `AudioEncoder`) + `mp4-muxer`, in `packages/mp4-exporter`: H.264 (AV1 or VP9 where the browser has no H.264 encoder) and AAC/Opus — zero server or `ffmpeg` dependency, works directly on Cloudflare Pages.

## Repository Structure

| Path | Description |
| --- | --- |
| `apps/cymal` | Live-coding audiovisual playground (`@cymal/playground`: CodeMirror + PixiJS + client-side WAV/MP4 export) |
| `packages/audio` | Web Audio core (`@cymal/audio`, MIT): `AudioContext` lifecycle and iOS reconnect, engine types, feature tracker, WAV encoder, and `ReplayEngine` |
| `packages/music-lite` | The Strudel audio engine (`@cymal/music-lite`): `StrudelEngine`, plus its Strudel binding in `src/strudel/` (pattern evaluation, `StrudelScheduler` on Strudel's `Cyclist`, the Superdough runtime, and the offline PCM/WAV renderer) |
| `packages/pattern-editor` | The code editor (`@cymal/pattern-editor`, MIT): completion and tooltips for the Strudel and fxlang names a snippet uses, and how a chain reads as music or as a visual; and in `./panel`, the editor panel's React parts (header, drawers, tweak knobs, status, progress line, dialogs, phone layout), themed by each app |
| `packages/fxlang` | Visual FX DSL compiler & Slang/WGSL/GLSL primitives (`@cymal/fxlang`) |
| `packages/pixi-effect` | PixiJS v8 multi-pass post-processing stack (`@cymal/pixi-effect`: `PostStack`, `FxEffect`) |
| `packages/mp4-exporter` | Frame-exact `.mp4` export in the browser (`@cymal/mp4-exporter`, MIT): WebCodecs encoding and `mp4-muxer` |

## License

- The **Cymal** application `apps/cymal` is licensed under the **AGPL-3.0-only**, except the below parts:
  - Each visual preset's code starts with its title, author and license.
  - Each demo song's license is stated in its code.
  - Workspace packages (`packages/*`) carry their own licenses: see each package's `LICENSE` file.
  - Third-party sounds and their licenses are listed in [CREDITS.md](apps/cymal/CREDITS.md).

## Contributing

Issues are welcome: [bug reports](.github/ISSUE_TEMPLATE/bug_report.yml),
[proposals](.github/ISSUE_TEMPLATE/proposal.yml), and
[tracks](.github/ISSUE_TEMPLATE/music.yml) to ship with Cymal. Pull requests cannot be merged here:
this repository is a one-way mirror. See [CONTRIBUTING.md](CONTRIBUTING.md).
