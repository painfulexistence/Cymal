// What a script can read (`time`, `music.*` / `m.*`, scene values, host globals) and Hydra's
// `speed = ...` line.
import { describe, expect, it } from 'vitest';
import { compileFxSource, FxParseError } from '../src';

const read = (expr: string, ctx: Record<string, number>, globals?: string[]) => {
  const live = compileFxSource(`osc(() => ${expr}).out()`, { globals });
  const out: Record<string, unknown> = {};
  live.apply({ set: (k, v) => (out[k] = v) }, { time: 0, ...ctx });
  return Object.values(out)[0];
};

describe('music.* and m.*', () => {
  it('read the music values; m is short for music', () => {
    const ctx = { kick: 0.5, bass: 0.25, songTime: 12 };
    expect(read('music.kick + m.bass', ctx)).toBe(0.75);
    expect(read('m.seconds', ctx)).toBe(12);
  });
  it('cover energy, bass, kick, snare, hat, melody, bpm, cycle and seconds', () => {
    for (const k of ['energy', 'bass', 'kick', 'snare', 'hat', 'melody', 'bpm', 'cycle', 'seconds']) {
      expect(() => compileFxSource(`osc(() => m.${k}).out()`)).not.toThrow();
    }
  });
  it('make an argument dynamic without () =>, like any context read', () => {
    expect(compileFxSource('osc(10 + m.kick * 20).out()').bindings).toHaveLength(1);
  });
  it('reject unknown members', () => {
    expect(() => compileFxSource('osc(() => m.loudness).out()')).toThrow(/m\.loudness.*energy, bass/);
  });
});

describe('unknown names', () => {
  it('a bare music name is just an unknown name', () => {
    expect(() => compileFxSource('osc(() => kick).out()')).toThrow(/Unknown name "kick"/);
    expect(() => compileFxSource('scene(osc(), 8 * cycle)')).toThrow(FxParseError);
    expect(() => compileFxSource('osc(() => songTime).out()')).toThrow(/Unknown name "songTime"/);
  });
  it('an unknown name lists what a script can read', () => {
    expect(() => compileFxSource('osc(() => level).out()')).toThrow(/Unknown name "level".*time, music\.\* \/ m\.\*/);
  });
  it('host apps can add bare names', () => {
    expect(read('level * 2', { level: 0.5 }, ['level'])).toBe(1);
  });
  it('visual.* / v.* read the playing scene', () => {
    const c = { time: 2, sceneProgress: 0.5, sceneTime: 3, sceneDuration: 6 };
    expect(read('time + v.progress', c)).toBe(2.5);
    expect(read('visual.elapsed / v.duration', c)).toBe(0.5);
    expect(() => compileFxSource('osc(() => v.index).out()')).toThrow(/Unknown v\.index; v\.\* has progress, elapsed, duration/);
    expect(() => compileFxSource('osc(() => sceneProgress).out()')).toThrow(/Unknown name "sceneProgress"/);
  });
  it('an arrow function argument may take the frame context, as in the JS builder', () => {
    const live = compileFxSource('osc((ctx) => ctx.kick * 2).out()');
    const out: number[] = [];
    live.apply({ set: (_k, v) => out.push(v as number) }, { time: 0, kick: 0.25 });
    expect(out[0]).toBe(0.5);
  });
});

describe('speed = ...', () => {
  it('is optional: no speed means the host runs time at rate 1', () => {
    expect(compileFxSource('osc().out()').speed).toBeUndefined();
  });
  it('compiles to a rate the host integrates time with: a function of the frame', () => {
    const live = compileFxSource('speed = () => 0.7 + m.energy * 1.1 + m.kick * 0.65\nosc().out()');
    expect(live.speed!({ time: 0, energy: 1, kick: 0 })).toBeCloseTo(1.8);
  });
  it('runs once like any statement, so a per-frame read needs () =>', () => {
    expect(() => compileFxSource('speed = 0.7 + m.energy\nosc().out()')).toThrow(/speed = \(\) => \.\.\./);
    expect(() => compileFxSource('speed = "fast"\nosc().out()')).toThrow(/number or a function/);
  });
  it('takes a constant, a semicolon, and is carried by arranged scripts', () => {
    expect(compileFxSource('speed = 0.5; osc().out()').speed!({ time: 0 })).toBe(0.5);
    const live = compileFxSource('speed = 2\nstitch(scene(osc(), 2), scene(src(), 2)).out()');
    expect(live.arrangement).toBeDefined();
    expect(live.speed!({ time: 0 })).toBe(2);
  });
  it('the last assignment wins', () => {
    expect(compileFxSource('speed = 1\nspeed = 3\nosc().out()').speed!({ time: 0 })).toBe(3);
  });
  it('goes before the chain and is not readable in expressions', () => {
    expect(() => compileFxSource('osc().out()\nspeed = 2')).toThrow(/before the chain's \.out\(\)/);
    expect(() => compileFxSource('osc(() => speed).out()')).toThrow(/speed = \.\.\./);
  });
});

describe('scale follows Hydra: scale(amount, xMult, yMult, offsetX, offsetY)', () => {
  it('emits the five-parameter function on both backends', () => {
    const { glsl, wgsl } = compileFxSource('src().scale(2, 1, 0.5, 0.25, 0.75).out()').passList.passes[0];
    expect(glsl).toMatch(/fx_prim_scale\(vec2 \w+, float \w+, float \w+, float \w+, float \w+, float \w+\)/);
    expect(wgsl).toMatch(/fn fx_prim_scale\(/);
  });
});
