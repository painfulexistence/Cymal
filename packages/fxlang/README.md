# `@cymal/fxlang`

Hydra-style visual FX DSL compiler and Slang-backed dual-backend (GLSL ES 3.00 + WGSL) shader primitive registry.

Compiles composable effect chains into a JSON-safe `FxPassList` that runs on `@cymal/pixi-effect/runtime` with zero compiler overhead.

## Quick Start — Standalone AOT CLI

Pre-compile `.fx` scripts into JSON or TypeScript `FxPassList` modules at build time (requires Node.js 24+, zero external runtime dependencies):

```bash
# Compile from stdin to stdout (JSON PassList with GLSL + WGSL)
echo 'src().hue(0.25).filmGrain(0.04, 24.0).out()' | pnpm exec fxlang compile -

# Compile a .fx file to a JSON PassList
pnpm exec fxlang compile shader.fx -o out/shader.passlist.json

# Compile directly to a typed TypeScript module (inferred from .ts extension)
pnpm exec fxlang compile shader.fx -o out/shader.passlist.ts --export-name myFxPassList

# Emit compact WebGL-only JSON (omit WGSL)
pnpm exec fxlang compile shader.fx -o out/shader.passlist.json --no-wgsl --minify

# Show all CLI flags
pnpm exec fxlang --help
```

*(From the repository root without linking `bin`, you can also invoke `node packages/fxlang/scripts/cli.mjs ...` directly.)*

### CLI Options

| Flag | Description |
| --- | --- |
| `-o, --out <file>` | Write output to file (defaults to stdout) |
| `--format <json\|ts>` | Output format (auto-detected from `-o` extension; default: `json`) |
| `--export-name <ident>` | Exported `const` identifier when `--format ts` (default: `passList`) |
| `--no-wgsl` | Omit WGSL shaders from output (GLSL-only) |
| `--no-fusion` | Emit one pass per step without pixel fusion (for debugging) |
| `--minify` | Emit compact single-line JSON |

## Programmatic Usage

```ts
import { compileFxSource } from '@cymal/fxlang';

const { passList, apply } = compileFxSource(`
  src()
    .hue(() => m.melody)
    .filmGrain(0.04, 24.0)
    .out()
`);
```

### A script is one JS program

A script (or a snippet holding music too) is plain JavaScript and runs once. Five rules cover it:

1. **Top-level code and music run once.** `const`, functions, loops and closures work as in any JS,
   and music and visuals share them.
2. **`time`, `m.*`, `v.*` change every frame**, so they can only be read while a frame is drawn.
   `const k = m.kick` at the top level is an error (at its line); `const k = () => m.kick` is fine.
3. **Arguments of visual functions are evaluated when the frame needs them.** A visual function
   (`osc`, `.scale`, `scene`, ...) evaluates each argument once to build the chain, and again every
   frame if it read `time`, `m.*` or `v.*`, even through a helper: `.scale(1 + m.kick)` and
   `.scale(pulse())` both stay live. An argument that builds a chain is evaluated once, so it can't
   depend on a per-frame value. Arguments of anything else (music, helpers, `Math`) are plain values.
4. **Values decide what is music and what is visual.** The chain passed to `.out()` (else the last
   top-level statement whose value is a chain) is the visual. `$:` lines (else the last top-level
   statement whose value is music) are the music. A helper that returns a pattern is music.
5. **`speed = <number | () => number>`** sets Hydra's time rate. It is a statement like any other,
   so a rate that follows the music is a function: `speed = () => 0.7 + m.energy`.

`runSnippet(source, { music: { names, values, isMusic } })` runs a snippet with the host's music
functions (`note`, `s`, `stack`, `arrange`, ...) in scope and returns `{ visual, music }`.
music-lite's `evaluateSnippet` wraps it with Strudel's names. A script may declare a name
the host provides (`const n = 4`). Errors thrown while the program runs are reported at the
script's line and column.

### What a script can read

fxlang extends Hydra's syntax: Hydra's sources, chains and `time` / `speed` work as in Hydra, and the additions sit in a namespace or after Hydra's own parameters.

```js
speed = () => 0.7 + m.energy * 1.1 + m.kick * 0.65  // optional, before the chain; Hydra's time rate

osc(10, 0.1, () => m.bass * 2)
  .rotate(() => sin(time) * 0.2)
  .scale(() => 1 + m.kick * 0.1)
  .out()
```

