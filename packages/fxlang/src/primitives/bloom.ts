import type { FxExpandContext, FxPrimitiveDef, FxSubgraph } from '../types';
import { kernelPass } from './kernels';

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
 * Premultiplied-alpha safe, dual-backend (GLSL + WGSL from the Slang kernels). Provenance: original.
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

    // Shader logic lives in slang/bloomBlurH|bloomBlurV|bloomComposite.slang (one source -> GLSL + WGSL);
    // each pass here only adds the fx_main that feeds it this instance's uniforms.
    const g = (name: string) => `fxUniforms.${name}`;
    const pass1 = kernelPass('bloomBlurH', {
      glsl: `vec4 fx_main(vec2 uv) {\n  return fx_prim_bloomBlurH(uv, ${uThreshold}, ${uRadius});\n}`,
      wgsl: `fn fx_main(uv: vec2<f32>) -> vec4<f32> {\n  return fx_prim_bloomBlurH(uv, ${g(uThreshold)}, ${g(uRadius)});\n}`,
    });
    const pass2 = kernelPass('bloomBlurV', {
      glsl: `vec4 fx_main(vec2 uv) {\n  return fx_prim_bloomBlurV(uv, ${uRadius});\n}`,
      wgsl: `fn fx_main(uv: vec2<f32>) -> vec4<f32> {\n  return fx_prim_bloomBlurV(uv, ${g(uRadius)});\n}`,
    });
    const pass3 = kernelPass('bloomComposite', {
      glsl: `vec4 fx_main(vec2 uv) {\n  return fx_prim_bloomComposite(fx_sample(fx_input, uv), fx_sample(bloom, uv), ${uIntensity});\n}`,
      wgsl: `fn fx_main(uv: vec2<f32>) -> vec4<f32> {\n  return fx_prim_bloomComposite(fx_sample_input(uv), fx_sample_bloom(uv), ${g(uIntensity)});\n}`,
    });

    return {
      targets: {
        [blurH]: { format: 'rgba8', scale: 0.5 },
        [blurV]: { format: 'rgba8', scale: 0.5 },
        [outTarget]: { format: 'rgba8', scale: 1 },
      },
      passes: [
        {
          key: `bloom_h_${hashSubpassKey(`${uThreshold}:${uRadius}`)}`,
          ...pass1,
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
          ...pass2,
          resources: {
            params: [{ name: uRadius, type: 'f32', default: radius }],
            textures: [],
          },
          inputs: { fx_input: blurH },
          output: blurV,
        },
        {
          key: `bloom_comp_${hashSubpassKey(uIntensity)}`,
          ...pass3,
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
