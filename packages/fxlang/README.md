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
    .hue(() => melody)
    .filmGrain(0.04, 24.0)
    .out()
`);
```

### Scene fields and renderer bridges

Besides 2D pixel chains, fxlang composes typed scene fields and turns them into pixels with a renderer bridge (see [`docs/fxlang-scene-renderer-design.md`](../../docs/fxlang-scene-renderer-design.md)):

```js
// 3D density field, advected by a curl-noise flow, rendered volumetrically
fbm3(5, 0.5, 2.0, 1.6, 0.1)
  .warp(curl3(1.2, 0.2), 0.35)
  .remap(0.35, 0.75)
  .mask(sphereSdf(1.0), 0.3)
  .volumeMarch({ steps: 64, lightSteps: 6, density: () => 4 + bass * 4 })
  .hue(() => melody)
  .out()
```

| Domain | Sources | Bridge to pixels |
| --- | --- | --- |
| `SField2D` | `vnoise`, `fbm` | `.palette()`, `.heightmapNormal()`, `.heightMarch()` |
| `Sdf2D` | `circleSdf`, `boxSdf`, `starSdf`, ... | `.shade()`, `.fill()`, `.stroke()` |
| `Sdf3D` | `sphereSdf`, `torusSdf`, `boxFrameSdf`, ... (+ `.displace(sfield3)`, `.warp(v3field)`) | `.sphereMarch()` / `.march()` |
| `SField3D` | `vnoise3`, `fbm3`, `worley3` (+ `.translate`, `.scroll`, `.warp`, `.mask(sdf3)`, `.remap`; `remap(hi, lo)` inverts, e.g. `worley3().remap(0.15, 0)` is dense at the cell points) | `.volumeMarch()`, or `.colorize()` → `V4Field3D` |
| `V4Field3D` | `SField3D.colorize(lo, hi)` | `.volumeMarch()` |
| `V2Field2D` / `V3Field3D` | `curl2`, `flow2` / `curl3`, `flow3` | none: pass to `.warp()` |

Primitives carry no preset looks: every colour, light and motion is a param with a neutral default, and named looks belong to the app (cymal's `VISUAL_PRESET_SCRIPTS`).

- `.palette(a, b, c, d, amount)`: `a + b * cos(2*pi*(c * t + d))` per channel (`[r, g, b, _]`). On `Color2D`, `t` is luminance; on `SField2D` it is the field value.
- `.march()` / `.sphereMarch()`: `skyColor`, `lightPos`, `lightColor`, `material0..2` (hits with matId < 1, 1..2, > 2), `ambient`, `depthShade` (0 = Lambert, 1 = brightness by hit distance), and a cosine palette over `dist * acidFreq` (`paletteA..D`, `paletteGain`, 0 = off).
- `.heightMarch()`: moves only through `speed`, `bobAmp` / `bobRate` and `skySpeed` (0 = still); colours are `paletteA..D` / `paletteGain` (terrain tint and sky), `groundColor`, `lightColor`, `rim`.
- `.twist(amount, axis)` rotates about `'x' | 'y' | 'z'` per unit along it; `.swirl(amount)` rotates x/y per unit of distance from the origin, coiling repeated scenes into a vortex. Both bend distances, so lower `.march({ stepScale })` for strong values.
- `.heartbeat(pulseAmp, rate, gain, lift)`.

To grade a finished image, `.gradientMap(lo, mid, hi, amount)` maps luminance onto three colour stops.

### Arranging a whole song: `arrange()`

`arrange(scene(chain, seconds, options?), ...)` plays one chain after another by song time, like Strudel's `arrange`. Methods after `arrange(...)` are a shared tail applied to every scene; there is one `.out()`, at the end.

```js
arrange(
  scene(fbm3(4).volumeMarch({ density: () => 3 + bass * 4 }), 8 * cycle, { fadeIn: 6 }),
  scene(osc(8).kaleid(6).feedback(0.9), 12 * cycle),
  scene(torusSdf().repeat().swirl(() => sceneProgress * 0.2).march(), 16 * cycle, { fadeOut: 4 }),
).bloom(0.7).filmGrain(0.04, 24).out()
```

- Durations are seconds. Expressions over context values (`8 * cycle`, where `cycle` is seconds per cycle and `bpm` is supplied too) are evaluated at runtime, as is any bare argument that reads the context.
- Inside a scene, bindings also read `sceneTime` (seconds), `sceneProgress` (0..1), `sceneDuration`, `sceneIndex` and `songTime`.
- `fadeIn` / `fadeOut` (seconds) fade the whole frame, tail included, from and to black.
- A cut resets stateful effects (`feedback`). Past the last scene the arrangement loops.
- `arrange` must start the outermost chain; `scene()` only goes inside it.

`compileFxLive()` returns `arrangement` (`scenes`, `locate(songSeconds, ctx)`) for an arranged chain; `FxScenePlayer` in `@cymal/pixi-effect` drives it. `compileFx()` (single pass list) rejects arranged chains.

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
- Environment overrides: `SLANGC_PATH` (custom binary), `FXLANG_SLANG_CACHE_DIR` (custom cache dir), `FXLANG_NO_DOWNLOAD=1` (disable auto-download).

## License

MIT — see [LICENSE](LICENSE). Individual `.slang` visual shaders carry their own attribution headers.