- `time`: the clock, as in Hydra. Each frame `time += dt * speed`; it is also the shader time that the primitives' own speed parameters multiply.
- `speed = <number | () => number>`: a statement before the chain's `.out()` (the last one wins). It defaults to 1; as a function it may read the music, so loud passages can run faster. It can't be read inside the chain.
- `music.*`, or `m.*` for short: the music, `energy`, `bass`, `kick`, `snare`, `hat`, `melody` (0..1), `bpm`, `cycle` (seconds per cycle) and `seconds` (song position).
- `visual.*`, or `v.*` for short, inside `stitch()`: the scene that is playing, `progress` (0..1), `elapsed` (seconds since it began) and `duration` (seconds).
- Host values: an app passes extra names with `compileFxSource(src, { globals: ['blend'] })`.
- An argument that reads any of these (`1 + m.kick * 0.1`, or a helper that does) is re-evaluated every frame, the same as writing `() => 1 + m.kick * 0.1`.
- Unknown names are errors.
- Parameters keep Hydra's order and defaults; fxlang's extras come after them, e.g. `.rotate(angle, speed, center)` and `.scale(amount, xMult, yMult, offsetX, offsetY)`.

### A picture of the script's own: `s0.initImage()`, `s0.initVideo()` and `src(s0)`

As in Hydra, `s0` to `s3` are picture sources, and `src(s0)` draws what a source holds:

```js
s0.initImage('data:image/png;base64,iVBORw0KGgo...')   // the image itself
s1.initImage('https://example.com/cat.png')            // or its address; a .gif moves
s2.initVideo('https://example.com/clip.mp4')           // a video, by its address
src(s0).ascii().out()
src().blend(src(s0), 0.5).out()      // src() with nothing in it is still the stage picture
src(s2, 'cover').scale(0.5).out()    // fill the frame, then shrink: the space around stays empty
```

The picture is drawn whole, in its own proportions and centred (`'contain'`, the default); `src(s0, 'cover')` fills the frame and cuts what sticks out, `src(s0, 'stretch')` ignores the proportions. Around the picture there is nothing, so `.scale()` below 1 or an offset leaves empty space (the paper, under `.ascii()`), where Hydra repeats the image: use `.tile()` for that.

