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

`pnpm --filter @cymal/playground test` runs three projects (`vitest.config.ts`):

- **unit**: the app's logic, in Node.
- **golden**: the twelve demo songs, in headless Chrome (`CHROME_PATH` picks another Chromium).
  - `src/golden/music/<id>.txt` lists every note a demo plays over its whole length.
  - `src/golden/__screenshots__/` holds the stage at 1 s and 4 s for each demo, at 240×135, rendered frame by frame as a video export renders it. Chrome draws them on the CPU (SwiftShader) on every machine, so one set of images serves every platform.
  - A change that alters how a demo sounds or looks fails. When the change is meant, update the goldens with `pnpm --filter @cymal/playground test -u` and review their diff.
  - `src/golden/reference.test.ts` checks the language reference ([LANGUAGE-REFERENCE.md](LANGUAGE-REFERENCE.md) and [LANGUAGE-REFERENCE.zh-TW.md](LANGUAGE-REFERENCE.zh-TW.md)) against the editor's docs. It fails when a documented name has no group in `src/language/sections.ts`, a group names something undocumented, either file differs from what the generator writes, or an example does not run.
  - **Adding a name:** document it in `@cymal/pattern-editor`'s tables (`musicDocs.ts`, `fxlangDocs.ts`) and its Traditional Chinese text in that package's `src/i18n/zh-TW/`, then give it a group in `src/language/sections.ts`. A new group needs its zh-TW title in `src/language/referenceText.ts`. The typecheck fails until each translation is there. Then write both files again with `pnpm --filter @cymal/playground reference` and review their diff.
  - `src/golden/editorLocale.test.ts` checks that the editor's tooltips switch language in place; `src/i18n.test.ts` checks how the language is chosen.

- **e2e**: the app mounted in headless Chrome and used as a user uses it (`src/e2e`).
  - Export's three choices on a one-second song: the link holds the editor's song, the WAV has sound in it, the MP4 has a video and an audio track. On a forty-second one: the progress names the frame, and Cancel stops either export with nothing downloaded. The editor panel: the Export drawer's Cancel and Confirm are in a line of their own on a desktop and on a phone, and on a desktop the panel folds to its header and back. The two MP4 tests are skipped on CI: on its Linux runner a frame of the video takes tens of seconds, so the export does not end within the job's time; why a frame is that slow there is not known.

`test:unit`, `test:golden` and `test:e2e` run one project each, and `CYMAL_GOLDEN=0` leaves the two browser projects out of `test`. They take minutes where WebGL runs on the CPU, as on CI's runners.

## Features

