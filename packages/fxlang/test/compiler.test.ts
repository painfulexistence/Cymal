import { describe, expect, it } from 'vitest';
import { compileFx, compileFxLive, compileFxStack, createChain, fx, fxParam, FxPrimitiveRegistry } from '../src/compiler';
import { BUILTIN_PRIMITIVES, registerBuiltinPrimitives } from '../src/primitives';

function makeRegistry() {
  const reg = new FxPrimitiveRegistry();
  registerBuiltinPrimitives(reg);
  return reg;
}

describe('@cymal/pixi-effect M2 compiler & primitives', () => {
  it('fuses a pure pixel chain (src -> scale -> rotate -> kaleid -> hue) into 1 single pass', () => {
    const registry = makeRegistry();
    const chain = fx
      .src()
      .scale(fxParam('scale', 1.05))
      .rotate(fxParam('angle', 0), 0.2)
      .kaleid(fxParam('sides', 6), fxParam('strength', 1.0))
      .hue(fxParam('hue', 0.1));

    const list = compileFx(chain, { registry });

    expect(list.version).toBe(1);
    expect(list.passes).toHaveLength(1);
    expect(Object.keys(list.targets)).toHaveLength(0);
    expect(list.output).toBe('screen');
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);

    const pass = list.passes[0];
    // Named params become p_<name>, unnamed args become p_0_<n>
    expect(pass.resources.params.map((p) => p.name)).toContain('p_sides');
    expect(pass.resources.params.map((p) => p.name)).toContain('p_strength');
    expect(pass.resources.params.map((p) => p.name)).toContain('p_scale');
    expect(pass.resources.params.map((p) => p.name)).toContain('p_angle');
    expect(pass.resources.params.map((p) => p.name)).toContain('p_hue');

    // Coord transforms compose outside-in: kaleid transforms uv -> rotate -> scale -> src -> hue
    expect(pass.glsl).toContain('fx_prim_hue(fx_prim_src(fx_prim_scale(fx_prim_rotate(fx_prim_kaleid(uv,');
    expect(pass.glsl).toContain('vec4 fx_main(vec2 uv)');
    expect(pass.wgsl).toContain('fn fx_main(uv: vec2<f32>) -> vec4<f32>');
  });

  it('keeps structural hash stable across uniform value changes and changes it on structure changes', () => {
    const registry = makeRegistry();
    const a = compileFx(fx.src().kaleid(fxParam('sides', 6), 1.0).hue(0.0), { registry });
    const b = compileFx(fx.src().kaleid(fxParam('sides', 12), 0.35).hue(0.5), { registry });
    const c = compileFx(fx.src().hue(0.0).kaleid(fxParam('sides', 6), 1.0), { registry });

    expect(a.passes[0].key).toBe(b.passes[0].key);
    expect(a.passes[0].key).not.toBe(c.passes[0].key);
  });

  it('deduplicates primitive GLSL snippets when the same primitive is called multiple times', () => {
    const registry = makeRegistry();
    const list = compileFx(fx.src().kaleid(6).kaleid(4), { registry });
    const occurrences = list.passes[0].glsl.match(/vec2 fx_prim_kaleid\(/g) ?? [];
    expect(occurrences).toHaveLength(1);
  });

  it('emits 1 pass per transform step when noFusion: true', () => {
    const registry = makeRegistry();
    const chain = fx.src().scale(1.1).kaleid(6).hue(0.25);
    const unfused = compileFx(chain, { registry, noFusion: true });

    expect(unfused.passes).toHaveLength(3);
    expect(unfused.passes[0].inputs.fx_input).toBe('$source');
    expect(unfused.passes[0].output).toBe('t_0');
    expect(unfused.passes[1].inputs.fx_input).toBe('t_0');
    expect(unfused.passes[1].output).toBe('t_1');
    expect(unfused.passes[2].inputs.fx_input).toBe('t_1');
    expect(unfused.passes[2].output).toBe('screen');
  });

  it('fuses multiple chains with compileFxStack into 1 pass', () => {
    const registry = makeRegistry();
    const a = fx.src().kaleid(fxParam('sides', 6));
    const b = fx.src().hue(fxParam('hue', 0.2));
    const stacked = compileFxStack([a, b], { registry });

    expect(stacked.passes).toHaveLength(1);
    expect(stacked.passes[0].glsl).toContain('fx_prim_hue(fx_prim_src(fx_prim_kaleid(');
  });

  it('reports clear errors for invalid chains and unknown primitives', () => {
    const registry = makeRegistry();
    expect(() => compileFx(fx.kaleid(6), { registry })).toThrow(/requires an upstream source/i);
    const unknownChain = createChain({
      primitive: 'unknownOp',
      upstream: fx.src().node,
      args: [],
    });
    expect(() => compileFx(unknownChain, { registry })).toThrow(/Unknown effect primitive "unknownOp"/i);
  });

  it('marks every built-in primitive with clean-room provenance', () => {
    for (const def of BUILTIN_PRIMITIVES) {
      expect(def.provenance).toBe('original');
    }
  });

  it('automatically splits into 2 passes when a neighborhood primitive follows upstream transforms', () => {
    const registry = makeRegistry();
    const list = compileFx(fx.src().hue(0.25).chromaShift(0.01).scanlines(0.5), { registry });

    expect(list.passes).toHaveLength(2);
    expect(Object.keys(list.targets)).toEqual(['t_0']);
    expect(list.passes[0].inputs.fx_input).toBe('$source');
    expect(list.passes[0].output).toBe('t_0');
    expect(list.passes[0].glsl).toContain('fx_prim_hue(');
    expect(list.passes[1].inputs.fx_input).toBe('t_0');
    expect(list.passes[1].output).toBe('screen');
    expect(list.passes[1].glsl).toContain('fx_prim_scanlines(fx_prim_chromaShift(');
  });

  it('fuses glslStudio-inspired primitives (domainWarp -> palette -> acesTonemap -> filmGrain) into 1 pass', () => {
    const registry = makeRegistry();
    const list = compileFx(
      fx
        .src()
        .domainWarp(fxParam('warp', 0.03), 4.0, 0.35)
        // was palette(amount 0.5, shift 0.1, freq 1.2): freq -> c, shift -> d
        .palette([0.5, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 1], [1.2, 1.2, 1.2, 1], [0.1, 0.43, 0.77, 1], fxParam('pal', 0.5))
        .acesTonemap(1.1)
        .filmGrain(0.05, 24.0),
      { registry },
    );

    expect(list.passes).toHaveLength(1);
    expect(Object.keys(list.targets)).toHaveLength(0);
    expect(list.passes[0].glsl).toContain('fx_prim_filmGrain(fx_prim_acesTonemap(fx_prim_palette(fx_prim_src(fx_prim_domainWarp(');
    expect(list.passes[0].wgsl).toContain('fn fx_main(uv: vec2<f32>) -> vec4<f32>');
  });

  it('compiles composed scene generator chains with downstream transforms and blend() into 1 pass', () => {
    const registry = makeRegistry();
    const standalone = compileFx(
      fx
        .torusSdf(0.1, 0.075)
        .scrollZ(fxParam('speed', 0.5))
        .repeat()
        .twist(fxParam('twist', 0.25))
        .march({ skyColor: [0.835, 1, 1, 1], paletteGain: 0.75, paletteA: [0.746, 0.815, 0.846, 1], paletteB: [0.195, 0.283, 0.187, 1], paletteC: [1.093, 1.417, 1.405, 1], paletteD: [5.435, 2.400, 5.741, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] })
        .kaleid(6)
        .filmGrain(0.04),
      { registry },
    );
    expect(standalone.passes).toHaveLength(1);
    expect(Object.keys(standalone.targets)).toHaveLength(0);
    expect(standalone.passes[0].glsl).toContain('fx_prim_filmGrain(fx_sphere_march_0(fx_prim_kaleid(');

    const blended = compileFx(
      fx.src().blend(fx.torusSdf(0.1, 0.075).march({ skyColor: [0.835, 1, 1, 1], paletteGain: 0.75, paletteA: [0.746, 0.815, 0.846, 1], paletteB: [0.195, 0.283, 0.187, 1], paletteC: [1.093, 1.417, 1.405, 1], paletteD: [5.435, 2.400, 5.741, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] }), fxParam('amount', 0.8)),
      { registry },
    );
    expect(blended.passes).toHaveLength(1);
    expect(blended.passes[0].glsl).toContain('fx_prim_blend(fx_prim_src(uv), fx_sphere_march_0(uv,');

    const dualGen = compileFx(
      fx.torusSdf().march({ skyColor: [0.835, 1, 1, 1], paletteGain: 0.75, paletteA: [0.746, 0.815, 0.846, 1], paletteB: [0.195, 0.283, 0.187, 1], paletteC: [1.093, 1.417, 1.405, 1], paletteD: [5.435, 2.400, 5.741, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] }).blend(fx.boxFrameSdf().march({ skyColor: [0.835, 1, 1, 1], paletteGain: 0.5, paletteA: [0.288, 0.303, 0.466, 1], paletteB: [0.806, 0.664, 0.998, 1], paletteC: [1.253, 0.992, 1.569, 1], paletteD: [3.379, 3.574, 3.026, 1], depthShade: 1, lightPos: [0, 2, 10.5, 0], lightColor: [0.5, 0.5, 0.5, 1], material0: [1, 0.8, 0.5, 1], material1: [0.8, 0.3, 0.6, 1], material2: [0.3, 0.6, 0.4, 1] }), 0.5),
      { registry },
    );
    expect(dualGen.passes).toHaveLength(1);
    expect(dualGen.passes[0].glsl).toContain('fx_prim_torusSdf(');
    expect(dualGen.passes[0].glsl).toContain('fx_prim_boxFrameSdf(');

    const summerLove = compileFx(
      fx.fbm(5).heightMarch().blend(fx.vnoise().heightmapNormal().normalColor('yzx'), 0.4).filmGrain(0.05),
      { registry },
    );
    expect(summerLove.passes).toHaveLength(1);
    expect(summerLove.passes[0].glsl).toContain('fx_height_march_1(');
    expect(summerLove.passes[0].glsl).toContain('fx_heightmap_normal_0(');
  });

  it('emits dual-backend GLSL + WGSL from Slang-compiled primitives', () => {
    const registry = makeRegistry();
    for (const def of BUILTIN_PRIMITIVES) {
      if (def.tier === 'multipass') continue;
      if (def.hoistUpstream && def.emitBridge) {
        const res = def.emitBridge({
          id: 0,
          upstreamFn: 'fx_sfield_0',
          uvGlsl: 'uv',
          uvWgsl: 'uv',
          glslParams: def.params.map((_, i) => `p_${i}`),
          wgslParams: def.params.map((_, i) => `fxUniforms.p_${i}`),
          optionalChains: {},
        });
        expect(res.glslExpr).toBeTruthy();
        expect(res.wgslExpr).toBeTruthy();
        continue;
      }
      const expectedFn = def.fnName ?? `fx_prim_${def.name}`;
      expect(def.glsl).toContain(`${expectedFn}(`);
      expect(def.wgsl).toContain(`${expectedFn}(`);
    }

    const list = compileFx(
      fx
        .src()
        .scale(fxParam('scale', 1.1))
        .kaleid(fxParam('sides', 6), fxParam('strength', 0.8))
        .hue(fxParam('hue', 0.15)),
      { registry, targets: { glsl: true, wgsl: true } },
    );

    const pass = list.passes[0];
    expect(pass.wgsl).toBeTruthy();
    expect(pass.wgsl).toContain('fn fx_main(uv: vec2<f32>) -> vec4<f32>');
    expect(pass.wgsl).toContain('fxUniforms.p_sides');
  });

  it('compiles full Hydra-style osc/shape/mask/modulateRotate/add/color/rotate(()=>time).out() into 1 dual-backend pass', () => {
    const registry = makeRegistry();
    const { osc, shape } = fx;
    const chain = osc(13, 0, 1)
      .kaleid()
      .mask(shape(4, 0.3, 1))
      .modulateRotate(shape(4, 0.1, 1))
      .modulateRotate(shape(4, 0.1, 0.9))
      .modulateRotate(shape(4, 0.1, 0.8))
      .scale(0.3)
      .add(shape(4, 0.2, 1).color(0.3, 1, 1, 0.5))
      .rotate(({ time }) => time)
      .out();

    const live = compileFxLive(chain, { registry });
    const list = live.passList;

    expect(list.passes).toHaveLength(1);
    expect(Object.keys(list.targets)).toHaveLength(0);
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
    expect(live.bindings).toHaveLength(1);

    const pass = list.passes[0];
    expect(pass.glsl).toContain('fx_prim_osc(');
    expect(pass.glsl).toContain('fx_prim_kaleid(');
    expect(pass.glsl).toContain('fx_prim_mask(');
    expect(pass.glsl).toContain('fx_prim_modulateRotate(');
    expect(pass.glsl).toContain('fx_prim_add(');
    expect(pass.glsl).toContain('fx_prim_color(');
    expect(pass.glsl).toContain('fx_prim_rotate(');
    expect(pass.wgsl).toBeTruthy();

    const written: Record<string, unknown> = {};
    live.apply({ set: (k, v) => { written[k] = v; } }, { time: 2.5 });
    expect(written[live.bindings[0].name]).toBe(2.5);
  });

  it('keeps intermediate primitives unbounded HDR and clamps once at screen output (#160)', () => {
    const registry = makeRegistry();
    const list = compileFx(
      fx
        .fbm(4, 3, 2, 0.5)
        .palette([0.5, 0.5, 0.5, 1], [0.8, 0.5, 0.5, 1], [1, 1, 1, 1], [0, 0.33, 0.67, 1])
        .color(0.6, 0.6, 0.6, 1)
        .hue(0.1)
        .filmGrain(0.05, 24)
        .heartbeat(0.2, 1, 1, 0),
      { registry, targets: { glsl: true, wgsl: true } },
    );

    expect(list.passes).toHaveLength(1);
    const pass = list.passes[0];
    expect(pass.output).toBe('screen');
    // Final screen output clamps once in both GLSL and WGSL
    expect(pass.glsl).toMatch(/return clamp\(.*,\s*vec4\(0\.0\),\s*vec4\(1\.0\)\);/);
    expect(pass.wgsl).toMatch(/return clamp\(.*,\s*vec4<f32>\(0\.0\),\s*vec4<f32>\(1\.0\)\);/);

    // Intermediate color primitives no longer clamp RGB mid-chain
    const noRgbClamp = [
      'fx_prim_paletteScalar',
      'fx_prim_hue',
      'fx_prim_filmGrain',
      'fx_prim_heartbeat',
    ];
    for (const fn of noRgbClamp) {
      const m = pass.glsl.match(new RegExp(`vec4 ${fn}\\([\\s\\S]*?\\n\\}`));
      expect(m, `${fn} should exist in GLSL`).toBeTruthy();
      expect(m![0]).not.toContain('clamp(vec3(');
      expect(m![0]).not.toContain('clamp(rgb');
    }
  });

  it('keeps Slang-backed scene2d color primitives unbounded HDR and clamps multi-pass screen tails (#160)', () => {
    const registry = makeRegistry();

    // 1. Slang-backed solid / fill / stroke / shade / lambert do not clamp RGB mid-chain
    const sdfList = compileFx(
      fx
        .circleSdf(0.3)
        .fill([2.5, 0.4, 0.2, 1], 0.01)
        .add(fx.solid(1.5, 0.2, 0.1, 1), 0.5)
        .add(fx.fbm(4, 3, 2, 0.5).heightmapNormal(1).lambert([0.4, 0.8, 0.4, 0.2], [2, 1, 0.5, 1]), 0.5),
      { registry, targets: { glsl: true, wgsl: true } },
    );
    const sdfPass = sdfList.passes[0];
    expect(sdfPass.output).toBe('screen');
    for (const fn of ['fx_prim_solid', 'fx_prim_fill', 'fx_prim_lambert']) {
      const m = sdfPass.glsl.match(new RegExp(`vec4 ${fn}\\([\\s\\S]*?\\n\\}`));
      expect(m, `${fn} should exist in GLSL`).toBeTruthy();
      expect(m![0]).not.toContain('clamp(vec3(');
      expect(m![0]).not.toContain('clamp(vec4(');
    }

    // 2. Multi-pass tail promoted to 'screen' (e.g. ending in bloom) clamps only the final screen pass
    const bloomList = compileFx(fx.osc(10, 0.1, 0.8).bloom(0.65, 0.75, 1.5), {
      registry,
      targets: { glsl: true, wgsl: true },
    });
    expect(bloomList.passes.length).toBeGreaterThan(1);
    const tail = bloomList.passes[bloomList.passes.length - 1];
    expect(tail.output).toBe('screen');
    expect(tail.glsl).toMatch(/return clamp\(.*,\s*vec4\(0\.0\),\s*vec4\(1\.0\)\);/);
    expect(tail.wgsl).toMatch(/return clamp\(.*,\s*vec4<f32>\(0\.0\),\s*vec4<f32>\(1\.0\)\);/);
    for (const mid of bloomList.passes.slice(0, -1)) {
      expect(mid.output).not.toBe('screen');
      expect(mid.glsl).not.toMatch(/return clamp\(.*,\s*vec4\(0\.0\),\s*vec4\(1\.0\)\);/);
    }
  });
});
