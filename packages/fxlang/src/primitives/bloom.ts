import type { FxExpandContext, FxPrimitiveDef, FxSubgraph } from '../types';

function hashSubpassKey(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fx_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Clean-room MIT 3-pass separable bloom (`multipass` tier).
 *
 * Pass 1 (`scale: 0.5`): Soft-knee luma bright extraction + 9-tap horizontal Gaussian blur.
 * Pass 2 (`scale: 0.5`): 9-tap vertical Gaussian blur.
 * Pass 3 (`scale: 1.0`): Additive composite of upstream image + blurred bloom texture (`uTex_bloom`).
 *
 * Premultiplied-alpha safe. Provenance: original.
 */
export const bloomPrimitive: FxPrimitiveDef = {
  name: 'bloom',
  tier: 'multipass',
  category: 'color',
  params: [
    { name: 'threshold', type: 'f32', default: 0.65 },
    { name: 'intensity', type: 'f32', default: 0.75 },
    { name: 'radius', type: 'f32', default: 1.5 },
  ],
  expand(ctx: FxExpandContext): FxSubgraph {
    const threshold = Number(ctx.params.threshold ?? 0.65);
    const intensity = Number(ctx.params.intensity ?? 0.75);
    const radius = Number(ctx.params.radius ?? 1.5);

    const uThreshold = ctx.paramNames?.threshold ?? `p_${ctx.prefix}_threshold`;
    const uIntensity = ctx.paramNames?.intensity ?? `p_${ctx.prefix}_intensity`;
    const uRadius = ctx.paramNames?.radius ?? `p_${ctx.prefix}_radius`;

    const blurH = `${ctx.prefix}_blur_h`;
    const blurV = `${ctx.prefix}_blur_v`;
    const outTarget = `${ctx.prefix}_out`;

    const pass1Glsl = /* glsl */ `
vec4 fx_bloom_bright(vec4 c, float threshold) {
  float a = c.a;
  if (a < 0.0001) return vec4(0.0);
  vec3 rgb = c.rgb / a;
  float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  float knee = smoothstep(threshold * 0.85, threshold + 0.25, luma);
  return vec4(rgb * knee * a, a * knee);
}

vec4 fx_main(vec2 uv) {
  float stepX = ${uRadius} / max(fx_resolution.x, 1.0);
  vec4 acc = fx_bloom_bright(fx_sample_input(uv), ${uThreshold}) * 0.2270270;
  acc += fx_bloom_bright(fx_sample_input(uv + vec2(stepX * 1.0, 0.0)), ${uThreshold}) * 0.1945946;
  acc += fx_bloom_bright(fx_sample_input(uv - vec2(stepX * 1.0, 0.0)), ${uThreshold}) * 0.1945946;
  acc += fx_bloom_bright(fx_sample_input(uv + vec2(stepX * 2.0, 0.0)), ${uThreshold}) * 0.1216216;
  acc += fx_bloom_bright(fx_sample_input(uv - vec2(stepX * 2.0, 0.0)), ${uThreshold}) * 0.1216216;
  acc += fx_bloom_bright(fx_sample_input(uv + vec2(stepX * 3.0, 0.0)), ${uThreshold}) * 0.0540541;
  acc += fx_bloom_bright(fx_sample_input(uv - vec2(stepX * 3.0, 0.0)), ${uThreshold}) * 0.0540541;
  acc += fx_bloom_bright(fx_sample_input(uv + vec2(stepX * 4.0, 0.0)), ${uThreshold}) * 0.0162162;
  acc += fx_bloom_bright(fx_sample_input(uv - vec2(stepX * 4.0, 0.0)), ${uThreshold}) * 0.0162162;
  return acc;
}
`.trim();

    const pass2Glsl = /* glsl */ `
vec4 fx_main(vec2 uv) {
  float stepY = ${uRadius} / max(fx_resolution.y, 1.0);
  vec4 acc = fx_sample_input(uv) * 0.2270270;
  acc += fx_sample_input(uv + vec2(0.0, stepY * 1.0)) * 0.1945946;
  acc += fx_sample_input(uv - vec2(0.0, stepY * 1.0)) * 0.1945946;
  acc += fx_sample_input(uv + vec2(0.0, stepY * 2.0)) * 0.1216216;
  acc += fx_sample_input(uv - vec2(0.0, stepY * 2.0)) * 0.1216216;
  acc += fx_sample_input(uv + vec2(0.0, stepY * 3.0)) * 0.0540541;
  acc += fx_sample_input(uv - vec2(0.0, stepY * 3.0)) * 0.0540541;
  acc += fx_sample_input(uv + vec2(0.0, stepY * 4.0)) * 0.0162162;
  acc += fx_sample_input(uv - vec2(0.0, stepY * 4.0)) * 0.0162162;
  return acc;
}
`.trim();

    const pass3Glsl = /* glsl */ `
vec4 fx_main(vec2 uv) {
  vec4 base = fx_sample(fx_input, uv);
  vec4 glow = fx_sample(bloom, uv);
  vec3 rgb = base.rgb + glow.rgb * ${uIntensity};
  float a = clamp(max(base.a, glow.a * ${uIntensity}), 0.0, 1.0);
  return vec4(rgb, a);
}
`.trim();

    return {
      targets: {
        [blurH]: { format: 'rgba8', scale: 0.5 },
        [blurV]: { format: 'rgba8', scale: 0.5 },
        [outTarget]: { format: 'rgba8', scale: 1 },
      },
      passes: [
        {
          key: `bloom_h_${hashSubpassKey(`${uThreshold}:${uRadius}`)}`,
          glsl: pass1Glsl,
          resources: {
            params: [
              { name: uThreshold, type: 'f32', default: threshold },
              { name: uRadius, type: 'f32', default: radius },
            ],
            textures: [],
          },
          inputs: { fx_input: ctx.inputTarget },
          output: blurH,
        },
        {
          key: `bloom_v_${hashSubpassKey(uRadius)}`,
          glsl: pass2Glsl,
          resources: {
            params: [{ name: uRadius, type: 'f32', default: radius }],
            textures: [],
          },
          inputs: { fx_input: blurH },
          output: blurV,
        },
        {
          key: `bloom_comp_${hashSubpassKey(uIntensity)}`,
          glsl: pass3Glsl,
          resources: {
            params: [{ name: uIntensity, type: 'f32', default: intensity }],
            textures: ['bloom'],
          },
          inputs: {
            fx_input: ctx.inputTarget,
            bloom: blurV,
          },
          output: outTarget,
        },
      ],
      result: outTarget,
    };
  },
  provenance: 'original',
};
