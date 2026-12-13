// One snippet, one scope: music (a stand-in for Strudel's scope) and visuals side by side.
import { describe, expect, it } from 'vitest';
import { compileFxLive, FxParseError, runSnippet } from '../src';

/** A tiny pattern stand-in: records how it was built. */
class Pat {
  constructor(readonly desc: string) {}
  gain(g: unknown) {
    return new Pat(`${this.desc}.gain(${String(g)})`);
  }
  mask(m: unknown) {
    return new Pat(`${this.desc}.mask(${m instanceof Pat ? m.desc : String(m)})`);
  }
  color(c: unknown) {
    return new Pat(`${this.desc}.color(${JSON.stringify(c)})`);
  }
}
let cps = 0;
const music = {
  names: ['note', 's', 'stack', 'arrange', 'setcps'],
  values: [
    (x: string) => new Pat(`note(${x})`),
    (x: string) => new Pat(`s(${x})`),
    (...ps: Pat[]) => new Pat(`stack(${ps.map((p) => p.desc).join(',')})`),
    (...parts: [number, Pat][]) => new Pat(`arrange(${parts.map(([n, p]) => `${n}:${p.desc}`).join(',')})`),
    (v: number) => (cps = v),
  ],
};
const run = (src: string) => runSnippet(src, { music });
const descs = (ms: readonly unknown[]) => ms.map((p) => (p as Pat).desc);

describe('runSnippet', () => {
  it('runs music and visuals in one scope, sharing constants', () => {
    const r = run(`
      setcps(0.5)
      const base = 6;
      note("c e g").gain(0.8)
      osc(base).kaleid(base).out()
    `);
    expect(cps).toBe(0.5);
    expect(descs(r.music)).toEqual(['note(c e g).gain(0.8)']);
    expect(r.visual?.chain.node.primitive).toBe('kaleid');
  });

  it('collects $: and $name: tracks in order', () => {
    const r = run(`
      $: note("c")
      $bass: s("bd").gain(1)
      osc(10).out()
    `);
    expect(descs(r.music)).toEqual(['note(c)', 's(bd).gain(1)']);
  });

  it('leaves music method calls alone, even ones named like visual primitives', () => {
    const r = run(`
      const drums = s("bd sd");
      drums.mask(note("1 0")).color({ a: [1, [2]] })
      shape(4).color(1, 0, 0).out()
    `);
    expect(descs(r.music)).toEqual(['s(bd sd).mask(note(1 0)).color({"a":[1,[2]]})']);
    expect(r.visual?.chain.node.primitive).toBe('color');
  });

  it('takes arrange() with music parts and keeps visual args live', () => {
    const intro = 'note("c")';
    const r = run(`
      const intro = ${intro};
      arrange([4, intro], [8, s("hh")])
      osc(() => m.kick * 10).scale(1 + m.bass).out()
    `);
    expect(descs(r.music)).toEqual(['arrange(4:note(c),8:s(hh))']);
    const live = compileFxLive(r.visual!.chain);
    expect(live.bindings).toHaveLength(2);
  });

  it('visual helpers and speed work as in a visual-only script', () => {
    const r = run(`
      speed = () => 0.5 + m.energy
      const ring = (n) => shape(n, 0.3, 1);
      note("c")
      osc(8).mask(ring(5)).out()
    `);
    expect(r.visual?.speed?.({ time: 0, energy: 0.5 })).toBe(1);
    expect(r.visual?.chain.node.primitive).toBe('mask');
  });

  it('a snippet may be music only or visual only', () => {
    expect(run('note("c")').visual).toBeNull();
    expect(run('osc(3).out()').music).toEqual([]);
  });

  it('per-frame values stay out of music: m.kick in a pattern is an error with a position', () => {
    try {
      run('note("c")\n  .gain(m.kick)');
      throw new Error('did not throw');
    } catch (err) {
      expect(err).toBeInstanceOf(FxParseError);
      expect((err as FxParseError).line).toBe(2);
    }
  });

  it('unknown names are still reported', () => {
    expect(() => run('osc(level).out()')).toThrow(/Unknown name "level"/);
  });
});

