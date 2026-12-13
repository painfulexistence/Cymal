import { describe, expect, it } from 'vitest';
import { compileFxSource } from '../src';

const emitted = (src: string) => {
  const { glsl, wgsl } = compileFxSource(src).passList.passes[0];
  return `${glsl}\n${wgsl}`;
};

describe('2D translate', () => {
  it('moves a shaded 2D SDF; emitted for both backends', () => {
    const out = emitted('circleSdf(0.1).shade().translate(0.5, -0.25).out()');
    expect(out).toMatch(/vec2 fx_prim_translate2\(/);
    expect(out).toMatch(/fn fx_prim_translate2\(/);
  });
  it('shares the name with the 3D versions; the domain picks one', () => {
    expect(emitted('sphereSdf(1).translate(0, 0, 5).sphereMarch().out()')).not.toMatch(/fx_prim_translate2/);
    expect(emitted('sphereSdf(1).translate(0, 0, 5).sphereMarch().translate(0.1, 0).out()')).toMatch(/fx_prim_translate2/);
  });
  it('takes live expressions', () => {
    expect(() => compileFxSource('src().translate(() => sin(time), v.progress).out()')).not.toThrow();
  });
  it('moves a raw 2D SDF and a scalar field too, sharing one shader function', () => {
    const { glsl } = compileFxSource(
      'circleSdf(0.1).translate(0.5, 0).shade().add(osc().translate(0, 0.2)).add(fbm().translate(0.1, 0).palette()).out()',
    ).passList.passes[0];
    expect(glsl.match(/float2 fx_prim_translate2|vec2 fx_prim_translate2\(/g)).toHaveLength(1);
  });
});
