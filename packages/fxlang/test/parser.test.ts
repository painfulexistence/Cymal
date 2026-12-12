import { describe, expect, it } from 'vitest';
import { compileFxSource, FxParseError, FxPrimitiveRegistry, parseFxSource } from '../src/compiler';
import { registerBuiltinPrimitives } from '../src/primitives';

function makeRegistry() {
  const reg = new FxPrimitiveRegistry();
  registerBuiltinPrimitives(reg);
  return reg;
}

describe('@cymal/pixi-effect Hydra-style DSL parser (zero-eval)', () => {
  it('parses and compiles the full osc/shape/mask/modulateRotate/add/color/rotate(()=>time).out() script into 1 dual-backend pass', () => {
    const registry = makeRegistry();
    const source = `
      // Classic Hydra-style generative chain
      osc(13, 0, 1)
        .kaleid()
        .mask(shape(4, 0.3, 1))
        .modulateRotate(shape(4, 0.1, 1))
        .modulateRotate(shape(4, 0.1, 0.9))
        .modulateRotate(shape(4, 0.1, 0.8))
        .scale(0.3)
        .add(shape(4, 0.2, 1).color(0.3, 1, 1, 0.5))
        .rotate(() => time)
        .out()
    `;

    const live = compileFxSource(source, { registry });
    const list = live.passList;

    expect(list.passes).toHaveLength(1);
    expect(Object.keys(list.targets)).toHaveLength(0);
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
    expect(live.bindings).toHaveLength(1);

    const pass = list.passes[0];
    expect(pass.glsl).toContain('fx_prim_osc(');
    expect(pass.glsl).toContain('fx_prim_modulateRotate(');
    expect(pass.glsl).toContain('fx_prim_rotate(');
    expect(pass.wgsl).toBeTruthy();
    expect(pass.wgsl).toContain('fn fx_main(uv: vec2<f32>) -> vec4<f32>');

    const written: Record<string, unknown> = {};
    live.apply({ set: (k, v) => { written[k] = v; } }, { time: 3.25 });
    expect(written[live.bindings[0].name]).toBe(3.25);
  });

  it('evaluates dynamic arrow expressions with arithmetic, Math.*, audio features, vectors, and named params', () => {
    const registry = makeRegistry();
    const source = `
      fx.src()
        .scale(() => 1.0 + m.kick * 0.1 - m.bass * 0.05, 1, 1, 0.5, 0.45)
        .rotate(() => Math.sin(time) * 0.5, param('spin', 0.2))
        .kaleid(() => m.kick > 0.5 ? 8 : 6, 1)
        .out();
    `;

    const live = compileFxSource(source, { registry });
    expect(live.passList.passes).toHaveLength(1);
    expect(live.passList.passes[0].resources.params.some((p) => p.name === 'p_spin')).toBe(true);
    expect(live.bindings).toHaveLength(3);

    const values: Record<string, unknown> = {};
    live.apply(
      { set: (k, v) => { values[k] = v; } },
      { time: Math.PI / 2, kick: 0.8, bass: 0.2 },
    );
    // Compiler emits coord transforms outside-in: kaleid -> rotate -> scale
    expect(values[live.bindings[0].name]).toBe(8);
    expect(values[live.bindings[1].name]).toBeCloseTo(0.5, 6);
    expect(values[live.bindings[2].name]).toBeCloseTo(1.0 + 0.08 - 0.01, 6);
  });

  it('parses multipass scripts (bloom & feedback) cleanly with dynamic arrow parameters', () => {
    const registry = makeRegistry();
    const bloomLive = compileFxSource(
      `src().bloom(() => max(0.35, 0.6 - m.kick * 0.1), 0.8, 1.5).out()`,
      { registry },
    );
    expect(bloomLive.passList.passes).toHaveLength(3);

    const fbLive = compileFxSource(`src().feedback(0.85, 1.01, 0.02).out()`, { registry });
    expect(fbLive.passList.passes).toHaveLength(2);
    expect(Object.values(fbLive.passList.targets).some((t) => t.feedback)).toBe(true);
  });

  it('reports line and column numbers on invalid syntax', () => {
    expect(() => parseFxSource('osc(13, 0, 1\n  .kaleid()')).toThrow(FxParseError);
    try {
      parseFxSource('osc(13, 0, 1)\n  .kaleid(@)');
    } catch (err) {
      expect(err).toBeInstanceOf(FxParseError);
      expect((err as FxParseError).line).toBe(2);
    }
  });
});
