import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Resolve the `slangc` executable path (respects `SLANGC_PATH` env var, then `PATH`).
 * Returns `null` if `slangc` is unavailable on the current machine.
 */
export function findSlangc() {
  const candidates = [
    process.env.SLANGC_PATH,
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
function extractGlslSnippet(rawGlsl, primName) {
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

  // Prefix any remaining helper functions emitted by Slang so fused passes never collide
  const helperNames = [];
  const fnRe = /^(?:float|int|bool|vec[234]|mat[234]|void)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/gm;
  let m;
  while ((m = fnRe.exec(body)) !== null) {
    const fn = m[1];
    if (fn !== `fx_prim_${primName}` && fn !== 'fx_sample_input') {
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
function extractWgslSnippet(rawWgsl, primName) {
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

  // Prefix any remaining helper functions emitted by Slang (e.g. `lerp_0`, `fx_dn_map_0`) to prevent collisions
  const helperNames = [];
  const fnRe = /^fn\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/gm;
  let m;
  while ((m = fnRe.exec(body)) !== null) {
    const fn = m[1];
    if (fn !== `fx_prim_${primName}` && fn !== 'fx_sample_input') {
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

    const glsl = extractGlslSnippet(fs.readFileSync(glslOut, 'utf-8'), spec.name);
    const wgsl = extractWgslSnippet(fs.readFileSync(wgslOut, 'utf-8'), spec.name);
    if (!glsl.includes(`fx_prim_${spec.name}(`)) {
      throw new Error(`[effect-slang] Extracted GLSL for "${spec.name}" is missing fx_prim_${spec.name}(...).`);
    }
    if (!wgsl.includes(`fx_prim_${spec.name}(`)) {
      throw new Error(`[effect-slang] Extracted WGSL for "${spec.name}" is missing fx_prim_${spec.name}(...).`);
    }
    const result = { glsl, wgsl };
    memCache.set(hash, result);
    return result;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Generate the TypeScript module source for all `.slang` primitives in memory (no disk writes).
 * Uses `@slang-source-hash` against `fallbackFile` to skip `slangc` in <2ms when unchanged,
 * and gracefully falls back to `fallbackFile` when `slangc` is not installed.
 */
export function generateSlangShadersModuleCode({ slangDir, manifest, fallbackFile, quiet = false }) {
  const hasher = createHash('sha1');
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
    throw new Error('[effect-slang] Missing .slang source files and no fallback slangShaders.ts found.');
  }

  const sourceHash = hasher.digest('hex');
  const hashMarker = `// @slang-source-hash: ${sourceHash}`;
  if (prev && prev.includes(hashMarker)) {
    return { code: prev, compiled: 0, skipped: false, cached: true };
  }

  const slangcBin = findSlangc();
  if (!slangcBin) {
    if (prev) {
      if (!quiet) console.warn('[effect-slang] slangc not found; using pre-generated dual-backend shaders.');
      return { code: prev, compiled: 0, skipped: true, cached: true };
    }
    throw new Error('[effect-slang] slangc not found and no pre-generated slangShaders.ts exists.');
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
