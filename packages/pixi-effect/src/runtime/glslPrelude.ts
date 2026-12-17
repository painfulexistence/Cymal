import type { FxPassDesc, FxPassList, FxParamSlot, FxParamType, FxShaderResources } from '@cymal/fxlang/types';

/**
 * Standard Pixi v8 WebGL2 filter vertex shader.
 * Passes `vFxUv = aPosition` directly as normalized [0, 1] coordinates with (0, 0) at top-left.
 */
export const FX_VERTEX_GLSL = /* glsl */ `#version 300 es
precision highp float;

in vec2 aPosition;
out vec2 vFxUv;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

void main() {
  vec2 pos = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  pos.x = pos.x * (2.0 / uOutputTexture.x) - 1.0;
  pos.y = pos.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(pos, 0.0, 1.0);
  vFxUv = aPosition;
}
`;

function glslTypeFor(type: FxParamType): string {
  if (type === 'f32') return 'float';
  if (type === 'vec2') return 'vec2';
  if (type === 'vec4') return 'vec4';
  throw new Error(`Unsupported FxParamType "${String(type)}". Only f32, vec2, vec4 are allowed.`);
}

/**
 * Assemble a complete GLSL ES 3.00 fragment shader from an `FxPassDesc` body.
 *
 * Contract:
 * - User / compiler GLSL writes `vec4 fx_main(vec2 uv)` with NO `#version` or uniform declarations.
 * - `uv` is normalized [0, 1] with (0, 0) at top-left.
 * - `fx_sample_input(uv)` and `fx_sample(fx_input, uv)` map normalized UV to Pixi's active sub-region.
 * - Extra textures get named samplers `uTex_<name>`, `uTexMax_<name>`, `fx_sample_<name>(uv)`, and their size
 *   in pixels as `uTexSize_<name>` (an image's proportions, for `src(s0)`).
 * - Output is premultiplied alpha (matching Pixi v8's filter pipeline).
 */
export function buildGlslFragment(pass: Pick<FxPassDesc, 'glsl' | 'resources'>): string {
  const paramDecls = pass.resources.params
    .map((p) => `uniform ${glslTypeFor(p.type)} ${p.name};`)
    .join('\n');

  const extraTexDecls = pass.resources.textures
    .map((name) => `uniform sampler2D uTex_${name};\nuniform vec2 uTexMax_${name};\nuniform vec2 uTexSize_${name};`)
    .join('\n');

  const extraSamplers = pass.resources.textures
    .map(
      (name) =>
        `vec4 fx_sample_${name}(vec2 uv) {\n  return texture(uTex_${name}, clamp(uv, vec2(0.0), vec2(1.0)) * uTexMax_${name});\n}`,
    )
    .join('\n');

  // GLSL ES 3.00 forbids C preprocessor token-pasting (`##`), so expand `fx_sample(tex, uv)` -> `fx_sample_<tex>(uv)` here
  const expandedBody = pass.glsl.trim().replace(/\bfx_sample\(\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*,\s*/g, 'fx_sample_$1(');

  return [
    '#version 300 es',
    'precision highp float;',
    '',
    'in vec2 vFxUv;',
    'out vec4 finalColor;',
    '',
    'uniform sampler2D uTexture;',
    'uniform vec4 uInputSize;',
    'uniform vec4 uOutputFrame;',
    'uniform float fx_time;',
    'uniform vec2 fx_resolution;',
    paramDecls,
    extraTexDecls,
    '',
    'vec4 fx_sample_fx_input(vec2 uv) {',
    '  vec2 uvMax = uOutputFrame.zw * uInputSize.zw;',
    '  return texture(uTexture, clamp(uv, vec2(0.0), vec2(1.0)) * uvMax);',
    '}',
    'vec4 fx_sample_input(vec2 uv) {',
    '  return fx_sample_fx_input(uv);',
    '}',
    extraSamplers,
    '',
    expandedBody,
    '',
    'void main() {',
    '  finalColor = fx_main(vFxUv);',
    '}',
    '',
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

/** Deterministic FNV-1a 32-bit hex hash for structural PassList keys (zero external deps). */
export function hashStructuralKey(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fx_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export interface FxPassOptions {
  /** GLSL ES 3.00 fragment body implementing `vec4 fx_main(vec2 uv)`. */
  glsl: string;
  /** Optional WGSL fragment body implementing `fn fx_main(uv: vec2f) -> vec4f`. */
  wgsl?: string;
  /** Uniform parameter definitions (defaults are not part of the structural cache key). */
  params?: FxParamSlot[];
  /** Optional extra texture names beyond `fx_input`. */
  textures?: string[];
  /** Optional explicit cache key prefix for debugging. */
  name?: string;
}

/**
 * Convenience builder that wraps a hand-written contract-compliant shader into a JSON-safe
 * single-pass `FxPassList`.
 */
export function fxPass(options: FxPassOptions): FxPassList {
  const params: FxParamSlot[] = (options.params ?? []).map((p) => {
    if (p.type !== 'f32' && p.type !== 'vec2' && p.type !== 'vec4') {
      throw new Error(`Invalid parameter type "${String(p.type)}" for "${p.name}".`);
    }
    return {
      name: p.name,
      type: p.type,
      default: Array.isArray(p.default) ? [...p.default] : p.default,
    };
  });
  const textures = [...(options.textures ?? [])];
  const resources: FxShaderResources = { params, textures };

  // Structural key intentionally omits default values so param tweaks never invalidate shader cache
  const sig = JSON.stringify({
    name: options.name ?? '',
    glsl: options.glsl,
    wgsl: options.wgsl ?? '',
    params: params.map((p) => [p.name, p.type]),
    textures,
  });

  const inputs: Record<string, string> = { fx_input: '$source' };
  for (const t of textures) inputs[t] = t;

  const pass: FxPassDesc = {
    key: options.name ? `${options.name}_${hashStructuralKey(sig)}` : hashStructuralKey(sig),
    glsl: options.glsl,
    ...(options.wgsl ? { wgsl: options.wgsl } : {}),
    resources,
    inputs,
    output: 'screen',
  };

  return {
    version: 1,
    targets: {},
    passes: [pass],
    output: 'screen',
  };
}