- **Pure Strudel WebAudio engine** (`@cymal/music-lite`) with real-time hot-swap (`⌘↵` / `Ctrl+Enter`).
- **Language reference**: [LANGUAGE-REFERENCE.md](LANGUAGE-REFERENCE.md) says what Cymal promises about its language across 1.x and how a snippet is put together, then lists every name the editor completes and explains, with the same signature, text and example, and marks the groups that are still provisional. It is generated from the editor's tables (`src/language/`), so it cannot say something the editor does not. It is also in Traditional Chinese: [LANGUAGE-REFERENCE.zh-TW.md](LANGUAGE-REFERENCE.zh-TW.md).
- **Language**: the playground is in English or Traditional Chinese (zh-TW): its own words (`src/locales/`), tutorial mode with its voices, options and genres, the editor panel and the editor's tooltips and completion. Cymal takes `?lang=zh-TW` (or `?lang=en`) from the address and remembers it, then the saved choice, then the browser's languages (`src/i18n.ts`); there is no switcher yet. Song titles, visual preset names and code stay as they are. A translation is typed against the English (`Translation<typeof CYMAL_EN>`), so a word added without its zh-TW fails the typecheck; the recipe's names are checked by `src/locales/recipeNames.test.ts`.
- **Tooltips in the editor**: hover a function, a method, a mini-notation symbol, a sound or a note to see what it does; on a phone, touch the word for a moment (a fraction of a second, well before iOS starts selecting text). The texts are Cymal's own (`packages/pattern-editor/src/musicDocs.ts`, `packages/pattern-editor/src/fxlangDocs.ts`), and only names Strudel's evaluator implements are shown.
- **Completion**: methods after `.`, functions and your own names, sound names inside `s("…")`, built-in drum banks inside `.bank("…")` and scales inside `.scale("C:…")`, each with its description. Both also know the visual half of a snippet: fxlang sources and effects (`osc`, `fbm`, `.kaleid`, `.out()`), `m.*` music features, `v.*` scene timing, `time`, `speed` and `stitch(scene(…))`. A method that exists on both sides, like `.scale`, is explained for the chain it is on (`packages/pattern-editor/src/fxlangDocs.ts`). On a phone the list opens only after `.` or inside those strings, never at every letter.
- **Song files**: Save (`⌘S`) writes the song to a `.json` file (`{ format: "cymal", version, title, audio: { code } }`; Audiovisual's `song.json` is the same format with `"audiovisual"`. Fields Cymal doesn't know are kept on save, and so is the file's format). Desktop Chrome and Edge write back to the file you picked; other browsers download it. Open reads these files and Audiovisual's `song.json`. The browser keeps only an autosave of what the editor holds, restored on your next visit. Songs an earlier Cymal kept in the browser are offered as files once per visit until you remove them. On a phone, Open, Save, Export and Update are icon buttons.
- **Tweaks and position**: a knob button opens tempo, LPF, reverb and delay knobs (live only, never saved; loading a track resets them; double-click a knob to go back to the track's value). A line under the editor's header shows where the music is in the code's `arrange()` length (or one loop of it); drag it to seek, to whole bars (Shift: quarter bars).
- **Export**: opens a drawer with three choices: Sharable URL, Music Only (`.wav`) and Full Audiovisual (`.mp4`); the link is picked to start with, and nothing is made until Confirm. An export pauses the song, and Play is off until it ends: it renders on the page's thread, and what played would stutter. The video needs a page served over https (or localhost): on plain http a browser has no video encoder. While an export runs the status line says where it is (the bars rendered, then which frame of how many), and the Export button reads Cancel: it stops the export and nothing is downloaded.
- **Sharable URL**: copies a link that carries the song in the editor, compressed, after the `#` (`src/shareLink.ts`), so it is never sent to a server.
  - A link past 2,000 characters comes with a warning (chat apps cut long links); past 8,000 none is made, and the song is saved as a file instead.
  - Opening one shows the song's code and asks first: nothing of it runs until **Open song**. Cancel is the default.
  - A song a link brought is not autosaved until it is edited or saved, so it never replaces what the last visit left.
  - A link is refused when it is damaged, from a newer Cymal, not a song, or unpacks to more than 1 MB.
- **Hide the UI**: double-click (double-tap on a phone) the stage, or press Esc outside the editor.
- **Audio-reactive GPU visual presets** (`StagePostEffects` + `VisualPlaygroundScene`). A visual written in the code (a `.out()` chain, or its last top-level chain) replaces the preset, and the Visual menu is hidden while it does.
- **Easter egg:** press `v` outside the editor to show the playing snippet, music and visual, golfed: as short and cryptic as it gets without changing what it does (`golfSnippet` from fxlang: one line, shortest free names, the music language's short aliases such as `.lp` and `.o`, functions turned into arrows, frequent globals hoisted into one-letter names (`let _=note`), frequent methods called by bracketed name (`let $='gain'` … `[$](.5)`), repeated chain tails and literals pulled into names declared up front (`let a=.35,F=x=>x.s("pad").lp(2e3)`), `!0`/`!1`, shorter numbers). It is also drawn into exported videos.
- **Audio export (`.wav`)**: 100% client-side offline rendering via `renderPatternToWav`.
- **Video export (`.mp4`)**: 100% client-side encoding at 1080p (720p on a phone, where a frame at 1080p takes too long to draw for the page to last) & muxing via WebCodecs (`VideoEncoder` / `AudioEncoder`) + `mp4-muxer`, in `packages/mp4-exporter`: H.264 (AV1 or VP9 where the browser has no H.264 encoder) and AAC/Opus — zero server or `ffmpeg` dependency, works directly on Cloudflare Pages.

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
