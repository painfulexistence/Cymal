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

For scenes whose own shading has a fixed palette (`.march()`, `.heightMarch()`, `.palette()`), grade the result with `.gradientMap(lo, mid, hi, amount)`: luminance mapped onto three colour stops.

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
