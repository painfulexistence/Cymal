// A colour chain given as an argument that needs passes of its own (bloom, feedback) is drawn to a
// target first; the chain it was given to reads that target.
import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx } from '../src';

describe('an argument chain with passes of its own', () => {
  it('is drawn to a target before the pass that reads it', () => {
    const list = compileFx(fx.osc(4).blend(fx.osc(9).bloom(0.5), 0.5));
    const last = list.passes[list.passes.length - 1];
    expect(last.output).toBe('screen');
    const [name, target] = Object.entries(last.inputs).find(([key]) => key.startsWith('fx_arg_'))!;
    expect(last.resources.textures).toContain(name);
    expect(last.glsl).toContain(`fx_sample(${name}, uv)`);
    expect(last.wgsl).toContain(`fx_sample_${name}(uv)`);
    // the target is written by an earlier pass, and is the bloom's result
    const writer = list.passes.findIndex((pass) => pass.output === target);
    expect(writer).toBeGreaterThanOrEqual(0);
    expect(writer).toBeLessThan(list.passes.length - 1);
    expect(list.targets[target]).toBeDefined();
    expect(list.passes[writer].glsl).toContain('fx_prim_bloomComposite');
  });

  it('leaves an argument without such steps in the pass it was given to', () => {
    const list = compileFx(fx.osc(4).blend(fx.osc(9).hue(0.2), 0.5));
    expect(list.passes).toHaveLength(1);
    expect(Object.keys(list.passes[0].inputs)).toEqual(['fx_input']);
  });

  it('works under a chain that has passes of its own too, and an argument within an argument', () => {
    const list = compileFx(fx.osc(4).bloom(0.4).blend(fx.osc(2).blend(fx.osc(9).bloom(0.5), 0.3), 0.5));
    const outputs = list.passes.map((pass) => pass.output);
    expect(new Set(outputs).size).toBe(outputs.length);
    expect(outputs[outputs.length - 1]).toBe('screen');
    // every target read was written by a pass before the one that reads it
    list.passes.forEach((pass, i) => {
      for (const ref of Object.values(pass.inputs)) {
        if (ref.startsWith('$')) continue;
        expect(outputs.slice(0, i)).toContain(ref);
      }
    });
  });

  it('keeps its live values', () => {
    const live = compileFxSource('osc(4).blend(osc(9).bloom(() => 0.2 + m.kick), 0.5).out()');
    const set: Record<string, unknown> = {};
    live.apply({ set: (n, v) => (set[n] = v) }, { time: 0, kick: 0.5 });
    expect(Object.values(set)).toContain(0.7);
  });

  it('lets a stitch with such scenes be given to another chain', () => {
    const live = compileFxSource(`
      const bg = stitch(scene(osc(10), 4), scene(osc(9).feedback(0.8).bloom(0.5), 4)).filmGrain(0.05, 24)
      solid(1, 0, 0).blend(bg, 0.6).out()
    `);
    const [plain, heavy] = live.arrangement!.scenes.map((scene) => scene.live.passList);
    expect(plain.passes).toHaveLength(1);
    expect(heavy.passes.length).toBeGreaterThan(1);
    expect(Object.keys(heavy.passes[heavy.passes.length - 1].inputs).some((key) => key.startsWith('fx_arg_'))).toBe(true);
  });
});
