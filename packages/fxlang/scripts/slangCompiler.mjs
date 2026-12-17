import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Pinned official `shader-slang/slang` GitHub Release version for reproducible builds. */
export const SLANG_VERSION = '2026.18.3';

const PLATFORM_ASSET_MAP = {
  'darwin:arm64': { suffix: 'macos-aarch64', ext: 'tar.gz', bin: 'bin/slangc' },
  'darwin:x64': { suffix: 'macos-x86_64', ext: 'tar.gz', bin: 'bin/slangc' },
  'linux:x64': { suffix: 'linux-x86_64', ext: 'tar.gz', bin: 'bin/slangc' },
  'linux:arm64': { suffix: 'linux-aarch64', ext: 'tar.gz', bin: 'bin/slangc' },
  'win32:x64': { suffix: 'windows-x86_64', ext: 'zip', bin: 'bin/slangc.exe' },
  'win32:arm64': { suffix: 'windows-aarch64', ext: 'zip', bin: 'bin/slangc.exe' },
};

/**
 * Resolve the official `shader-slang/slang` release archive metadata for a given platform/arch.
 * Returns `null` for unsupported targets.
 */
export function getSlangReleaseAsset(
  platform = process.platform,
  arch = process.arch,
  version = SLANG_VERSION,
) {
  const entry = PLATFORM_ASSET_MAP[`${platform}:${arch}`];
  if (!entry) return null;
  const assetName = `slang-${version}-${entry.suffix}.${entry.ext}`;
  return {
    version,
    assetName,
    archiveType: entry.ext,
    binaryRelPath: entry.bin,
    url: `https://github.com/shader-slang/slang/releases/download/v${version}/${assetName}`,
  };
}

/**
 * Default local cache directory for auto-downloaded `slangc` binaries.
 * Respects `FXLANG_SLANG_CACHE_DIR`; otherwise places cache under `node_modules/.cache/fxlang-slangc/v<version>`.
 */
export function getDefaultSlangCacheDir(version = SLANG_VERSION) {
  if (process.env.FXLANG_SLANG_CACHE_DIR) {
    return path.resolve(process.env.FXLANG_SLANG_CACHE_DIR);
  }
  const pkgRoot = path.resolve(__dirname, '..');
  const workspaceNodeModules = path.resolve(pkgRoot, '../../node_modules');
  const base = fs.existsSync(workspaceNodeModules)
    ? path.join(workspaceNodeModules, '.cache', 'fxlang-slangc')
    : path.join(os.tmpdir(), 'fxlang-slangc');
  return path.join(base, `v${version}`);
}

/**
 * Resolve the `slangc` executable path:
 *   1. `SLANGC_PATH` env var
 *   2. Cached auto-downloaded binary under `cacheDir`
 *   3. System `PATH` / standard Homebrew paths
 * Returns `null` if `slangc` is unavailable locally.
 */
