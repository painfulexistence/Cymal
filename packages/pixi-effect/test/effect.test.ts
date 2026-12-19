import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx, fxParam, FxPrimitiveRegistry, registerBuiltinPrimitives } from '@cymal/fxlang';
import { buildGlslFragment, FX_VERTEX_GLSL, fxPass } from '../src/runtime/glslPrelude';
import { buildWgslShader } from '../src/runtime/wgslPrelude';
import { FxParams } from '../src/runtime/FxParams';
import { createHydraWarpPassList } from '../src/presets/hydraWarp';
import { createPixelizePassList } from '../src/presets/pixelize';

describe('@cymal/pixi-effect M1 contract', () => {
  it('fxPass creates a JSON-safe single-pass PassList with stable structural key', () => {
    const a = fxPass({
      name: 'tint',
      glsl: 'vec4 fx_main(vec2 uv) { return fx_sample(fx_input, uv) * p_gain; }',
      params: [{ name: 'p_gain', type: 'f32', default: 1.0 }],
    });
    const b = fxPass({
      name: 'tint',
      glsl: 'vec4 fx_main(vec2 uv) { return fx_sample(fx_input, uv) * p_gain; }',
      params: [{ name: 'p_gain', type: 'f32', default: 0.25 }],
    });
    const c = fxPass({
      name: 'tint',
      glsl: 'vec4 fx_main(vec2 uv) { return fx_sample(fx_input, uv) * p_gain * 2.0; }',
      params: [{ name: 'p_gain', type: 'f32', default: 1.0 }],
    });

    expect(a.version).toBe(1);
    expect(a.passes).toHaveLength(1);
    expect(a.output).toBe('screen');
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    // Changing parameter default MUST NOT change structural cache key
    expect(a.passes[0].key).toBe(b.passes[0].key);
    // Changing shader body MUST change structural cache key
    expect(a.passes[0].key).not.toBe(c.passes[0].key);
  });

  it('buildGlslFragment generates valid GLSL ES 3.00 prelude with normalized UV & named samplers', () => {
    const list = fxPass({
      glsl: 'vec4 fx_main(vec2 uv) { return mix(fx_sample(fx_input, uv), fx_sample(bloom, uv), p_mix); }',
      params: [
        { name: 'p_mix', type: 'f32', default: 0.5 },
        { name: 'p_tint', type: 'vec4', default: [1, 1, 1, 1] },
      ],
      textures: ['bloom'],
    });
    const frag = buildGlslFragment(list.passes[0]);

    expect(FX_VERTEX_GLSL).toContain('vFxUv = aPosition;');
    expect(frag).toContain('#version 300 es');
    expect(frag).toContain('uniform float fx_time;');
    expect(frag).toContain('uniform vec2 fx_resolution;');
    expect(frag).toContain('uniform float p_mix;');
    expect(frag).toContain('uniform vec4 p_tint;');
    expect(frag).toContain('uniform sampler2D uTex_bloom;');
    expect(frag).toContain('vec4 fx_sample_bloom(vec2 uv)');
    expect(frag).toContain('fx_sample_fx_input(uv)');
    expect(frag).toContain('fx_sample_bloom(uv)');
    expect(frag).not.toContain('##');
    expect(frag).toContain('finalColor = fx_main(vFxUv);');
  });

  it('FxParams preserves live parameter values across PassList hot-swaps', () => {
    const list1 = createHydraWarpPassList();
    const params = new FxParams(list1);
    params.set('p_amount', 0.85);
    params.set('p_focus_uv', [0.65, 0.45]);

    // Hot-swap to a new PassList that keeps p_amount and adds p_extra
    const list2 = fxPass({
      glsl: 'vec4 fx_main(vec2 uv) { return fx_sample_input(uv) * p_amount * p_extra; }',
      params: [
        { name: 'p_amount', type: 'f32', default: 0.1 },
        { name: 'p_extra', type: 'f32', default: 2.0 },
      ],
    });
    params.syncFromPassList(list2);

    expect(params.get('p_amount')).toBe(0.85);
    expect(params.get('p_extra')).toBe(2.0);
    expect(params.has('p_focus_uv')).toBe(false);

    // Auto-generated literal slots (`p_0_0`) must reset to the new PassList's default on hot-swap
    const autoA = fxPass({
      glsl: 'vec4 fx_main(vec2 uv) { return fx_sample_input(uv) * p_0_0; }',
      params: [{ name: 'p_0_0', type: 'f32', default: 5.0 }],
    });
    const autoB = fxPass({
      glsl: 'vec4 fx_main(vec2 uv) { return fx_sample_input(uv) * p_0_0; }',
      params: [{ name: 'p_0_0', type: 'f32', default: 0.0 }],
    });
    const autoParams = new FxParams(autoA);
    expect(autoParams.get('p_0_0')).toBe(5.0);
    autoParams.syncFromPassList(autoB);
    expect(autoParams.get('p_0_0')).toBe(0.0);
  });

  // A multipass primitive's literal arguments become `p_mp<n>_<param>` uniforms: editing one and
  // re-running the script (Cymal's Update) must take the new value, not keep the old one.
  it('FxParams resets a multipass primitive\'s literal arguments on hot-swap', () => {
    const registry = new FxPrimitiveRegistry();
    registerBuiltinPrimitives(registry);
    const compile = (src: string) => compileFxSource(src, { registry }).passList;
    const params = new FxParams(compile('src().ascii(8, { ink: [0, 0, 0, 1] }).out()'));
    const ink = params.keys().find((k) => /^p_mp\d+_ink$/.test(k))!;
    expect(params.get(ink)).toEqual([0, 0, 0, 1]);
    params.syncFromPassList(compile('src().ascii(8, { ink: [1, 1, 0, 1] }).out()'));
    expect(params.get(ink)).toEqual([1, 1, 0, 1]);
  });

  it('built-in presets produce JSON-safe PassLists and valid GLSL + WGSL', () => {
    const pixelize = createPixelizePassList({ pixelSize: 6 });
    expect(pixelize.passes).toHaveLength(1);
    expect(Object.keys(pixelize.targets)).toHaveLength(0);
    expect(pixelize.passes[0].glsl).toContain('fx_prim_pixelOutline(');

    const hydra = createHydraWarpPassList();
    expect(hydra.passes).toHaveLength(1);
    expect(Object.keys(hydra.targets)).toHaveLength(0);
    expect(hydra.passes[0].glsl).toContain('fx_prim_blend(');
    expect(hydra.passes[0].glsl).toContain('fx_prim_chromaShift(');

    for (const list of [pixelize, hydra]) {
      expect(JSON.parse(JSON.stringify(list))).toEqual(list);
      const frag = buildGlslFragment(list.passes[0]);
      expect(frag).toContain('#version 300 es');
      expect(frag).toContain('vec4 fx_main(vec2 uv)');
      if (list.passes[0].wgsl) {
        const wgsl = buildWgslShader(list.passes[0]);
        expect(wgsl).toContain('fn mainVertex');
        expect(wgsl).toContain('fn mainFragment');
      }
    }

    const reg = new FxPrimitiveRegistry();
    registerBuiltinPrimitives(reg);
    const kaleid = compileFx(fx.src().scale(fxParam('scale', 1.1)).kaleid(fxParam('sides', 6), 0.8), { registry: reg });
    const fullWgsl = buildWgslShader(kaleid.passes[0]);
    expect(fullWgsl).toContain('struct GlobalFilterUniforms');
    expect(fullWgsl).toContain('struct FxUniforms');
    expect(fullWgsl).toContain('p_sides: f32,');
    expect(fullWgsl).toContain('fn fx_sample_input(');
  });
});
