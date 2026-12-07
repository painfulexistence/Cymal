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
 * Clean-room MIT temporal ping-pong feedback trail (`multipass` tier).
 *
 * Maintains a persistent `feedback: true` render target, sampling the previous frame via
 * `$prev:<target>` bound to `uTex_prev` (`fx_sample(prev, prevUv)`) with centered zoom,
 * YIQ hue rotation, and exponential decay, blended with the current upstream image.
 *
 * Premultiplied-alpha safe. Provenance: original.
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

    const glsl = /* glsl */ `
vec4 fx_fb_rotateHue(vec4 col, float turns) {
  float a = col.a;
  if (a < 0.0001 || abs(turns) < 1e-6) return col;
  vec3 rgb = col.rgb / a;
  float rad = turns * 6.28318530718;
  float c = cos(rad);
  float s = sin(rad);
  mat3 m = mat3(
    0.299 + 0.701 * c + 0.168 * s, 0.587 - 0.587 * c + 0.330 * s, 0.114 - 0.114 * c - 0.497 * s,
    0.299 - 0.299 * c - 0.328 * s, 0.587 + 0.413 * c + 0.035 * s, 0.114 - 0.114 * c + 0.292 * s,
    0.299 - 0.300 * c + 1.250 * s, 0.587 - 0.588 * c - 1.050 * s, 0.114 + 0.886 * c - 0.203 * s
  );
  vec3 rotated = clamp(rgb * m, 0.0, 1.0);
  return vec4(rotated * a, a);
}

vec4 fx_main(vec2 uv) {
  vec4 cur = fx_sample(fx_input, uv);
  vec2 prevUv = (uv - vec2(0.5)) / max(${uZoom}, 0.001) + vec2(0.5);
  float inBounds = step(0.0, prevUv.x) * step(prevUv.x, 1.0) * step(0.0, prevUv.y) * step(prevUv.y, 1.0);
  vec4 prevCol = fx_sample(prev, clamp(prevUv, vec2(0.0), vec2(1.0))) * inBounds;
  prevCol = fx_fb_rotateHue(prevCol, ${uHueShift});
  vec4 trail = prevCol * clamp(${uDecay}, 0.0, 0.995);
  return vec4(max(cur.rgb, trail.rgb), max(cur.a, trail.a));
}
`.trim();

    return {
      targets: {
        [fbTarget]: { format: 'rgba8', scale: 1, feedback: true },
      },
      passes: [
        {
          key: `feedback_${hashSubpassKey(`${uDecay}:${uZoom}:${uHueShift}`)}`,
          glsl,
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