export function findSlangc({
  version = SLANG_VERSION,
  cacheDir = getDefaultSlangCacheDir(version),
} = {}) {
  const asset = getSlangReleaseAsset(process.platform, process.arch, version);
  const cachedBin = asset ? path.join(cacheDir, asset.binaryRelPath) : null;

  const candidates = [
    process.env.SLANGC_PATH,
    cachedBin && fs.existsSync(cachedBin) ? cachedBin : null,
    'slangc',
    '/usr/local/bin/slangc',
    '/opt/homebrew/bin/slangc',
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-v'], { stdio: 'ignore' });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

/**
 * Ensure a working `slangc` binary is available, automatically downloading and caching
 * the pinned official release from `shader-slang/slang` if not found locally.
 * Returns the executable path, or `null` if unavailable/offline.
 */
export async function ensureSlangc({
  version = SLANG_VERSION,
  cacheDir = getDefaultSlangCacheDir(version),
  autoDownload = process.env.FXLANG_NO_DOWNLOAD !== '1',
  quiet = false,
} = {}) {
  const existing = findSlangc({ version, cacheDir });
  if (existing) return existing;
  if (!autoDownload) return null;

  const asset = getSlangReleaseAsset(process.platform, process.arch, version);
  if (!asset) {
    if (!quiet) {
      console.warn(
        `[fxlang] Unsupported platform for slangc auto-download: ${process.platform}/${process.arch}`,
      );
    }
    return null;
  }

  const targetBin = path.join(cacheDir, asset.binaryRelPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-slangc-dl-'));
  const archivePath = path.join(tmpDir, asset.assetName);

  try {
    if (!quiet) {
      console.log(`[fxlang] Downloading pinned slangc v${version} (${asset.assetName})...`);
    }
    const res = await fetch(asset.url);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} downloading ${asset.url}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(archivePath, buf);

    fs.mkdirSync(cacheDir, { recursive: true });
    if (asset.archiveType === 'tar.gz') {
      execFileSync('tar', ['-xzf', archivePath, '-C', cacheDir], { stdio: 'pipe' });
    } else {
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Expand-Archive -LiteralPath '${archivePath}' -DestinationPath '${cacheDir}' -Force`,
        ],
        { stdio: 'pipe' },
      );
    }

    if (process.platform !== 'win32' && fs.existsSync(targetBin)) {
      fs.chmodSync(targetBin, 0o755);
    }
    execFileSync(targetBin, ['-v'], { stdio: 'ignore' });
    if (!quiet) {
      console.log(`[fxlang] Cached slangc v${version} at ${targetBin}`);
    }
    return targetBin;
  } catch (err) {
    if (!quiet) {
      console.warn(
        `[fxlang] Failed to auto-download slangc v${version}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const SLANG_TYPE = {
  f32: 'float',
  vec2: 'float2',
  vec4: 'float4',
};

/**
 * Build a minimal synthetic Slang translation unit that wraps a primitive's `.slang` source
 * with the `@cymal/pixi-effect` contract prelude and a fragment entry point calling `fx_prim_<name>`.
 */
function buildWrapperSlang(spec, slangSource) {
  const { name, tier, category, params } = spec;
  const lines = [
    'uniform float fx_time;',
    'uniform float2 fx_resolution;',
    'Sampler2D fx_input_tex;',
    '',
    'float4 fx_sample_input(float2 uv) {',
    '    return fx_input_tex.Sample(uv);',
    '}',
    '',
    // Bridge placeholders (e.g. `fx_scene_sdf`) get stand-in bodies so slangc can compile the bridge;
    // the extractor drops them again, and fxlang renames the calls per call site.
    ...(spec.placeholders ?? []).map((ph) => ph.stub),
    '',
    slangSource.trim(),
    '',
  ];

  // Uniforms for every primitive parameter so slangc cannot constant-fold them away
  params.forEach((p, idx) => {
    lines.push(`uniform ${SLANG_TYPE[p.type]} __fx_p${idx};`);
  });
  lines.push('uniform float4 __fx_colA;');
  lines.push('uniform float4 __fx_colB;');
  lines.push('');

  const pArgs = params.map((_, idx) => `__fx_p${idx}`);
  let callExpr;
  if (tier === 'neighborhood' || category === 'source') {
    callExpr = `fx_prim_${name}(${['uv', ...pArgs].join(', ')})`;
  } else if (category === 'coord') {
    callExpr = `fx_sample_input(fx_prim_${name}(${['uv', ...pArgs].join(', ')}))`;
  } else if (category === 'color') {
    callExpr = `fx_prim_${name}(${['__fx_colA', 'uv', ...pArgs].join(', ')})`;
  } else if (category === 'combine') {
    callExpr = `fx_prim_${name}(${['__fx_colA', '__fx_colB', ...pArgs].join(', ')})`;
  } else if (category === 'scalarColor') {
    callExpr = `fx_prim_${name}(${['__fx_colA.x', 'uv', ...pArgs].join(', ')})`;
  } else if (category === 'vec3Color') {
    callExpr = `fx_prim_${name}(${['__fx_colA.xyz', 'uv', ...pArgs].join(', ')})`;
  } else if (category === 'coord3') {
    callExpr = `fx_sample_input(fx_prim_${name}(${['float3(uv, fx_time)', ...pArgs].join(', ')}).xy)`;
  } else if (category === 'bridge') {
    callExpr = (spec.call ?? `fx_prim_${name}(uv, $ARGS)`).replace('$ARGS', pArgs.join(', '));
  } else if (category === 'sdf3') {
    callExpr = `fx_prim_${name}(${['float3(uv, fx_time)', ...pArgs].join(', ')}).xyxy`;
  } else if (category === 'scalar2') {
    // A float from a 2D point: a 2D SDF shape or a 2D scalar field.
    callExpr = `float4(fx_prim_${name}(${['uv', ...pArgs].join(', ')}))`;
  } else if (category === 'scalarOp') {
    // float -> float at a 2D point: a 2D SDF or scalar-field op (onion, round, terrace).
    callExpr = `float4(fx_prim_${name}(${['__fx_colA.x', 'uv', ...pArgs].join(', ')}))`;
  } else if (category === 'scalarCombine') {
    callExpr = `float4(fx_prim_${name}(${['__fx_colA.x', '__fx_colB.x', ...pArgs].join(', ')}))`;
  } else if (category === 'sdf3Op') {
    // (distance, matId) -> (distance, matId) at a 3D point: round, onion.
    callExpr = `fx_prim_${name}(${['__fx_colA.xy', 'float3(uv, fx_time)', ...pArgs].join(', ')}).xyxy`;
  } else if (category === 'sdf3Combine') {
    callExpr = `fx_prim_${name}(${['__fx_colA.xy', '__fx_colB.xy', ...pArgs].join(', ')}).xyxy`;
  } else if (category === 'field3') {
    callExpr = `fx_prim_${name}(${["float3(uv, fx_time)", ...pArgs].join(", ")}).xxxx`;
  } else {
    // combineCoord
    callExpr = `fx_sample_input(fx_prim_${name}(${['uv', '__fx_colB', ...pArgs].join(', ')}))`;
  }

  lines.push('[shader("fragment")]');
  lines.push('float4 __fx_entry(float2 uv : TEXCOORD0) : SV_Target {');
  lines.push(`    return ${callExpr};`);
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}

/** Remove a specific top-level C/WGSL function definition by exact name (handles nested braces). */
function removeFunctionBlock(code, headerRegex) {
  const match = headerRegex.exec(code);
  if (!match) return code;
  const start = match.index;
  const openBrace = code.indexOf('{', start + match[0].length - 1);
  if (openBrace === -1) return code;
  let depth = 0;
  let end = openBrace;
  for (let i = openBrace; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  return `${code.slice(0, start)}\n${code.slice(end)}`;
}

/**
 * Extract pure GLSL helper + primitive function definitions from `slangc -target glsl` output
 * and normalize contract symbols (`fx_time`, `fx_resolution`, `fx_sample_input`, `fx_prim_<name>`).
 */
function extractGlslSnippet(rawGlsl, primName, placeholders = []) {
  let body = rawGlsl;
  const gpIdx = body.indexOf('}globalParams_0;');
  if (gpIdx !== -1) {
    body = body.slice(gpIdx + '}globalParams_0;'.length);
  } else {
    // Strip leading #version / layout / uniform sampler declarations when no GlobalParams struct was emitted
    body = body
      .replace(/^#version[^\n]*\n/gm, '')
      .replace(/^layout\([^)]*\)\s*(?:uniform|buffer)\s*;\n?/gm, '')
      .replace(/^layout\([^)]*\)\s*\n?uniform\s+sampler2D\s+[^;]+;\n?/gm, '');
  }

  // Strip the trailing wrapper entry point & I/O declarations
  for (const marker of ['\nlayout(location = 0)', '\nvoid main()']) {
    const idx = body.indexOf(marker);
    if (idx !== -1) {
      body = body.slice(0, idx);
    }
  }

  // Remove the synthetic fx_sample_input_0 wrapper function regardless of where Slang placed it
  body = removeFunctionBlock(body, /\bvec4\s+fx_sample_input_0\s*\([^)]*\)\s*\{/);

  body = body
    .replaceAll('globalParams_0.fx_time_0', 'fx_time')
    .replaceAll('globalParams_0.fx_resolution_0', 'fx_resolution')
    .replaceAll('fx_sample_input_0(', 'fx_sample_input(')
    .replace(/\(texture\(\(fx_input_tex_0\),\s*\(([^)]+)\)\)\)/g, 'fx_sample_input($1)')
    .replace(/texture\(\(fx_input_tex_0\),\s*/g, 'fx_sample_input(')
    .replaceAll(`fx_prim_${primName}_0`, `fx_prim_${primName}`);

  for (const ph of placeholders) {
    body = removeFunctionBlock(body, new RegExp(`^(?:float|vec[234])\\s+${ph}_0\\s*\\([^)]*\\)\\s*\\{`, 'm'));
    body = body.replace(new RegExp(`\\b${ph}_0\\b`, 'g'), ph);
  }

  // Prefix any remaining helper functions emitted by Slang so fused passes never collide
  const helperNames = [];
  const fnRe = /^(?:float|int|bool|vec[234]|mat[234]|void)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/gm;
  let m;
  while ((m = fnRe.exec(body)) !== null) {
    const fn = m[1];
    if (fn !== `fx_prim_${primName}` && fn !== 'fx_sample_input' && !placeholders.includes(fn)) {
      helperNames.push(fn);
    }
  }
  for (const fn of helperNames) {
    const prefixed = `fx_sg_${primName}_${fn}`;
    body = body.replace(new RegExp(`\\b${fn}\\b`, 'g'), prefixed);
  }

  return body.trim();
}

/**
 * Extract pure WGSL helper + primitive function definitions from `slangc -target wgsl` output
 * and normalize contract symbols (`fxUniforms.fx_time`, `fxUniforms.fx_resolution`, `fx_sample_input`, `fx_prim_<name>`).
 */
function extractWgslSnippet(rawWgsl, primName, placeholders = []) {
  let body = rawWgsl;
  const gpMarker = 'var<uniform> globalParams_0 : GlobalParams_std140_0;';
  const gpIdx = body.indexOf(gpMarker);
  if (gpIdx !== -1) {
    body = body.slice(gpIdx + gpMarker.length);
  } else {
    body = body.replace(/^@binding\([^)]*\)\s*@group\([^)]*\)\s*var\s+[^;]+;\n?/gm, '');
  }

  const fragIdx = body.indexOf('\n@fragment');
  if (fragIdx !== -1) {
    body = body.slice(0, fragIdx);
  }

  // Drop the wrapper entry point's I/O structs: every primitive gets the same `pixelOutput_0` /
  // `pixelInput_0` names, so leaving them in breaks any fused pass with two Slang primitives.
  body = body.replace(/^struct\s+pixel(?:Output|Input)_\d+\s*\{[^}]*\};\n?/gm, '');

  // Remove the synthetic fx_sample_input_0 wrapper function regardless of where Slang placed it
  body = removeFunctionBlock(body, /\bfn\s+fx_sample_input_0\s*\([^)]*\)\s*->\s*vec4<f32>\s*\{/);

  body = body
    .replaceAll('globalParams_0.fx_time_0', 'fxUniforms.fx_time')
    .replaceAll('globalParams_0.fx_resolution_0', 'fxUniforms.fx_resolution')
    .replaceAll('fx_sample_input_0(', 'fx_sample_input(')
    .replace(
      /\(textureSample\(\(fx_input_tex_texture_0\),\s*\(fx_input_tex_sampler_0\),\s*\(([^)]+)\)\)\)/g,
      'fx_sample_input($1)',
    )
    .replace(/textureSample\(\(fx_input_tex_texture_0\),\s*\(fx_input_tex_sampler_0\),\s*/g, 'fx_sample_input(')
    .replaceAll(`fx_prim_${primName}_0`, `fx_prim_${primName}`);

  for (const ph of placeholders) {
    body = removeFunctionBlock(body, new RegExp(`^fn\\s+${ph}_0\\s*\\([^)]*\\)\\s*->\\s*[^{]+\\{`, 'm'));
    body = body.replace(new RegExp(`\\b${ph}_0\\b`, 'g'), ph);
  }

  // Prefix any remaining helper functions emitted by Slang (e.g. `lerp_0`, `fx_dn_map_0`) to prevent collisions
  const helperNames = [];
  const fnRe = /^fn\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/gm;
  let m;
  while ((m = fnRe.exec(body)) !== null) {
    const fn = m[1];
    if (fn !== `fx_prim_${primName}` && fn !== 'fx_sample_input' && !placeholders.includes(fn)) {
      helperNames.push(fn);
    }
  }
  for (const fn of helperNames) {
    const prefixed = `fx_sw_${primName}_${fn}`;
    body = body.replace(new RegExp(`\\b${fn}\\b`, 'g'), prefixed);
  }

  return body.trim();
}

const memCache = new Map();

/**
 * Bump whenever `extractGlslSnippet` / `extractWgslSnippet` change their output, so the
 * `@slang-source-hash` fast path regenerates `slangShaders.ts` instead of keeping stale code.
 */
const EXTRACTOR_VERSION = 3;

/**
 * Compile a single `.slang` primitive source into `{ glsl, wgsl }` using `slangc`.
 * Results are memoized in-memory by content hash for instant Vite HMR rebuilds.
 */
export function compileSlangPrimitive(spec, slangSource, slangcBin = findSlangc()) {
  if (!slangcBin) {
    throw new Error('slangc executable not found on PATH (set SLANGC_PATH or install Slang).');
  }
  const wrapper = buildWrapperSlang(spec, slangSource);
  const hash = createHash('sha1').update(wrapper).digest('hex');
  const cached = memCache.get(hash);
  if (cached) return cached;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-slang-'));
  const inFile = path.join(tmpDir, `${spec.name}.slang`);
  const glslOut = path.join(tmpDir, `${spec.name}.glsl`);
  const wgslOut = path.join(tmpDir, `${spec.name}.wgsl`);

  try {
    fs.writeFileSync(inFile, wrapper, 'utf-8');
    execFileSync(
      slangcBin,
      [inFile, '-target', 'glsl', '-entry', '__fx_entry', '-stage', 'fragment', '-line-directive-mode', 'none', '-o', glslOut],
      { stdio: 'pipe' },
    );
    execFileSync(
      slangcBin,
      [inFile, '-target', 'wgsl', '-entry', '__fx_entry', '-stage', 'fragment', '-line-directive-mode', 'none', '-o', wgslOut],
      { stdio: 'pipe' },
    );

    const phNames = (spec.placeholders ?? []).map((ph) => ph.name);
    const glsl = extractGlslSnippet(fs.readFileSync(glslOut, 'utf-8'), spec.name, phNames);
    const wgsl = extractWgslSnippet(fs.readFileSync(wgslOut, 'utf-8'), spec.name, phNames);
    for (const ph of phNames) {
      for (const [lang, code] of [['GLSL', glsl], ['WGSL', wgsl]]) {
        if (!code.includes(`${ph}(`) || code.includes(`${ph}_0`)) {
          throw new Error(`[fxlang] ${lang} for "${spec.name}" lost or kept a stub for placeholder ${ph}.`);
        }
      }
    }
    if (!glsl.includes(`fx_prim_${spec.name}(`)) {
      throw new Error(`[fxlang] Extracted GLSL for "${spec.name}" is missing fx_prim_${spec.name}(...).`);
    }
    if (!wgsl.includes(`fx_prim_${spec.name}(`)) {
      throw new Error(`[fxlang] Extracted WGSL for "${spec.name}" is missing fx_prim_${spec.name}(...).`);
    }
    const result = { glsl, wgsl };
    memCache.set(hash, result);
    return result;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Fast-path check: returns `true` when `fallbackFile` exists and its `@slang-source-hash`
 * already matches the current `.slang` sources + manifest (no `slangc` invocation needed).
 */
export function isSlangCacheFresh({ slangDir, manifest, fallbackFile }) {
  if (!fallbackFile || !fs.existsSync(fallbackFile)) return false;
  const hasher = createHash('sha1');
  hasher.update(`extractor:${EXTRACTOR_VERSION}\0`);
  hasher.update(JSON.stringify(manifest));
  for (const spec of manifest) {
    const file = path.join(slangDir, `${spec.name}.slang`);
    if (!fs.existsSync(file)) return true; // no .slang sources -> fallback is authoritative
    hasher.update(`\0${spec.name}\0${fs.readFileSync(file, 'utf-8')}`);
  }
  const prev = fs.readFileSync(fallbackFile, 'utf-8');
  return prev.includes(`// @slang-source-hash: ${hasher.digest('hex')}`);
}

/**
 * Generate the TypeScript module source for all `.slang` primitives in memory (no disk writes).
 * Uses `@slang-source-hash` against `fallbackFile` to skip `slangc` in <2ms when unchanged,
 * and gracefully falls back to `fallbackFile` when `slangc` is not installed.
 */
export function generateSlangShadersModuleCode({ slangDir, manifest, fallbackFile, quiet = false }) {
  const hasher = createHash('sha1');
  hasher.update(`extractor:${EXTRACTOR_VERSION}\0`);
  hasher.update(JSON.stringify(manifest));
  const sources = new Map();
  let allExist = true;
  for (const spec of manifest) {
    const file = path.join(slangDir, `${spec.name}.slang`);
    if (!fs.existsSync(file)) {
      allExist = false;
      break;
    }
    const src = fs.readFileSync(file, 'utf-8');
    sources.set(spec.name, src);
    hasher.update(`\0${spec.name}\0${src}`);
  }

  const prev = fallbackFile && fs.existsSync(fallbackFile) ? fs.readFileSync(fallbackFile, 'utf-8') : null;
  if (!allExist) {
    if (prev) return { code: prev, compiled: 0, skipped: true, cached: true };
    throw new Error('[fxlang] Missing .slang source files and no fallback slangShaders.ts found.');
  }

  const sourceHash = hasher.digest('hex');
  const hashMarker = `// @slang-source-hash: ${sourceHash}`;
  if (prev && prev.includes(hashMarker)) {
    return { code: prev, compiled: 0, skipped: false, cached: true };
  }

  const slangcBin = findSlangc();
  if (!slangcBin) {
    if (prev) {
      if (!quiet) console.warn('[fxlang] slangc not found; using pre-generated dual-backend shaders.');
      return { code: prev, compiled: 0, skipped: true, cached: true };
    }
    throw new Error('[fxlang] slangc not found and no pre-generated slangShaders.ts exists.');
  }

  const entries = {};
  for (const spec of manifest) {
    entries[spec.name] = compileSlangPrimitive(spec, sources.get(spec.name), slangcBin);
  }

  const lines = [
    '/* eslint-disable */',
    '// AUTO-GENERATED from `src/primitives/slang/*.slang` via `slangc` (GLSL ES 3.00 + WGSL).',
    '// Do not edit by hand — edit the `.slang` source and Vite / `pnpm build:slang` will regenerate this file.',
    hashMarker,
    '',
    'export interface CompiledSlangShader {',
    '  readonly glsl: string;',
    '  readonly wgsl: string;',
    '}',
    '',
    'export const SLANG_PRIMITIVE_SHADERS: Record<string, CompiledSlangShader> = {',
  ];

  for (const spec of manifest) {
    const { glsl, wgsl } = entries[spec.name];
    lines.push(`  ${spec.name}: {`);
    lines.push(`    glsl: ${JSON.stringify(glsl)},`);
    lines.push(`    wgsl: ${JSON.stringify(wgsl)},`);
    lines.push('  },');
  }
  lines.push('};');
  lines.push('');

  return { code: lines.join('\n'), compiled: manifest.length, skipped: false, cached: false };
}

/**
 * Compile every primitive in `manifest` from `slangDir/<name>.slang` and write `outFile`
 * only when the generated output changes (used by CLI `pnpm build:slang`).
 */
export function compileAllSlangPrimitives({ slangDir, manifest, outFile, quiet = false }) {
  const prev = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf-8') : null;
  const res = generateSlangShadersModuleCode({ slangDir, manifest, fallbackFile: outFile, quiet });
  if (res.skipped || res.cached) {
    return { compiled: 0, skipped: res.skipped, changed: false, cached: res.cached };
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const changed = prev !== res.code;
  if (changed) {
    fs.writeFileSync(outFile, res.code, 'utf-8');
  }
  return { compiled: res.compiled, skipped: false, changed, cached: false };
}
