import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx, parseFxSource } from '../src';

const SRC = `
  stitch(
    scene(osc(10, 0.1, 0.5), 8 * m.cycle, { fadeIn: 2 }),
    scene(vnoise(4).palette(), 4 * m.cycle),
    scene(circleSdf(() => 0.2 + v.progress * 0.2).fill(), 6, { fadeOut: 1.5 }),
  ).filmGrain(0.04, 24).out()
`;
const ctx = (cycle = 2.5) => ({ time: 0, cycle });

describe('stitch(scene(...), ...)', () => {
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
    expect(arr.locate(0, ctx())).toMatchObject({ index: 0, sceneTime: 0, sceneFadeIn: 0, sceneFadeOut: 1, loop: 0 });
    expect(arr.locate(1, ctx()).sceneFadeIn).toBeCloseTo(0.5);
    expect(arr.locate(10, ctx())).toMatchObject({ index: 0, sceneProgress: 0.5, sceneFadeIn: 1, sceneFadeOut: 1 });
    expect(arr.locate(25, ctx())).toMatchObject({ index: 1, sceneTime: 5, sceneDuration: 10 });
    expect(arr.locate(35.25, ctx()).index).toBe(2);
    expect(arr.locate(35.25, ctx()).sceneFadeOut).toBeCloseTo(0.5);
    expect(arr.locate(37, ctx())).toMatchObject({ index: 0, sceneTime: 1, loop: 1 });
    // a faster song shortens cycle-based scenes
    expect(arr.locate(25, ctx(2)).index).toBe(2);
  });

  it('feeds scene values to bindings through the context', () => {
    const scene = compileFxSource(SRC).arrangement!.scenes[2];
    const set: Record<string, unknown> = {};
    scene.live.apply({ set: (n, v) => (set[n] = v) }, { time: 0, sceneProgress: 0.5 });
    expect(Object.values(set)).toContain(0.30000000000000004);
  });

  it('works from the JS builder', () => {
    const live = compileFxSource('src().out()');
    expect(live.arrangement).toBeUndefined();
    const chain = fx.stitch(fx.scene(fx.osc(5), 4, { fadeOut: 1 }), fx.scene(fx.shape(4), 2)).hue(0.1);
    expect(() => compileFx(chain)).toThrow(/compileFxLive/);
  });

  it('a fade can carry a colour: [seconds, [r, g, b]]', () => {
    const live = compileFxSource(
      'stitch(scene(osc(), 4, { fadeIn: [1, [1, 0.96, 0.9]], fadeOut: [2, [0.2, 0, 0, 1]] }), scene(osc(), 4, { fadeOut: 1 })).out()',
    );
    const [a, b] = live.arrangement!.scenes;
    // two blends toward solid colours (the colours become uniforms), one for the plain fade
    expect(a.live.passList.passes[0].glsl.match(/fx_prim_solid\(uv/g)).toHaveLength(2);
    expect(b.live.passList.passes[0].glsl.match(/fx_prim_solid\(uv/g)).toHaveLength(1);
    const uniforms = JSON.stringify(a.live.passList.passes[0].resources);
    expect(uniforms).toContain('0.96');
    expect(uniforms).toContain('0.2');
    expect(live.arrangement!.locate(1.5, { time: 0 })).toMatchObject({ sceneFadeIn: 1 });
    // alpha is the fade's strength: at the cut, an 85% fade blends 0.85 of the colour over the picture
    const half = compileFxSource('stitch(scene(osc(), 4, { fadeIn: [1, [1, 1, 1, 0.85]] })).out()').arrangement!.scenes[0];
    const set: Record<string, unknown> = {};
    half.live.apply({ set: (k, v) => (set[k] = v) }, { time: 0, sceneFadeIn: 0 });
    expect(Object.values(set)).toContain(0.85);
    expect(live.arrangement!.locate(3, { time: 0 }).sceneFadeOut).toBeCloseTo(0.5);
    expect(() => compileFxSource('stitch(scene(osc(), 4, { fadeIn: [1, [1, 0]] })).out()')).toThrow(/seconds or \[seconds, \[r, g, b, a\?\]\]/);
  });

  it('rejects misplaced stitch / scene', () => {
    expect(() => compileFxSource('osc().stitch(scene(osc(), 4)).out()')).toThrow();
    expect(() => compileFxSource('stitch(scene(osc(), 4)).blend(stitch(scene(osc(), 4)), 0.5).out()')).toThrow(/has one stitch/);
    expect(() => compileFxSource('osc().blend(stitch(scene(osc(), 4)), 0.5).blend(stitch(scene(osc(), 4)), 0.5).out()')).toThrow(/has one stitch/);
    expect(() => compileFxSource('scene(osc(), 4).out()')).toThrow(/only goes inside stitch/);
    expect(() => compileFxSource('stitch(osc(4)).out()')).toThrow(/must be scene\(chain, seconds\)/);
    expect(() => compileFxSource('stitch(scene(osc()))).out()')).toThrow();
    expect(() => compileFxSource('stitch(scene(osc(), 4, { fade: 1 })).out()')).toThrow(/unknown option "fade"/);
  });
});

