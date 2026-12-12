import { describe, expect, it } from 'vitest';
import {
  compileFx,
  compileFxLive,
  compileFxSource,
  fx,
  FxPrimitiveRegistry,
  parseFxSource,
  registerBuiltinPrimitives,
  type FxParamValue,
} from '../src';

describe('fxlang Phase 1 — Scene & Renderer Bridge', () => {
  describe('split per-domain FxPrimitiveRegistry', () => {
    it('registers primitives by (name, inputDomain) without colliding across domains', () => {
      const reg = new FxPrimitiveRegistry();
      registerBuiltinPrimitives(reg);

      expect(reg.has('union', 'Sdf2D')).toBe(true);
      expect(reg.has('union', 'V4Field2D')).toBe(false);
      expect(reg.has('circleSdf', null)).toBe(true);
      expect(reg.has('circleSdf', 'Sdf2D')).toBe(false);

      // Registering a second `union` on Sdf3D coexists cleanly with Sdf2D `union`
      reg.register({
        name: 'union',
        tier: 'pixel',
        category: 'combine',
        inputDomain: 'Sdf3D',
        outputDomain: 'Sdf3D',
        chainArgs: ['other'],
        chainArgDomains: ['Sdf3D'],
        params: [],
        glsl: 'float fx_prim_union3(float a, float b) { return min(a, b); }',
        wgsl: 'fn fx_prim_union3(a: f32, b: f32) -> f32 { return min(a, b); }',
        provenance: 'original',
      });

      expect(reg.listByName('union')).toHaveLength(2);
      expect(reg.get('union', 'Sdf2D')?.outputDomain).toBe('Sdf2D');
      expect(reg.get('union', 'Sdf3D')?.outputDomain).toBe('Sdf3D');
    });
  });

  describe('domain validation & error messages', () => {
    it('rejects Color2D post-FX directly on Sdf2D with a helpful bridge hint', () => {
      expect(() => compileFxSource('circleSdf(0.35).hue(0.2).out()')).toThrow(
        /Domain mismatch at "hue".*received Sdf2D.*expected V4Field2D.*\.shade\(\)/,
      );
    });

    it('rejects Color2D post-FX directly on SField2D', () => {
      expect(() => compileFxSource('vnoise(7, 0.2).hue(0.2).out()')).toThrow(
        /Domain mismatch at "hue".*received SField2D.*expected V4Field2D/,
      );
    });

    it('rejects chains whose final output domain is not V4Field2D (Color2D)', () => {
      expect(() => compileFxSource('vnoise(7, 0.2).heightmapNormal().out()')).toThrow(
        /Chain output domain must be V4Field2D \(Color2D\), got V3Field2D/,
      );
      expect(() => compileFxSource('circleSdf(0.35).out()')).toThrow(
        /Chain output domain must be V4Field2D \(Color2D\), got Sdf2D/,
      );
    });

    it('rejects nested chain argument with wrong domain (e.g. Color2D into Sdf2D union)', () => {
      expect(() => compileFxSource('circleSdf(0.35).union(osc(10)).shade().out()')).toThrow(
        /Domain mismatch for argument "other" of "union".*received V4Field2D, expected Sdf2D/,
      );
    });

    it('rejects unknown option keys in object literal arguments', () => {
      expect(() => compileFxSource('circleSdf(0.35).shade({ bogusKey: 1 }).out()')).toThrow(
        /Unknown option "bogusKey" for primitive "shade"/,
      );
    });

    it('rejects invalid string enum values (e.g. normalColor swizzle)', () => {
      expect(() => compileFxSource("vnoise(7, 0.2).heightmapNormal().normalColor('rgb').out()")).toThrow(
        /Invalid value "rgb" for "normalColor\.swizzle"/,
      );
    });
  });

  describe('SField2D -> V3Field2D -> Color2D (decomposed loveExposure)', () => {
    it('compiles decomposed loveExposure to 1 pass with hoisted fx_sfield_0 in GLSL and WGSL', () => {
      const live = compileFxSource(`
        vnoise(() => 7.0 - m.bass * 1.2, () => 0.2 * (m.bpm / 120))
          .heightmapNormal()
          .normalColor('yzx')
          .heartbeat(() => 0.6 + m.kick * 1.35 + m.snare * 0.5)
          .scale(() => 1.0 + m.kick * 0.09)
          .hue(() => m.melody)
          .out()
      `);

      expect(live.passList.passes).toHaveLength(1);
      const pass = live.passList.passes[0];
      expect(pass.glsl).toContain('float fx_sfield_0(vec2 uv)');
      expect(pass.glsl).toMatch(/vec3 fx_heightmap_normal_0\(vec2 \w+, float \w+, float \w+\)/);
      expect(pass.glsl).toContain('fx_sfield_0(');
      expect(pass.glsl).toContain('fx_prim_normalColor');
      expect(pass.glsl).toContain('fx_prim_heartbeat');
      expect(pass.wgsl).toBeDefined();
      expect(pass.wgsl).toContain('fn fx_sfield_0(uv: vec2<f32>) -> f32');
      expect(pass.wgsl).toMatch(/fn fx_heightmap_normal_0\(\s*\w+ : vec2<f32>,\s*\w+ : f32,\s*\w+ : f32\) -> vec3<f32>/);
      expect(pass.wgsl).toContain('fx_prim_normalColor');
      expect(pass.wgsl).toContain('fx_prim_heartbeat');

      expect(live.bindings).toHaveLength(5);
      const applied: Record<string, FxParamValue> = {};
      live.apply(
        {
          set(name, value) {
            applied[name] = value;
          },
        },
        { time: 1.5, bass: 1.0, bpm: 120, kick: 0.5, snare: 0.2, melody: 0.25 },
      );
      const values = Object.values(applied) as number[];
      expectContainsCloseTo(values, 5.8); // 7.0 - 1.2
      expectContainsCloseTo(values, 0.2); // 0.2 * (120 / 120)
      expectContainsCloseTo(values, 1.375); // 0.6 + 0.675 + 0.1
      expectContainsCloseTo(values, 1.045); // 1.0 + 0.045
      expectContainsCloseTo(values, 0.25); // melody
    });

    it('compiles fbm().heightmapNormal().lambert() and tracks structural octaves in key hash', () => {
      const a = compileFxSource('fbm(4, 0.5, 2.0).heightmapNormal(0.003).lambert().out()');
      const b = compileFxSource('fbm(6, 0.5, 2.0).heightmapNormal(0.003).lambert().out()');
      const c = compileFxSource('fbm(4, 0.6, 2.2).heightmapNormal(0.005).lambert().out()');

      expect(a.passList.passes).toHaveLength(1);
      expect(a.passList.passes[0].glsl).toContain('fx_prim_fbm');
      expect(a.passList.passes[0].glsl).toContain('fx_prim_lambert');
      expect(a.passList.passes[0].wgsl).toContain('fx_prim_fbm');
      expect(a.passList.passes[0].wgsl).toContain('fx_prim_lambert');
      // octaves is structural -> different key; gain/lacunarity/eps are uniforms -> same key
      expect(a.passList.passes[0].key).not.toBe(b.passList.passes[0].key);
      expect(a.passList.passes[0].key).toBe(c.passList.passes[0].key);
    });
  });

  describe('Sdf2D sources, CSG, and .shade() / .fill() / .stroke()', () => {
    it('parses and compiles 2D SDF CSG + options-object .shade({ ... })', () => {
      const live = compileFxSource(`
        circleSdf(0.35)
          .subtract(starSdf(5, 0.2, 0.08))
          .shade({
            fill: [0.1, 0.9, 0.8, 1.0],
            strokeWidth: () => 0.015 + m.kick * 0.01,
            glow: 0.04,
          })
          .hue(() => m.melody)
          .out()
      `);

      expect(live.passList.passes).toHaveLength(1);
      const pass = live.passList.passes[0];
      expect(pass.glsl).toContain('fx_prim_circleSdf');
      expect(pass.glsl).toContain('fx_prim_starSdf');
      expect(pass.glsl).toContain('fx_prim_subtract');
      expect(pass.glsl).toContain('fx_prim_shade');
      expect(pass.glsl).toContain('fx_prim_hue');
      expect(pass.wgsl).toContain('fx_prim_shade');

      // Check fill uniform default was mapped from options object
      const fillSlot = pass.resources.params.find((p) => p.type === 'vec4' && Array.isArray(p.default) && p.default[0] === 0.1);
      expect(fillSlot).toBeDefined();
      expect(live.bindings).toHaveLength(2);
    });

    it('supports programmatic fx.* builder API with plain options objects', () => {
      const chain = fx
        .boxSdf(0.3, 0.2)
        .union(fx.roundedBoxSdf(0.2, 0.35, 0.05))
        .smoothUnion(fx.polygonSdf(6, 0.25), 0.08)
        .shade({ strokeWidth: 0.02, glow: 0.03 })
        .out();

      const passList = compileFx(chain);
      expect(passList.passes).toHaveLength(1);
      expect(passList.passes[0].glsl).toContain('fx_prim_boxSdf');
      expect(passList.passes[0].glsl).toContain('fx_prim_roundedBoxSdf');
      expect(passList.passes[0].glsl).toContain('fx_prim_polygonSdf');
      expect(passList.passes[0].glsl).toContain('fx_prim_union');
      expect(passList.passes[0].glsl).toContain('fx_prim_smoothUnion');
      expect(passList.passes[0].glsl).toContain('fx_prim_shade');
      expect(passList.passes[0].wgsl).toContain('fx_prim_smoothUnion');
    });

    it('compiles .fill() and .stroke() shorthands', () => {
      const filled = compileFxSource('circleSdf(0.4).fill([1, 0.2, 0.4, 1]).out()');
      const stroked = compileFxSource('circleSdf(0.4).stroke(0.02, [1, 1, 0, 1]).out()');

      expect(filled.passList.passes[0].glsl).toContain('fx_prim_fill');
      expect(filled.passList.passes[0].wgsl).toContain('fx_prim_fill');
      expect(stroked.passList.passes[0].glsl).toContain('fx_prim_stroke');
      expect(stroked.passList.passes[0].wgsl).toContain('fx_prim_stroke');
    });
  });

  describe('Color2D additions & shape(2) relaxation', () => {
    it('compiles solid(), gradient(), and shape(2)', () => {
      const s = compileFxSource('solid(0.2, 0.4, 0.6, 1).blend(gradient(0.5), 0.5).out()');
      expect(s.passList.passes).toHaveLength(1);
      expect(s.passList.passes[0].glsl).toContain('fx_prim_solid');
      expect(s.passList.passes[0].glsl).toContain('fx_prim_gradient');
      expect(s.passList.passes[0].wgsl).toContain('fx_prim_solid');
      expect(s.passList.passes[0].wgsl).toContain('fx_prim_gradient');

      const bar = compileFxSource('shape(2, 0.3, 0.01).out()');
      expect(bar.passList.passes[0].glsl).toContain('max(2.0');
      expect(bar.passList.passes[0].wgsl).toContain('max(2.0f');
    });

    it('handles noFusion: true safely when non-Color2D nodes precede a renderer bridge', () => {
      const chain = parseFxSource('circleSdf(0.35).shade().hue(0.2).out()');
      const live = compileFxLive(chain, { noFusion: true });
      // circleSdf -> shade stays fused in pass 0 (outputting V4Field2D), hue runs in pass 1
      expect(live.passList.passes).toHaveLength(2);
      expect(live.passList.passes[0].glsl).toContain('fx_prim_shade');
      expect(live.passList.passes[1].glsl).toContain('fx_prim_hue');
    });
  });
});

function expectContainsCloseTo(values: number[], expected: number, precision = 4): void {
  const matched = values.some((v) => Math.abs(v - expected) < Math.pow(10, -precision));
  expect(matched, `expected [${values.join(', ')}] to contain a number close to ${expected}`).toBe(true);
}
