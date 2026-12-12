import { describe, expect, it } from 'vitest';
import { compileFxSource } from '../src';

describe('worley3 (Slang field3 source)', () => {
  it('hoists as a 3D scalar field into .volumeMarch() with GLSL and WGSL from Slang', () => {
    const pass = compileFxSource('worley3(6, 0.3, 0.9).remap(0.0, 0.15).volumeMarch().out()').passList.passes[0];
    expect(pass.glsl).toContain('float fx_prim_worley3(vec3');
    expect(pass.wgsl).toContain('fn fx_prim_worley3(');
    expect(pass.glsl).toMatch(/fx_prim_worley3\(p,/);
  });

  it('is an SField3D: it cannot be drawn without a 3D bridge', () => {
    expect(() => compileFxSource('worley3().out()')).toThrow(/SField3D/);
  });
});

describe('gradientMap (Slang colour primitive)', () => {
  it('fuses into a 2D chain with three vec4 stops', () => {
    const live = compileFxSource('osc().gradientMap([0, 0, 0.1, 1], [0.6, 0.3, 0.2, 1], [1, 0.9, 0.7, 1], () => level).out()', { globals: ['level'] });
    const pass = live.passList.passes[0];
    expect(pass.glsl).toContain('vec4 fx_prim_gradientMap(');
    expect(pass.wgsl).toContain('fn fx_prim_gradientMap(');
    const set: Record<string, unknown> = {};
    live.apply({ set: (k, v) => (set[k] = v) }, { level: 0.25 } as never);
    expect(Object.values(set)).toContain(0.25);
  });
});