describe('runSnippet: music details', () => {
  it('calls inside a music call are music (a callback in .sometimes, an object argument)', () => {
    const calls: unknown[] = [];
    const scope = {
      names: ['note'],
      values: [
        () => ({
          sometimes: (f: (p: unknown) => unknown) => f({ fast: (n: unknown) => (calls.push(n), 'fast') }),
          adsr: (o: unknown) => (calls.push(o), 'adsr'),
        }),
      ],
    };
    runSnippet('note("c").sometimes(x => x.fast(2))', { music: scope });
    runSnippet('note("c").adsr({ a: [0.1, [0.2]] })', { music: scope });
    expect(calls).toEqual([2, { a: [0.1, [0.2]] }]);
  });

  it('a top-level return is an error that says to remove it', () => {
    expect(() => runSnippet('const a = note("c");\nreturn a.gain(0.5)', { music })).toThrow(
      /^Line 2, col 1: `return` is not needed at the top level: remove it/,
    );
    const r = runSnippet('const a = note("c");\na.gain(0.5)', { music });
    expect(descs(r.music)).toEqual(['note(c).gain(0.5)']);
  });
});

describe('runSnippet: unknown functions', () => {
  it('a call that is neither music nor a visual primitive is an error at its position', () => {
    // strudel.cc's samples() is not in this app's music scope; it used to become a visual silently.
    expect(() => runSnippet('samples("github:x/y")\ns("bd")', { music })).toThrow(
      /^Line 1, col 1: Unknown function "samples"/,
    );
    expect(() => runSnippet('note("c")\noscc(10).out()', { music })).toThrow(/^Line 2, col 1: Unknown function "oscc"/);
  });

  it('visual primitives, stitch and scene, and declared helpers still resolve', () => {
    const r = runSnippet('const glow = () => osc(10)\nnote("c")\nstitch(scene(glow(), 2)).out()', { music });
    expect(r.visual).not.toBeNull();
  });
});

describe('runSnippet: values decide, not syntax', () => {
  const runN = (src: string) =>
    runSnippet(src, { music: { names: [...music.names, 'n'], values: [...music.values, (x: string) => new Pat(`n(${x})`)] } });
  const live = (src: string, ctx: Record<string, number>) => {
    const r = run(src);
    const compiled = compileFxLive(r.visual!.chain);
    const out: unknown[] = [];
    compiled.apply({ set: (_k, v) => out.push(v) }, { time: 0, ...ctx });
    return { compiled, out };
  };

  it('a helper that returns music is music', () => {
    expect(descs(run('const mel = () => note("c e g")\nmel().gain(2)').music)).toEqual(['note(c e g).gain(2)']);
  });

  it('a helper that returns a chain is visual, with or without .out()', () => {
    expect(run('const ring = (r) => shape(64, r)\nring(0.3)').visual?.chain.node.primitive).toBe('shape');
  });

  it('a per-frame read inside a helper stays live', () => {
    const { compiled, out } = live('const pulse = () => 1 + m.kick\nosc(10).scale(pulse()).out()', { kick: 0.4 });
    expect(compiled.bindings).toHaveLength(1);
    expect(out[0]).toBeCloseTo(1.4);
  });

  it('a constant computed through helpers and loops is built once', () => {
    const { compiled } = live('let k = 0\nfor (const x of [1, 2, 3]) k += x\nosc(k).kaleid(Math.max(3, k)).out()', {});
    expect(compiled.bindings).toHaveLength(0);
  });

  it('a value that is not music (a number, undefined) is not the music', () => {
    const r = run('const parts = []\nparts.push(note("c"))\nparts.length\nstack(...parts)');
    expect(descs(r.music)).toEqual(['stack(note(c))']);
  });

  it('a script may declare a name the music scope provides', () => {
    const r = runN('const n = 6\nnote("c").gain(n)\nosc(10).kaleid(n).out()');
    expect(descs(r.music)).toEqual(['note(c).gain(6)']);
  });

  it('a chain cannot depend on a per-frame value: it is built once', () => {
    expect(() => run('osc(10).add(m.kick > 0.5 ? shape(3) : shape(4)).out()')).toThrow(/builds a chain/);
  });

  it('reading a per-frame value while the program runs is an error at its line', () => {
    for (const src of ['const k = m.kick\nosc(k).out()', 'note("c")\nconst t = time * 2']) {
      try {
        run(src);
        throw new Error('did not throw');
      } catch (err) {
        expect(err).toBeInstanceOf(FxParseError);
        expect((err as Error).message).toMatch(/changes every frame/);
      }
    }
    try {
      run('osc(3).out()\nconst k = 1 + m.kick');
    } catch (err) {
      expect((err as FxParseError).line).toBe(2);
      expect((err as FxParseError).column).toBe(17); // the `kick` of `m.kick`
    }
  });

  it('other run-time errors point at the script too', () => {
    try {
      run('const a = 1\nnote("c").nope(a)');
      throw new Error('did not throw');
    } catch (err) {
      expect(err).toBeInstanceOf(FxParseError);
      expect((err as FxParseError).line).toBe(2);
      expect((err as Error).message).toMatch(/\.nope is not a function/);
    }
  });
});
