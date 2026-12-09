import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx, parseFxSource } from '../src';

const SRC = `
  arrange(
    scene(osc(10, 0.1, 0.5), 8 * cycle, { fadeIn: 2 }),
    scene(vnoise(4).palette(), 4 * cycle),
    scene(circleSdf(() => 0.2 + sceneProgress * 0.2).fill(), 6, { fadeOut: 1.5 }),
  ).filmGrain(0.04, 24).out()
`;
const ctx = (cycle = 2.5) => ({ time: 0, cycle });

describe('arrange(scene(...), ...)', () => {
  it('compiles one pass list per scene, each with the shared tail', () => {
    const live = compileFxSource(SRC);
    const scenes = live.arrangement!.scenes;
    expect(scenes).toHaveLength(3);
    expect(scenes[0].live.passList.passes[0].glsl).toContain('fx_prim_blend(fx_prim_filmGrain(fx_prim_osc(');
    expect(scenes[1].live.passList.passes[0].glsl).toContain('fx_prim_filmGrain(fx_prim_paletteScalar(fx_prim_vnoise(');
    expect(scenes[2].live.passList.passes[0].glsl).toMatch(/fx_prim_blend\(fx_prim_filmGrain\(/);
    // the host-facing fields default to the first scene
    expect(live.passList).toBe(scenes[0].live.passList);
  });

  it('only scenes with a fade get the blend to black, after the tail (the whole frame fades)', () => {
    const scenes = compileFxSource(SRC).arrangement!.scenes;
    expect(scenes[1].live.passList.passes[0].glsl).not.toContain('fx_prim_blend');
  });

  it('locates scenes by song seconds, reading cycle at runtime, and loops', () => {
    const arr = compileFxSource(SRC).arrangement!;
    // cycle = 2.5 s: scenes are 20 s, 10 s, 6 s (36 s total)
    expect(arr.locate(0, ctx())).toMatchObject({ index: 0, sceneTime: 0, sceneFade: 0, loop: 0 });
    expect(arr.locate(1, ctx()).sceneFade).toBeCloseTo(0.5);
    expect(arr.locate(10, ctx())).toMatchObject({ index: 0, sceneProgress: 0.5, sceneFade: 1 });
    expect(arr.locate(25, ctx())).toMatchObject({ index: 1, sceneTime: 5, sceneDuration: 10 });
    expect(arr.locate(35.25, ctx()).index).toBe(2);
    expect(arr.locate(35.25, ctx()).sceneFade).toBeCloseTo(0.5);
    expect(arr.locate(37, ctx())).toMatchObject({ index: 0, sceneTime: 1, loop: 1 });
    // a faster song shortens cycle-based scenes
    expect(arr.locate(25, ctx(2)).index).toBe(2);
  });

  it('feeds scene values to bindings through the context', () => {
    const scene = compileFxSource(SRC).arrangement!.scenes[2];
    const set: Record<string, unknown> = {};
    scene.live.apply({ set: (n, v) => (set[n] = v) }, { time: 0, sceneProgress: 0.5, sceneFade: 1 });
    expect(Object.values(set)).toContain(0.30000000000000004);
  });

  it('works from the JS builder', () => {
    const live = compileFxSource('src().out()');
    expect(live.arrangement).toBeUndefined();
    const chain = fx.arrange(fx.scene(fx.osc(5), 4, { fadeOut: 1 }), fx.scene(fx.shape(4), 2)).hue(0.1);
    expect(() => compileFx(chain)).toThrow(/compileFxLive/);
  });

  it('rejects misplaced arrange / scene', () => {
    expect(() => compileFxSource('src().blend(arrange(scene(osc(), 4)), 0.5).out()')).toThrow(/arrange\(\) must start/);
    expect(() => compileFxSource('scene(osc(), 4).out()')).toThrow(/only goes inside arrange/);
    expect(() => compileFxSource('arrange(osc(4)).out()')).toThrow(/must be scene\(chain, seconds\)/);
    expect(() => compileFxSource('arrange(scene(osc()))).out()')).toThrow();
    expect(() => compileFxSource('arrange(scene(osc(), 4, { fade: 1 })).out()')).toThrow(/unknown option "fade"/);
  });
});

describe('bare context expressions', () => {
  it('turn into dynamic bindings, static ones stay constants', () => {
    const live = compileFxSource('osc(10 + bass * 20, 0.1).rotate(time * 0.5).out()');
    expect(live.bindings).toHaveLength(2);
    const set: Record<string, unknown> = {};
    live.apply({ set: (n, v) => (set[n] = v) }, { time: 2, bass: 0.5 });
    expect(Object.values(set).sort()).toEqual([1, 20]);
    expect(compileFxSource('osc(1 + 2).out()').bindings).toHaveLength(0);
  });

  it('works inside arrays and option objects', () => {
    const chain = parseFxSource('solid(0, 0, 0, 1).out()');
    expect(chain).toBeTruthy();
    const live = compileFxSource('torusSdf().march({ fog: 0.001 * kick, skyColor: [kick, 0, 0, 1] }).out()');
    expect(live.bindings.length).toBe(2);
  });
});

describe('arrange: math functions as bare arguments', () => {
  it('parses min()/max() over context values as a number, not a chain', () => {
    const live = compileFxSource('arrange(scene(osc(10).blend(solid(0,0,0,1), min(1.0, sceneTime / 2)), 4)).out()');
    expect(live.arrangement?.scenes).toHaveLength(1);
  });
});