describe('a stitch given to another chain', () => {
  const INNER = 'stitch(scene(osc(10), 4, { fadeIn: 1 }), scene(vnoise(4).palette(), 6)).filmGrain(0.04, 24)';

  it('compiles one pass list per scene, each with the outer chain around the scene and its tail', () => {
    const live = compileFxSource(`solid(1, 0, 0).hue(0.2).blend(${INNER}, 0.6).out()`);
    const scenes = live.arrangement!.scenes;
    expect(scenes).toHaveLength(2);
    const first = scenes[0].live.passList.passes.map((pass) => pass.glsl).join('\n');
    const second = scenes[1].live.passList.passes.map((pass) => pass.glsl).join('\n');
    expect(first).toContain('fx_prim_osc(');
    expect(first).not.toContain('fx_prim_vnoise(');
    expect(second).toContain('fx_prim_vnoise(');
    for (const glsl of [first, second]) {
      expect(glsl).toContain('fx_prim_filmGrain(');
      expect(glsl).toContain('fx_prim_hue(');
    }
    expect(live.arrangement!.locate(5, ctx()).index).toBe(1);
  });

  it('is the same kept in a const first, with or without its own .out()', () => {
    const inline = compileFxSource(`solid(1, 0, 0).blend(${INNER}, 0.6).out()`);
    for (const bound of [`const bg = ${INNER}\nsolid(1, 0, 0).blend(bg, 0.6).out()`, `const bg = ${INNER}.out()\nsolid(1, 0, 0).blend(bg, 0.6).out()`]) {
      const live = compileFxSource(bound);
      expect(live.arrangement!.scenes.map((scene) => scene.live.passList)).toEqual(inline.arrangement!.scenes.map((scene) => scene.live.passList));
    }
  });

  it('fades the stitched chain, not what is drawn over it', () => {
    // the fade's blend is inside the outer blend's argument: the scene, its tail, then the fade
    const scene = compileFxSource(`solid(1, 0, 0).blend(${INNER}, 0.6).out()`).arrangement!.scenes[0];
    const glsl = scene.live.passList.passes.map((pass) => pass.glsl).join('\n');
    expect(glsl).toMatch(/fx_prim_blend\([\s\S]*fx_prim_blend\(fx_prim_filmGrain\(/);
  });

  it('can be deeper than one argument', () => {
    const live = compileFxSource(`solid(1, 0, 0).blend(osc(3).blend(${INNER}, 0.5), 0.6).out()`);
    expect(live.arrangement!.scenes).toHaveLength(2);
  });
});

describe('bare context expressions', () => {
  it('turn into dynamic bindings, static ones stay constants', () => {
    const live = compileFxSource('osc(10 + m.bass * 20, 0.1).rotate(time * 0.5).out()');
    expect(live.bindings).toHaveLength(2);
    const set: Record<string, unknown> = {};
    live.apply({ set: (n, v) => (set[n] = v) }, { time: 2, bass: 0.5 });
    expect(Object.values(set).sort()).toEqual([1, 20]);
    expect(compileFxSource('osc(1 + 2).out()').bindings).toHaveLength(0);
  });

  it('works inside arrays and option objects', () => {
    const chain = parseFxSource('solid(0, 0, 0, 1).out()');
    expect(chain).toBeTruthy();
    const live = compileFxSource('torusSdf().march({ fog: 0.001 * m.kick, skyColor: [m.kick, 0, 0, 1] }).out()');
    expect(live.bindings.length).toBe(2);
  });
});

describe('stitch: math functions as bare arguments', () => {
  it('parses min()/max() over context values as a number, not a chain', () => {
    const live = compileFxSource('stitch(scene(osc(10).blend(solid(0,0,0,1), min(1.0, v.elapsed / 2)), 4)).out()');
    expect(live.arrangement?.scenes).toHaveLength(1);
  });
});
