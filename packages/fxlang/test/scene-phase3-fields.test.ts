import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx, FxRegistry } from '../src';

/**
 * Phase 3 (#114): SField3D / V4Field3D / V2Field2D / V3Field3D and `.volumeMarch()`.
 * These check the generated structure; `packages/pixi-effect/gpu-test` compiles and renders
 * the same chains on real WebGL2 + WebGPU to catch what string checks cannot.
 */
describe('fxlang Phase 3 — 3D fields, flow fields & .volumeMarch()', () => {
  describe('.volumeMarch() over SField3D', () => {
    const src = `
      fbm3(5, 0.5, 2.0, 1.6, 0.1)
        .warp(curl3(1.2, 0.2), 0.35)
        .remap(0.35, 0.75)
        .mask(sphereSdf(1.0), 0.3)
        .volumeMarch({ steps: 48, lightSteps: 4, density: () => 4 + m.bass * 4 })
        .hue(() => m.melody)
        .out()
    `;

    it('fuses the field, the bridge and 2D post-FX into one pass with a hoisted fx_sfield3 helper', () => {
      const live = compileFxSource(src);
      expect(live.passList.passes).toHaveLength(1);
      const { glsl, wgsl } = live.passList.passes[0];

      expect(glsl).toContain('float fx_sfield3_0(vec3 p)');
      expect(glsl).toMatch(/vec4 fx_volume_sample_0\(vec3 \w+\)/);
      expect(glsl).toMatch(/return vec4\(1\.0, 1\.0, 1\.0, fx_sfield3_0\(\w+\)\);/);
      expect(glsl).toMatch(/vec4 fx_volume_march_0\(vec2 \w+,/);
      // structural step counts are baked in as literals
      expect(glsl).toMatch(/fx_volume_march_0\(uv, 48\.0, 4\.0, /);
      // mask(fbm3 warped by curl3, sphereSdf): the warp feeds the field's coordinate, the SDF sees raw p
      expect(glsl).toContain('fx_prim_sf3_mask(fx_prim_sf3_remap(fx_prim_fbm3(fx_prim_sf3_warp(p, fx_prim_curl3(p,');
      expect(glsl).toContain('fx_prim_sphereSdf(p,');
      expect(glsl).toContain('fx_prim_hue(fx_volume_march_0(uv,');

      expect(wgsl).toBeDefined();
      expect(wgsl).toContain('fn fx_sfield3_0(p: vec3<f32>) -> f32');
      expect(wgsl).toMatch(/fn fx_volume_march_0\(\s*\w+ : vec2<f32>,/);
      expect(wgsl).toContain('fx_prim_sf3_warp(p, fx_prim_curl3(p,');
    });

    it('keeps the bound density dynamic and the step counts structural', () => {
      const live = compileFxSource(src);
      expect(live.bindings.map((b) => b.type)).toEqual(['f32', 'f32']);
      const applied: Record<string, unknown> = {};
      live.apply({ set: (k, v) => (applied[k] = v) }, { time: 0, bass: 0.5, melody: 0.25 });
      expect(Object.values(applied)).toContain(6);

      const steps32 = compileFxSource('vnoise3().volumeMarch({ steps: 32 }).out()').passList.passes[0].key;
      const steps64 = compileFxSource('vnoise3().volumeMarch({ steps: 64 }).out()').passList.passes[0].key;
      const steps64b = compileFxSource('vnoise3().volumeMarch({ steps: 64, density: 9 }).out()').passList.passes[0].key;
      expect(steps32).not.toBe(steps64);
      expect(steps64).toBe(steps64b);
    });

    it('rejects a dynamic value for a structural step count', () => {
      expect(() => compileFxSource('vnoise3().volumeMarch({ steps: () => 32 }).out()')).toThrow(/Structural parameter "steps"/);
    });
  });

  describe('V4Field3D (Color3D)', () => {
    it('colorize() turns a density into a colour field that volumeMarch samples as rgba', () => {
      const pass = compileFxSource(
        'vnoise3(3).colorize([0.9, 0.3, 0.2, 1], [1, 0.9, 0.5, 1]).volumeMarch().out()',
      ).passList.passes[0];
      expect(pass.glsl).toContain('vec4 fx_v4field3_0(vec3 p)');
      expect(pass.glsl).toMatch(/return fx_v4field3_0\(\w+\);/);
      expect(pass.glsl).toContain('fx_prim_sf3_colorize(fx_prim_vnoise3(p,');
      expect(pass.wgsl).toContain('fn fx_v4field3_0(p: vec3<f32>) -> vec4<f32>');
    });

    it('resolves volumeMarch per input domain', () => {
      const scalar = FxRegistry.get('volumeMarch', 'SField3D');
      const color = FxRegistry.get('volumeMarch', 'V4Field3D');
      expect(scalar?.outputDomain).toBe('V4Field2D');
      expect(color?.outputDomain).toBe('V4Field2D');
      expect(scalar).not.toBe(color);
    });
  });

  describe('Sdf3D <- SField3D / V3Field3D', () => {
    it('displace() adds a 3D field to the distance, sampled at the same point', () => {
      const pass = compileFxSource(
        'sphereSdf(1).translate(0, 0, 3).displace(fbm3(4, 0.5, 2, 3), 0.4).march({ stepScale: 0.6 }).out()',
      ).passList.passes[0];
      expect(pass.glsl).toContain(
        'fx_prim_sdf3_displace(fx_prim_sphereSdf(fx_prim_translate(p,',
      );
      expect(pass.glsl).toMatch(/fx_prim_sdf3_displace\(.*fx_prim_fbm3\(p, 4\.0,/);
      expect(pass.glsl).toMatch(/\* clamp\(stepScale_\d+, 0\.05\d*, 1\.0\)/);
    });

    it('warp() on Sdf3D offsets p by a V3Field3D before the SDF', () => {
      const pass = compileFxSource('torusSdf(0.6, 0.2).warp(flow3(1.5), 0.15).march().out()').passList.passes[0];
      expect(pass.glsl).toContain('fx_prim_torusSdf(fx_prim_sdf3_warp(p, fx_prim_flow3(p,');
      expect(pass.wgsl).toContain('fn fx_prim_sdf3_warp(p: vec3<f32>, v: vec3<f32>, amount: f32) -> vec3<f32>');
    });

    it('.march() positional arguments line up (maxSteps structural, the rest uniforms)', () => {
      const pass = compileFxSource('sphereSdf(1).march(64, 40, 0.002, 0.0001, 100, [0, 0, 0, 1], 0.5)').passList.passes[0];
      expect(pass.glsl).toMatch(/fx_sphere_march_0\(uv, 64\.0(, p_0_\d+){18}\)/);
    });
  });

  describe('V2Field2D warps', () => {
    it('warps Color2D and SField2D through separately named helpers that can share a pass', () => {
      const passList = compileFx(
        fx
          .osc(20, 0.1, 0.5)
          .warp(fx.curl2(4, 0.2), 0.04)
          .blend(fx.vnoise(7, 0.2).warp(fx.flow2(3), 0.05).palette([0.420, 0.696, 0.625, 1], [0.791, 0.182, 0.271, 1], [0.368, 0.650, 0.103, 1], [0.913, 3.624, 0.320, 1]), 0.5),
      );
      const { glsl, wgsl } = passList.passes[0];
      expect(glsl).toContain('fx_prim_osc(fx_prim_c2_warp(uv, fx_prim_curl2(uv,');
      expect(glsl).toContain('fx_prim_vnoise(fx_prim_sf2_warp(uv, fx_prim_flow2(uv,');
      // each primitive carries its own prefixed noise copy; no helper is defined twice
      for (const helper of ['fx_sc_curl2_gnoise', 'fx_sc_flow2_gnoise']) {
        expect(glsl.split(`float ${helper}(vec3 p)`)).toHaveLength(2);
        expect(wgsl!.split(`fn ${helper}(p: vec3<f32>) -> f32`)).toHaveLength(2);
      }
    });
  });

  describe('domain diagnostics', () => {
    it('tells the user to render 3D fields with .volumeMarch()', () => {
      expect(() => compileFxSource('fbm3().hue(0.2).out()')).toThrow(/received SField3D.*\.volumeMarch\(\)/);
      expect(() => compileFxSource('vnoise3().colorize().out()')).toThrow(/got V4Field3D.*\.volumeMarch\(\)/);
    });

    it('explains that vector fields are only usable through .warp()', () => {
      expect(() => compileFxSource('curl2().out()')).toThrow(/got V2Field2D.*\.warp\(\)/);
      expect(() => compileFxSource('curl3().volumeMarch().out()')).toThrow(/received V3Field3D.*\.warp\(\)/);
    });

    it('rejects a field of the wrong dimension as a warp or displace argument', () => {
      expect(() => compileFxSource('osc().warp(curl3()).out()')).toThrow(
        /argument "field" of "warp".*received V3Field3D, expected V2Field2D/,
      );
      expect(() => compileFxSource('sphereSdf().displace(fbm(4)).march().out()')).toThrow(
        /argument "field" of "displace".*received SField2D, expected SField3D/,
      );
      expect(() => compileFxSource('vnoise3().mask(circleSdf(0.3)).volumeMarch().out()')).toThrow(
        /argument "shape" of "mask".*received Sdf2D, expected Sdf3D/,
      );
    });
  });
});
