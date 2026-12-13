import type { FxPrimitiveDef } from '../types';

/**
 * Drifting particles in three depth layers: snow, rain, sparks, dust (shader: `slang/particles.slang`).
 * `density` is particles per screen height in the near layer; `size` their radius in screen heights;
 * `speedX` / `speedY` how far the field moves per second (y up, so negative `speedY` falls);
 * `streak` stretches each one along its motion (rain is ~10); `twinkle` flickers them (0 = steady);
 * `seed` picks another field. Grey on black: tint with `.color()` or `.gradientMap()`, and lay it
 * over a scene with `.add()`.
 */
export const particlesPrimitive: FxPrimitiveDef = {
  name: 'particles',
  tier: 'pixel',
  category: 'source',
  params: [
    { name: 'density', type: 'f32', default: 12.0 },
    { name: 'size', type: 'f32', default: 0.004 },
    { name: 'speedX', type: 'f32', default: 0.0 },
    { name: 'speedY', type: 'f32', default: -0.1 },
    { name: 'streak', type: 'f32', default: 0.0 },
    { name: 'twinkle', type: 'f32', default: 0.0 },
    { name: 'seed', type: 'f32', default: 0.0 },
  ],
  provenance: 'original',
};
