import { describe, expect, it } from 'vitest';
import { compileFxSource } from '../src';

// The renderer bridges are written once in Slang (slang/bridge*.slang) and instantiated per call site.
describe('renderer bridges come from Slang', () => {
  const cases: [string, string, string][] = [
    ['march', 'sphereSdf(1).translate(0, 0, 4).march().out()', 'fx_sdf_map_0('],
    ['heightMarch', 'fbm(5).heightMarch().out()', 'fx_sfield_0('],
    ['volumeMarch', 'vnoise3(3).volumeMarch().out()', 'fx_sfield3_0('],
    ['heightmapNormal', 'fbm(4).heightmapNormal().normalColor().out()', 'fx_sfield_0('],
  ];

  for (const [name, src, upstream] of cases) {
    it(`${name}: no placeholder is left, and the bridge calls the upstream chain in both backends`, () => {
      const { glsl, wgsl } = compileFxSource(src).passList.passes[0];
      for (const code of [glsl, wgsl ?? '']) {
        expect(code).not.toMatch(/\bfx_scene_\w+\(|\bfx_volume_sample\(/);
        expect(code).toContain(upstream);
        expect(code).not.toMatch(/fx_prim_bridge\w+/);
      }
    });
  }

  it('two bridges of the same kind in one script get separate helpers', () => {
    const live = compileFxSource('sphereSdf(1).translate(0, 0, 4).march().add(torusSdf(0.5, 0.1).translate(0, 0, 4).march(), 0.5).out()');
    const glsl = live.passList.passes.map((p) => p.glsl).join('\n');
    expect(glsl).toMatch(/fx_sg_bridgeSphereMarch0_/);
    expect(glsl).toMatch(/fx_sg_bridgeSphereMarch1_/);
  });
});
