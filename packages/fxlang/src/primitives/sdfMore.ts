import type { FxPrimitiveDef, FxPrimitiveParamDef } from '../types';

/**
 * More 2D and 3D SDF shapes and ops, and terrain noise. All logic is Slang (`slang/<slangName>.slang`).
 * 2D shapes use SDF units: the frame is 2 tall, the centre is (0, 0), +y is up; move them with
 * `.translate()`, `.rotate()`, `.scale()`, `.tile()` before `.shade()`. 3D shapes return (distance, matId)
 * and take a `matId` last, like `sphereSdf`.
 * Provenance: original (shape distance formulas after the standard closed forms).
 */

const f = (name: string, def: number): FxPrimitiveParamDef => ({ name, type: 'f32', default: def });

const sdf2Shape = (name: string, params: FxPrimitiveParamDef[]): FxPrimitiveDef => ({
  name,
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf2D',
  params,
  glsl: '',
  provenance: 'original',
});

const sdf3Shape = (name: string, params: FxPrimitiveParamDef[]): FxPrimitiveDef => ({
  name,
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'Sdf3D',
  params: [...params, f('matId', 0.5)],
  glsl: '',
  provenance: 'original',
});

/** A float -> float op on one domain (`.onion()`, `.round()`, `.terrace()`). */
const op = (
  name: string,
  slangName: string,
  domain: 'Sdf2D' | 'SField2D' | 'Sdf3D',
  params: FxPrimitiveParamDef[],
): FxPrimitiveDef => ({
  name,
  slangName,
  tier: 'pixel',
  category: 'color',
  inputDomain: domain,
  outputDomain: domain,
  params,
  glsl: '',
  provenance: 'original',
});

const combine = (
  name: string,
  slangName: string,
  domain: 'Sdf2D' | 'Sdf3D',
  params: FxPrimitiveParamDef[],
): FxPrimitiveDef => ({
  name,
  slangName,
  tier: 'pixel',
  category: 'combine',
  inputDomain: domain,
  outputDomain: domain,
  chainArgs: ['other'],
  chainArgDomains: [domain],
  params,
  glsl: '',
  provenance: 'original',
});

const coord3 = (name: string, params: FxPrimitiveParamDef[]): FxPrimitiveDef => ({
  name,
  tier: 'pixel',
  category: 'coord',
  inputDomain: 'Sdf3D',
  outputDomain: 'Sdf3D',
  params,
  glsl: '',
  provenance: 'original',
});

const noise2 = (name: string): FxPrimitiveDef => ({
  name,
  tier: 'pixel',
  category: 'source',
  inputDomain: null,
  outputDomain: 'SField2D',
  params: [
    { name: 'octaves', type: 'f32', default: 5.0, structural: true },
    f('gain', 0.5),
    f('lacunarity', 2.0),
    f('scale', 4.0),
    f('speed', 0.0),
    f('seed', 0.0),
  ],
  glsl: '',
  provenance: 'original',
});

export const SDF_MORE_PRIMITIVES: readonly FxPrimitiveDef[] = [
  // 2D shapes
  sdf2Shape('segmentSdf', [f('x1', -0.5), f('y1', 0.0), f('x2', 0.5), f('y2', 0.0), f('width', 0.02)]),
  sdf2Shape('arcSdf', [f('radius', 0.5), f('sweep', 0.5), f('width', 0.02), f('angle', 0.0)]),
  sdf2Shape('triangleSdf', [f('size', 0.5)]),
  sdf2Shape('ellipseSdf', [f('w', 0.6), f('h', 0.35)]),
  sdf2Shape('heartSdf', [f('size', 0.6)]),
  // 2D ops
  op('onion', 'onion2', 'Sdf2D', [f('thickness', 0.02)]),
  op('round', 'round2', 'Sdf2D', [f('radius', 0.05)]),
  combine('intersect', 'intersect2', 'Sdf2D', []),
  combine('smoothSubtract', 'smoothSubtract2', 'Sdf2D', [f('k', 0.1)]),
  // terrain noise
  noise2('ridgedFbm'),
  noise2('billowFbm'),
  noise2('erodedFbm'),
  op('terrace', 'terrace', 'SField2D', [f('steps', 6.0), f('smoothness', 0.3)]),
  // 3D shapes
  sdf3Shape('capsuleSdf', [f('halfHeight', 0.5), f('radius', 0.25)]),
  sdf3Shape('coneSdf', [f('halfHeight', 0.5), f('radius', 0.5), f('topRadius', 0.0)]),
  sdf3Shape('ellipsoidSdf', [f('rx', 0.6), f('ry', 0.4), f('rz', 0.4)]),
  sdf3Shape('linkSdf', [f('halfLength', 0.3), f('radius', 0.3), f('thickness', 0.08)]),
  sdf3Shape('hexPrismSdf', [f('radius', 0.4), f('halfHeight', 0.5)]),
  // 3D ops
  op('round', 'round3', 'Sdf3D', [f('radius', 0.05)]),
  op('onion', 'onion3', 'Sdf3D', [f('thickness', 0.03)]),
  combine('smoothSubtract', 'smoothSubtract3', 'Sdf3D', [f('k', 0.1)]),
  combine('smoothIntersect', 'smoothIntersect3', 'Sdf3D', [f('k', 0.1)]),
  coord3('bend', [f('amount', 0.5)]),
  coord3('polarRepeat', [f('count', 6.0)]),
  coord3('mirrorY', []),
  coord3('mirrorZ', []),
];
