import { describe, expect, it } from 'vitest';
import { compileFxSource } from '../src';

describe('cylinderSdf', () => {
  it('compiles as an Sdf3D source with radius, halfHeight and matId', () => {
    const live = compileFxSource('cylinderSdf(0.4, 0.9, 0.5).translate(0, 0, 6).union(sphereSdf(0.3)).march().out()');
    const pass = live.passList.passes[0];
    expect(pass.glsl).toContain('fx_prim_cylinderSdf(');
    expect(pass.wgsl).toContain('fn fx_prim_cylinderSdf(');
  });
});

describe('.march({ sky })', () => {
  // The call site (`fx_sphere_march_0(uv, …)`), not the definition (`… fx_sphere_march_0(vec2 uv_0, …`).
  const marchCall = (code: string) => code.match(/fx_sphere_march_0\((uv[^;]*)/)?.[1] ?? '';

  it('falls back to the flat skyColor when no sky chain is given', () => {
    const pass = compileFxSource('sphereSdf(1).translate(0, 0, 5).march().out()').passList.passes[0];
    expect(marchCall(pass.glsl)).toMatch(/^uv, 96\.0(, p_0_\d+){18}\)/);
    expect(pass.glsl).not.toContain('fx_prim_osc(');
  });

  it('evaluates the sky chain at the pixel and passes it in skyColor\'s place', () => {
    const live = compileFxSource('sphereSdf(1).translate(0, 0, 5).march({ sky: osc(4).hue(0.2) }).out()');
    for (const code of [live.passList.passes[0].glsl, live.passList.passes[0].wgsl ?? '']) {
      const call = marchCall(code);
      expect(call).toContain('fx_prim_osc(');
    }
  });

  it('rejects a sky that is not a colour chain', () => {
    expect(() => compileFxSource('sphereSdf(1).march({ sky: fbm(3) }).out()')).toThrow(/option "sky".*SField2D/);
  });

  it('works on .sphereMarch() too, with skyColor still settable', () => {
    const live = compileFxSource(
      'sphereSdf(1).translate(0, 0, 5).sphereMarch({ skyColor: [0.1, 0.2, 0.3, 1], sky: solid(0, 0, 1) }).out()',
    );
    expect(live.passList.passes[0].glsl).toContain('fx_sphere_march_0(');
  });
});

describe('celShade', () => {
  it('compiles as a neighborhood post-process on both backends', () => {
    const live = compileFxSource('osc(10).celShade(3, 1, 1.5, [0, 0, 0, 1]).out()');
    const all = live.passList.passes.map((p) => `${p.glsl}\n${p.wgsl}`).join('\n');
    expect(all).toContain('fx_prim_celShade(');
    expect(all).toContain('fn fx_prim_celShade(');
  });
});
