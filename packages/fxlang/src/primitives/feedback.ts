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
 * Clean-room MIT temporal ping-pong feedback trail (`multipass` tier).
 *
 * Maintains a persistent `feedback: true` render target, sampling the previous frame via
 * `$prev:<target>` bound to `uTex_prev` (`fx_sample(prev, prevUv)`) with centered zoom,
 * YIQ hue rotation, and exponential decay, blended with the current upstream image.
 *
 * Premultiplied-alpha safe, dual-backend (GLSL + WGSL from the Slang kernels). Provenance: original.
 */
export const feedbackPrimitive: FxPrimitiveDef = {
  name: 'feedback',
  tier: 'multipass',
  category: 'color',
  params: [
    { name: 'decay', type: 'f32', default: 0.86 },
    { name: 'zoom', type: 'f32', default: 1.012 },
    { name: 'hueShift', type: 'f32', default: 0.02 },
  ],
  expand(ctx: FxExpandContext): FxSubgraph {
    const decay = Number(ctx.params.decay ?? 0.86);
    const zoom = Number(ctx.params.zoom ?? 1.012);
    const hueShift = Number(ctx.params.hueShift ?? 0.02);

    const uDecay = ctx.paramNames?.decay ?? `p_${ctx.prefix}_decay`;
    const uZoom = ctx.paramNames?.zoom ?? `p_${ctx.prefix}_zoom`;
    const uHueShift = ctx.paramNames?.hueShift ?? `p_${ctx.prefix}_hueShift`;

    const fbTarget = `${ctx.prefix}_fb`;

    // Shader logic lives in slang/feedbackUv.slang + feedbackTrail.slang (one source -> GLSL + WGSL).
    const g = (name: string) => `fxUniforms.${name}`;
    const pass = kernelPass(['feedbackUv', 'feedbackTrail'], {
      glsl: [
        'vec4 fx_main(vec2 uv) {',
        `  vec2 prevUv = fx_prim_feedbackUv(uv, ${uZoom});`,
        `  return fx_prim_feedbackTrail(fx_sample(fx_input, uv), fx_sample(prev, prevUv), prevUv, ${uDecay}, ${uHueShift});`,
        '}',
      ].join('\n'),
      wgsl: [
        'fn fx_main(uv: vec2<f32>) -> vec4<f32> {',
        `  let prevUv = fx_prim_feedbackUv(uv, ${g(uZoom)});`,
        `  return fx_prim_feedbackTrail(fx_sample_input(uv), fx_sample_prev(prevUv), prevUv, ${g(uDecay)}, ${g(uHueShift)});`,
        '}',
      ].join('\n'),
    });

    return {
      targets: {
        [fbTarget]: { format: 'rgba8', scale: 1, feedback: true },
      },
      passes: [
        {
          key: `feedback_${hashSubpassKey(`${uDecay}:${uZoom}:${uHueShift}`)}`,
          ...pass,
          resources: {
            params: [
              { name: uDecay, type: 'f32', default: decay },
              { name: uZoom, type: 'f32', default: zoom },
              { name: uHueShift, type: 'f32', default: hueShift },
            ],
            textures: ['prev'],
          },
          inputs: {
            fx_input: ctx.inputTarget,
            prev: `$prev:${fbTarget}`,
          },
          output: fbTarget,
        },
      ],
      result: fbTarget,
    };
  },
  provenance: 'original',
};
