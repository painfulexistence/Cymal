import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx, type FxParamValue } from '../src';

describe('fxlang Phase 2 — Sdf3D, .sphereMarch()/.march(), & .heightMarch()', () => {
  describe('decomposed Cymal 3D & terrain presets', () => {
    it('compiles decomposed Time Travel to 1 fused pass (GLSL + WGSL) with hoisted Sdf3D map & normal', () => {
      const live = compileFxSource(`
        boxFrameSdf(0.1, 0.025)
          .repeat()
          .scrollZ(() => 0.5 * (m.bpm / 120))
          .union(octahedronSdf(4.0).translate(0, 0, 20))
          .union(planeSdf(-5.0))
          .waveY(2.2, () => 0.015 + m.kick * 0.05)
          .swirl(() => 0.22 + m.bass * 0.1)
          .march({
            fog: 0.0001,
            acidFreq: () => 100 + m.snare * 0.2,
            paletteGain: 0.5,
            paletteA: [0.288, 0.303, 0.466, 1], paletteB: [0.806, 0.664, 0.998, 1], paletteC: [1.253, 0.992, 1.569, 1], paletteD: [3.379, 3.574, 3.026, 1],
            depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1],
            skyColor: [0.835, 1, 1, 1],
          })
          .scale(() => 1.0 + m.kick * 0.1 + m.bass * 0.03)
          .hue(() => m.melody)
          .filmGrain(0.03, 24.0)
          .out()
      `);

      expect(live.passList.passes).toHaveLength(1);
      const pass = live.passList.passes[0];
      expect(pass.glsl).toContain('vec2 fx_sdf_map_0(vec3 p)');
      expect(pass.glsl).toMatch(/vec3 fx_sg_bridgeSphereMarch0_fx_bridge_sdf_normal_0\(vec3 \w+\)/);
      expect(pass.glsl).toContain('vec4 fx_sphere_march_0(');
      expect(pass.glsl).toContain('fx_prim_boxFrameSdf');
      expect(pass.glsl).toContain('fx_prim_octahedronSdf');
      expect(pass.glsl).toContain('fx_prim_planeSdf');
      expect(pass.glsl).toContain('fx_prim_sdf3_union');
      expect(pass.glsl).toContain('fx_prim_swirl');
      expect(pass.glsl).toContain('fx_prim_waveY');
      // Verify exact outside-in coord composition order: twist -> waveY -> scrollZ -> repeat -> boxFrameSdf
      expect(pass.glsl).toContain('fx_prim_boxFrameSdf(fx_prim_repeat(fx_prim_scrollZ(fx_prim_waveY(fx_prim_swirl(p,');

      expect(pass.wgsl).toBeDefined();
      expect(pass.wgsl).toContain('fn fx_sdf_map_0(p: vec3<f32>) -> vec2<f32>');
      expect(pass.wgsl).toMatch(/fn fx_sw_bridgeSphereMarch0_fx_bridge_sdf_normal_0\(\s*\w+ : vec3<f32>\) -> vec3<f32>/);
      expect(pass.wgsl).toContain('fn fx_sphere_march_0(');
      expect(pass.wgsl).toContain('fx_prim_sdf3_union');

      expect(live.bindings).toHaveLength(6);
      const applied: Record<string, FxParamValue> = {};
      live.apply(
        {
          set(name, value) {
            applied[name] = value;
          },
        },
        { time: 1.0, bpm: 120, bass: 0.5, kick: 0.4, snare: 0.5, melody: 0.3 },
      );
      const vals = Object.values(applied) as number[];
      expect(vals.some((v) => Math.abs(v - 0.5) < 1e-4)).toBe(true); // scrollZ
      expect(vals.some((v) => Math.abs(v - 0.27) < 1e-4)).toBe(true); // twist
      expect(vals.some((v) => Math.abs(v - 0.035) < 1e-4)).toBe(true); // waveY amp
      expect(vals.some((v) => Math.abs(v - 100.1) < 1e-4)).toBe(true); // acidFreq
    });

    it('compiles decomposed Donut with .sphereMarch() and matches .march() alias', () => {
      const a = compileFxSource(`
        torusSdf(0.1, 0.075)
          .repeat()
          .scrollZ(0.5)
          .union(sphereSdf(4.0).translate(0, 0, 20))
          .union(planeSdf(-5.0))
          .waveY(5.2, 0.015, 1.5707963)
          .twist(0.22)
          .sphereMarch({ fog: 0.0002, skyColor: [0.835, 1, 1, 1], paletteGain: 0.75, paletteA: [0.746, 0.815, 0.846, 1], paletteB: [0.195, 0.283, 0.187, 1], paletteC: [1.093, 1.417, 1.405, 1], paletteD: [5.435, 2.400, 5.741, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] })
          .out()
      `);
      const b = compileFxSource(`
        torusSdf(0.1, 0.075)
          .repeat()
          .scrollZ(0.5)
          .union(sphereSdf(4.0).translate(0, 0, 20))
          .union(planeSdf(-5.0))
          .waveY(5.2, 0.015, 1.5707963)
          .twist(0.22)
          .march({ fog: 0.0002, skyColor: [0.835, 1, 1, 1], paletteGain: 0.75, paletteA: [0.746, 0.815, 0.846, 1], paletteB: [0.195, 0.283, 0.187, 1], paletteC: [1.093, 1.417, 1.405, 1], paletteD: [5.435, 2.400, 5.741, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] })
          .out()
      `);

      expect(a.passList.passes).toHaveLength(1);
      expect(a.passList.passes[0].glsl).toContain('fx_prim_torusSdf');
      expect(a.passList.passes[0].glsl).toContain('fx_prim_sphereSdf');
      expect(a.passList.passes[0].wgsl).toContain('fx_sphere_march_0');
      expect(a.passList.passes[0].glsl).toBe(b.passList.passes[0].glsl);
      expect(a.passList.passes[0].wgsl).toBe(b.passList.passes[0].wgsl);
    });

    it('compiles decomposed Summertime using fbm().heightMarch({ ... }) in 1 fused pass', () => {
      const live = compileFxSource(`
        fbm(5, 0.5, 2.0)
          .heightMarch({
            maxSteps: 72,
            maxDist: 75.0,
            speed: () => 5.0 * (m.bpm / 120),
            altitude: () => 5.6 - m.bass * 0.9 + m.kick * 0.55,
            fog: 0.00022,
          })
          .scale(() => 1.0 + m.kick * 0.075 + m.bass * 0.025)
          .hue(() => m.melody)
          .filmGrain(0.08, 24.0)
          .out()
      `);

      expect(live.passList.passes).toHaveLength(1);
      const pass = live.passList.passes[0];
      expect(pass.glsl).toContain('float fx_sfield_0(vec2 uv)');
      expect(pass.glsl).toMatch(/vec3 fx_sg_bridgeHeightMarch0_fx_bridge_height_normal_0\(vec3 \w+, float \w+, float \w+, float \w+, float \w+, float \w+\)/);
      expect(pass.glsl).toContain('vec4 fx_height_march_0(');
      expect(pass.wgsl).toContain('fn fx_sfield_0(uv: vec2<f32>) -> f32');
      expect(pass.wgsl).toMatch(/fn fx_sw_bridgeHeightMarch0_fx_bridge_height_normal_0\(\s*\w+ : vec3<f32>,\s*\w+ : f32,\s*\w+ : f32,\s*\w+ : f32,\s*\w+ : f32,\s*\w+ : f32\) -> vec3<f32>/);
      expect(pass.wgsl).toContain('fn fx_height_march_0(');
      expect(live.bindings).toHaveLength(4);
    });
  });

  describe('3D CSG, domain ops, & collision-free 2D+3D mixing', () => {
    it('supports smoothUnion, subtract, intersect, rotate on Sdf3D and mixes with 2D rotate/union without WGSL collisions', () => {
      const chain = fx
        .torusSdf(0.4, 0.12)
        .rotate(0.2, 0.5, 0.1)
        .smoothUnion(fx.sphereSdf(0.35), 0.15)
        .subtract(fx.octahedronSdf(0.25))
        .intersect(fx.sphereSdf(1.2))
        .march({ maxSteps: 64, skyColor: [0.835, 1, 1, 1], paletteGain: 0.6, paletteA: [0.420, 0.696, 0.625, 1], paletteB: [0.791, 0.182, 0.271, 1], paletteC: [0.368, 0.650, 0.103, 1], paletteD: [0.913, 3.624, 0.320, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] })
        .rotate(0.5)
        .blend(
          fx.circleSdf(0.35).union(fx.starSdf(5, 0.25, 0.1)).shade({ strokeWidth: 0.015 }),
          0.3,
        )
        .out();

      const passList = compileFx(chain);
      expect(passList.passes).toHaveLength(1);
      const wgsl = passList.passes[0].wgsl!;
      // Both 2D and 3D variants coexist with distinct WGSL function names
      expect(wgsl).toContain('fn fx_prim_sdf3_rotate(');
      expect(wgsl).toContain('fn fx_prim_rotate(');
      expect(wgsl).toContain('fn fx_prim_sdf3_smoothUnion(');
      expect(wgsl).toContain('fn fx_prim_sdf3_subtract(');
      expect(wgsl).toContain('fn fx_prim_sdf3_intersect(');
      expect(wgsl).toContain('fn fx_prim_union(');
    });

    it('compiles SField2D .palette() cleanly', () => {
      const live = compileFxSource("vnoise(3.0, 0.05).palette([0.420, 0.696, 0.625, 1], [0.791, 0.182, 0.271, 1], [0.368, 0.650, 0.103, 1], [0.913, 3.624, 0.320, 1]).out()");
      expect(live.passList.passes).toHaveLength(1);
      expect(live.passList.passes[0].glsl).toContain('fx_prim_paletteScalar(fx_prim_vnoise(');
      expect(live.passList.passes[0].wgsl).toContain('fx_prim_paletteScalar(fx_prim_vnoise(');
    });

    it('tracks structural maxSteps in key hash for .march() and .heightMarch()', () => {
      const m64 = compileFxSource('torusSdf().march({ maxSteps: 64 }).out()');
      const m96 = compileFxSource('torusSdf().march({ maxSteps: 96 }).out()');
      const m64b = compileFxSource('torusSdf().march({ maxSteps: 64, fog: 0.002 }).out()');
      expect(m64.passList.passes[0].key).not.toBe(m96.passList.passes[0].key);
      expect(m64.passList.passes[0].key).toBe(m64b.passList.passes[0].key);

      const h48 = compileFxSource('fbm().heightMarch({ maxSteps: 48 }).out()');
      const h72 = compileFxSource('fbm().heightMarch({ maxSteps: 72 }).out()');
      expect(h48.passList.passes[0].key).not.toBe(h72.passList.passes[0].key);
    });
  });

  describe('Sdf3D domain validation', () => {
    it('rejects Color2D post-FX directly on Sdf3D with a helpful .sphereMarch()/.march() hint', () => {
      expect(() => compileFxSource('torusSdf(0.1, 0.075).hue(0.2).out()')).toThrow(
        /Domain mismatch at "hue".*received Sdf3D.*expected V4Field2D.*\.sphereMarch\(\)/,
      );
    });

    it('rejects .march() on Sdf2D', () => {
      expect(() => compileFxSource('circleSdf(0.35).march().out()')).toThrow(
        /Domain mismatch at "march".*received Sdf2D, expected Sdf3D/,
      );
    });

    it('rejects mixing Sdf2D into Sdf3D CSG', () => {
      expect(() => compileFxSource('torusSdf(0.1, 0.075).union(circleSdf(0.35)).march().out()')).toThrow(
        /Domain mismatch for argument "other" of "union".*received Sdf2D, expected Sdf3D/,
      );
    });

    it('rejects un-marched Sdf3D chain output', () => {
      expect(() => compileFxSource('torusSdf(0.1, 0.075).out()')).toThrow(
        /Chain output domain must be V4Field2D \(Color2D\), got Sdf3D/,
      );
    });
  });
});