A url is an address (`https://...`, or a path on the page's own site) or the file itself as a `data:` URL (`data:image/...;base64,` for `initImage`, `data:video/...;base64,` for `initVideo`); anything else is refused, and so are `initCam`, `initScreen`, `initStream` and `init`, each with an error that says so. A source holds what it was given last. A file on another site is only readable when that site allows it (CORS), as in Hydra.

An animated GIF given to `initImage` moves (in Hydra it stays on its first frame). Its frame is chosen by the script's `time`, in a loop: it follows `speed`, stops at `speed = 0`, and an export shows the same frames each time. A GIF is known by its `data:image/gif` type or by an address whose path ends in `.gif`; served under another name it is a still image. All its frames are decoded and kept, so a long or large GIF takes memory.

A video plays on its own, without sound and in a loop, while a pass list that reads it is in use. It is not tied to the script's `time` or to the song, so two runs do not show the same frames, and a render that is not in real time (an export) does not get the video at the right speed.

The picture travels in the pass list by its url (`FxPassList.textures`, `{ image }` or `{ video }`), which stays plain JSON; `FxEffect` in `@cymal/pixi-effect` loads it, once per distinct url, and until then the source is empty. A picture that cannot be loaded leaves the source as it was (empty, the first time) and is reported to `effect.onTextureError`. `@cymal/pattern-editor` shows a long base64 text folded to a chip, and turns an image file dropped on the editor into an `s0.initImage('data:...')` line, shrunk to 1024 px on its longer side (a GIF is kept as it is, up to 1 MB).

### Scene fields and renderer bridges

Besides 2D pixel chains, fxlang composes typed scene fields and turns them into pixels with a renderer bridge (see [`docs/fxlang-scene-renderer-design.md`](../../docs/fxlang-scene-renderer-design.md)):

```js
// 3D density field, advected by a curl-noise flow, rendered volumetrically
fbm3(5, 0.5, 2.0, 1.6, 0.1)
  .warp(curl3(1.2, 0.2), 0.35)
  .remap(0.35, 0.75)
  .mask(sphereSdf(1.0), 0.3)
  .volumeMarch({ steps: 64, lightSteps: 6, density: () => 4 + m.bass * 4 })
  .hue(() => m.melody)
  .out()
```

| Domain | Sources | Bridge to pixels |
| --- | --- | --- |
| `SField2D` | `vnoise`, `fbm(octaves, gain, lacunarity, scale, speed, seed)`, `ridgedFbm(...)` (sharp crests), `billowFbm(...)` (round bumps: dunes, clouds), `erodedFbm(...)` (worn by water: peaks with valleys between; the most natural mountains), same params as `fbm`, on gradient noise (+ `.terrace(steps, smoothness)`: flat levels, mesas) | `.palette()`, `.contour(bands, width, ink, paper, offset)` (contour lines, like an engraving or a map), `.heightmapNormal()`, `.heightMarch()` |
| `Sdf2D` | `circleSdf`, `boxSdf`, `roundedBoxSdf`, `polygonSdf`, `starSdf`, `segmentSdf(x1, y1, x2, y2, width)`, `arcSdf(radius, sweep, width, angle)`, `triangleSdf(size)`, `ellipseSdf(w, h)`, `heartSdf(size)` (+ `.union`, `.subtract`, `.intersect`, `.smoothUnion(other, k)`, `.smoothSubtract(other, k)`, `.onion(thickness)`, `.round(radius)`) | `.shade()`, `.fill()`, `.stroke()`, `.contour()` (rings at equal distances from the shape; `bands` per unit of distance) |
| `Sdf3D` | `sphereSdf`, `torusSdf`, `boxFrameSdf`, `cuboidSdf(w, h, d)`, `cylinderSdf(radius, halfHeight)`, `octahedronSdf`, `capsuleSdf(halfHeight, radius)`, `coneSdf(halfHeight, radius, topRadius)`, `ellipsoidSdf(rx, ry, rz)`, `linkSdf(halfLength, radius, thickness)`, `hexPrismSdf(radius, halfHeight)`, `planeSdf` (+ `.repeat(cell)` in all three axes, `.repeatZ(cell)` along z only, `.polarRepeat(count)` round the y axis, `.mirrorX()` / `.mirrorY()` / `.mirrorZ()`, `.bend(amount)`, `.round(radius)`, `.onion(thickness)`, `.smoothSubtract(other, k)`, `.smoothIntersect(other, k)`; `.displace(sfield3)`, `.warp(v3field)`; displace a solid such as a large sphere rather than `planeSdf`, which has no inside and tears where the field is above 0.5) | `.sphereMarch()` / `.march()` |
| `SField3D` | `vnoise3`, `fbm3`, `worley3` (+ `.translate`, `.scroll`, `.warp`, `.mask(sdf3)`, `.remap`; `remap(hi, lo)` inverts, e.g. `worley3().remap(0.15, 0)` is dense at the cell points) | `.volumeMarch()`, or `.colorize()` → `V4Field3D` |
| `V4Field3D` | `SField3D.colorize(lo, hi)` | `.volumeMarch()` |
| `V2Field2D` / `V3Field3D` | `curl2`, `flow2` / `curl3`, `flow3` | none: pass to `.warp()` |

Primitives carry no preset looks: every colour, light and motion is a param with a neutral default, and named looks belong to the app (cymal's `VISUAL_PRESET_SCRIPTS`).

- `.palette(a, b, c, d, amount)`: `a + b * cos(2*pi*(c * t + d))` per channel (`[r, g, b, _]`). On `Color2D`, `t` is luminance; on `SField2D` it is the field value.
- `.march()` / `.sphereMarch()`: `skyColor` (a flat sky), `sky` (any colour chain, e.g. `sky: solid(0, 0, 0.1).add(stars, 1)`, read at each pixel where rays miss and blended into by fog; replaces `skyColor`; options-object only), `lightPos`, `lightColor`, `material0..2` (hits with matId < 1, 1..2, > 2), `ambient`, `depthShade` (0 = Lambert, 1 = brightness by hit distance), and a cosine palette over `dist * acidFreq` (`paletteA..D`, `paletteGain`, 0 = off). Per material (`[m0, m1, m2, _]`): `translucency` lets light through thin parts, strongest with the light behind (ice, wax, paper), and `emissive` adds the material's colour unlit (lanterns, lamps); `shininess` is the specular exponent. `texture` (per material) shows `field * amount` from a shape's `.texture(sfield3, amount)`: 0 leaves the surface alone, positive goes toward white (frost, cracks), negative darker and, for a translucent material, clearer. Put `.texture()` before `.rotate()` / `.translate()` so it stays on the shape as it moves. Example: `octahedronSdf(1, 1.5).texture(worley3(4, 0.6, 0).remap(0.5, 0.7), 1).rotate(0, time, 0).march({ translucency: [0, 1, 0, 0], texture: [0, 1, 0, 0] })`.
- `.heightMarch()`: moves only through `speed`, `bobAmp` / `bobRate` and `skySpeed` (0 = still). The camera sits at `time * speed`, so keep `speed` constant: a speed that follows the music (`speed: 1 + m.bass`) jumps the camera further each second. `yaw` turns the view left or right while flying straight and `pitch` tilts it (radians); both are safe to animate. Colours are `paletteA..D` / `paletteGain` (terrain tint and sky), `groundColor`, `lightColor`, `rim`, `ambient`. Land by height and slope: `rockColor` where the slope passes `rockSlope` (0 = off), `snowColor` above `snowLine`, a sea of `waterColor` at `waterLevel` (heights run 0.2 .. 0.2 + `heightScale`). `skyPalette: 0` swaps the palette sky for a gradient from `skyHorizon` to `skyTop`. `detailAmount` / `detailScale` add finer noise to the shading only (rock grain); octaves smaller than a few pixels drop out, so it does not shimmer. `sunElevation` / `sunAzimuth` (radians, `sunElevation` > 0) light the land from a sun fixed in the sky; by default the light travels with the camera just above the ground, so the light on each hill shifts as you pass. Mountains read as real when they are wide and few: a low `scale` and a large `heightScale`, with the camera above the peaks. Example: `erodedFbm(4, 0.5, 2, 1.2, 0, 7).heightMarch({ altitude: 7, heightScale: 8, waterLevel: 1.5, snowLine: 3.6, rockSlope: 0.3, paletteGain: 0, skyPalette: 0, ambient: 0.3, detailAmount: 0.35, sunElevation: 0.35 })`.
- `.twist(amount, axis)` rotates about `'x' | 'y' | 'z'` per unit along it; `.swirl(amount)` rotates x/y per unit of distance from the origin, coiling repeated scenes into a vortex. Both bend distances, so lower `.march({ stepScale })` for strong values.
- `.tile(cellSize)` repeats a 2D image in square cells `cellSize` screen heights across, centred on the screen: shade one shape at the centre, then tile it (rows of lanterns, wallpaper). `.repeat()` is its 3D counterpart.
- 2D coordinate ops (`.translate(x, y)`, `.rotate(angle, speed)`, `.scale()`, `.tile()`, `.kaleid()`, `.waveWarp()`, `.domainWarp()`) work on colour, on 2D scalar fields and on 2D shapes before `.shade()`: `circleSdf(0.04).translate(0.5, 0).rotate(0, 1)` orbits the centre. 2D shape units: the frame is 2 tall, (0, 0) is the centre, +y is up. Scaling a shape scales its edge width too.
- `.heartbeat(pulseAmp, rate, gain, lift)`.
- `particles(density, size, speedX, speedY, streak, twinkle, seed)`: snow, rain, sparks or dust in three depth layers, grey on black. `speedY` < 0 falls; `streak` ~10 makes rain; tint it with `.color()` and lay it over a scene with `.add()`.

To grade a finished image, `.gradientMap(lo, mid, hi, amount)` maps luminance onto three colour stops.

`.ascii(cell, threshold, lineWidth, ink, paper, tone, aspect, stability)` redraws the image as line-art ASCII in the Japanese AA style: each character cell gets the character whose strokes best follow the edges inside it (`／ ＼ ￣ ＿ ノ く へ 人 （ ⌒` and so on, 57 of them), and cells without a line are filled with `．` `：` `；` by tone. Outlines come first; it does not map brightness to a ramp of ever denser characters. The characters are drawn from strokes in the shader, not taken from a font.

- `cell` (default 16): character height in pixels, a whole number from 8 to 96. A constant: it cannot follow the music.
- `threshold` (0.3): how strong an edge must be to be drawn (1 = a full step in red, green, blue or alpha, black to white for instance; two colours of the same brightness still make an edge). The default keeps outlines and drops shading; lower (0.1) picks up fainter detail, which on a painted or shaded image turns into clutter.
- `lineWidth` (1): stroke thickness, relative to type at that size.
- `ink` (`[0, 0, 0, 1]`), `paper` (`[1, 1, 1, 1]`): stroke and background colours. Where either is transparent the image shows through as colour blocks, one colour per cell (the image averaged around the cell centre): `paper: [0, 0, 0, 0]` draws the characters over a mosaic of the picture, `ink: [0, 0, 0, 0]` with an opaque paper cuts the characters out of the paper and shows the blocks through them (colour ASCII on `paper: [0, 0, 0, 1]`). Alphas between 0 and 1 mix the colour with the block.
- `tone` (1): the dot fill. Positive shades dark areas (a drawing on a light ground), negative shades bright areas (light shapes on a dark ground, which is most generated visuals), 0 turns it off. Larger values fill more.
- `aspect` (0.5): cell width / height, from 0.25 to 1. 0.5 is half-width characters, 1 a square cell. A constant.
- `stability` (0): how firmly a cell keeps its character from one frame to the next, from 0 to 1. On moving images a cell whose edges sit between two characters flips between them, and a cell near `threshold` or a tone boundary blinks on and off. With `stability` above 0 the pick pass reads its own previous frame: a new character must beat the cell's current one by a margin, a cell that had a line keeps it down to a lower edge strength, and the dot fill only changes level past its band boundary. 0 picks afresh every frame (the old behaviour); 0.5 removes most flicker; 1 also holds characters a little after the image has moved on. It can follow the music.

```js
src().ascii().out()                                                          // a drawing: black on white, hair and clothes dotted
sphereSdf(0.9).translate(0, 0, 3).march().ascii(16, 0.1, 1, [0, 0, 0, 1], [1, 1, 1, 1], -1).out()
shape(4, 0.3).rotate(0, 0.2).ascii(24, () => 0.1 + m.kick * 0.2, 1, [1, 1, 1, 1], [0, 0, 0, 0.6], 0, 1).out()
osc(8).kaleid(4).ascii({ stability: 0.5 }).out()                           // moving: characters hold instead of flickering
src().ascii({ ink: [0, 0, 0, 0], paper: [0, 0, 0, 1] }).out()             // colour ASCII: each character in its cell's colour, on black
```

An image of smooth gradients (a bare `osc()`) has no outlines, so only the dots appear. Detail smaller than a cell turns into noise.

**With a real font.** `.ascii({ font: true })`, or after positional arguments `.ascii(12, { font: true })` (an options object may follow them in any call), takes its characters from a font atlas instead of the stroke table. The font is built into `@cymal/pixi-effect`: its `FxEffect` loads it on first use, so a script needs nothing else (only the paper is drawn until the file arrives). A string instead of `true` is the name of an atlas the host supplies, `.ascii({ font: 'aa' })` with `effect.setTexture('aa', texture)`. The script only names the texture; where Hydra writes `s0.initImage(url)` and `src(s0)`, the host loads the image here. The atlas holds each glyph as a distance field plus an 8 x 8 mask the pick pass matches against the edges, laid out by `buildAsciiFontAtlas` (`src/font/asciiFontAtlas.ts`). `@cymal/pixi-effect` ships one baked from Sarasa Mono J (`assets/ascii-font/`), a script that bakes others (`bake:ascii-font`), and `createAsciiFont({ fontFamily })` to build one in the browser from any font it has. With a font, `lineWidth` 1 is the font's own weight, the tone glyphs are the atlas's (`. : ; i` by default); the default line glyphs are punctuation, a few letters and the half-width katakana that read as strokes (`ﾉ ｿ ﾊ ﾍ ﾚ ﾌ ｲ ...`), because a larger set fills busy areas with characters that look like noise (`ASCII_FONT_LINE_CHARS_FULL` and `sarasa-mono-j-full.png` have all of the half-width katakana; a host can supply that file under a name), and the atlas should be baked at the `aspect` the script uses. A glyph sits where the font puts it, so an edge that crosses a cell off-centre gets the nearest-looking glyph, not a stroke at its exact place as the stroke table gives.

Detail comes from how many cells cover the subject, so it is set by `cell` and by how large the subject is drawn: a face 100 px wide is 12 cells at the default size and cannot show eyes, the same face drawn at twice the size can. No parameter can add that, since characters smaller than about 4 x 8 px stop being readable.

Limits: keep the effect's `resolution` option at 1 (the default). Below 1 the characters fall out of step with their cells unless `.ascii()` is the chain's last step and `resolution` is at least 2 / the cell width. On a display with a device pixel ratio above 1 an edge that runs along a cell boundary can be drawn by both cells, as a double line.

### Stitching a whole song: `stitch()`

`stitch(scene(chain, seconds, options?), ...)` plays one chain after another by song time, the visual counterpart of Strudel's `arrange`. Methods after `stitch(...)` are a shared tail applied to every scene; there is one `.out()`, at the end.

```js
stitch(
  scene(fbm3(4).volumeMarch({ density: () => 3 + m.bass * 4 }), 8 * m.cycle, { fadeIn: 6 }),
  scene(osc(8).kaleid(6).feedback(0.9), 12 * m.cycle),
  scene(torusSdf().repeat().swirl(() => v.progress * 0.2).march(), 16 * m.cycle, { fadeOut: 4 }),
).bloom(0.7).filmGrain(0.04, 24).out()
```

- Durations are seconds. Expressions over the music (`8 * m.cycle`) are evaluated at runtime, as is any bare argument that reads the context.
- Inside a scene, bindings also read `v.progress` (0..1), `v.elapsed` (seconds) and `v.duration`.
- `fadeIn` / `fadeOut` fade the stitched chain, tail included (the whole frame, when the stitch starts the script): seconds fades from / to black, `[seconds, [r, g, b, a?]]` from / to that colour, with `a` as the fade's strength (e.g. a white flash that leaves 15% of the picture: `fadeIn: [0.6, [1, 1, 1, 0.85]]`).
- A cut resets stateful effects (`feedback`). Past the last scene the stitch loops.
- `stitch` starts a chain: the script's own, or one given to another chain (`src(s0).ascii().blend(stitch(...).filmGrain(), 0.6).out()`, or the stitch kept in a `const` first). Its fades then fade that chain, not what is drawn over it. A script has one `stitch`; `scene()` only goes inside it.
- A colour chain given to another (`.blend(chain, 0.5)`, `.add(chain)`, ...) may hold steps that take passes of their own (`bloom`, `feedback`, `ascii`): it is then drawn to a target first, one more full-frame pass, and read from there. Read past the frame's edge (by a coordinate step after the blend) it gives its edge, where a chain without such steps is computed anew.

`compileFxLive()` returns `arrangement` (`scenes`, `locate(songSeconds, ctx)`) for a stitched chain; `FxScenePlayer` in `@cymal/pixi-effect` drives it. `compileFx()` (single pass list) rejects arranged chains.

## Testing

```bash
pnpm --filter @cymal/fxlang test            # compiler structure (Node)
pnpm --filter @cymal/pixi-effect test:gpu   # every primitive compiled on WebGL2 + WebGPU, GLSL/WGSL render parity,
                                               # and multipass effects (bloom, feedback) through the real FxEffect on each backend
```

The GPU suite runs in headless Chromium (SwiftShader on Linux, no GPU needed). Set `CHROME_PATH` if Playwright's browser is not installed. Run it after touching any shader text: string tests cannot tell whether a shader compiles.

## Compiling `.slang` Primitives

Built-in primitives in `src/primitives/slang/*.slang` are compiled into `src/primitives/generated/slangShaders.ts` (GLSL ES 3.00 + WGSL):

```bash
pnpm --filter @cymal/fxlang build:slang
```

- When `.slang` sources match the committed `@slang-source-hash`, Vite builds skip recompilation in <2ms.
- When a `.slang` file changes and no local `slangc` is found, `@cymal/fxlang` automatically downloads and caches the pinned official `slangc` release under `node_modules/.cache/fxlang-slangc/`.
- Multipass primitives (`bloom`, `feedback`) keep their shader logic in `.slang` **kernels** (manifest entries with `kernel: true`, e.g. `bloomBlurH`, `feedbackTrail`). A kernel compiles like any other primitive but is not registered as a chain step; the multipass `expand()` pulls it in with `kernelPass()` (`src/primitives/kernels.ts`) and adds only a few lines of per-backend glue that read uniforms and sample the pass's textures. Never hand-write the same logic in GLSL and WGSL: put it in a kernel.
- Renderer bridges (`.march()` / `.sphereMarch()`, `.heightMarch()`, `.volumeMarch()`, `.heightmapNormal()`) are also Slang: `slang/bridge*.slang` (manifest `category: 'bridge'`). A bridge calls the upstream chain through a placeholder such as `fx_scene_sdf(p)` or `fx_scene_height(xz)`; the manifest gives each placeholder a stub body so `slangc` can compile the file, and the extractor drops the stub again. When a script compiles, `instantiateBridge()` (`src/primitives/bridgeShaders.ts`) renames the placeholder to the real upstream function, and the bridge function and its helpers to per-call-site names.
- Environment overrides: `SLANGC_PATH` (custom binary), `FXLANG_SLANG_CACHE_DIR` (custom cache dir), `FXLANG_NO_DOWNLOAD=1` (disable auto-download).

## License

MIT — see [LICENSE](LICENSE).
