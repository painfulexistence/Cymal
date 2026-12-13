// A script is one JavaScript program: `const`, functions, loops and helpers work, and an argument
// that reads a per-frame value stays live.
import { describe, expect, it } from 'vitest';
import { compileFxSource, FxParseError, parseFxProgram } from '../src';

const bindings = (src: string, ctx: Record<string, number>, globals?: string[]) => {
  const live = compileFxSource(src, { globals });
  const out: Record<string, unknown> = {};
  live.apply({ set: (k, v) => (out[k] = v) }, { time: 0, ...ctx });
  return { live, values: Object.values(out) };
};

describe('scripts are JS', () => {
  it('runs const, helper functions and loops', () => {
    const src = `
      const base = 10;
      const wobble = (x) => Math.sin(x) * 2;
      let chain = osc(base);
      for (let i = 0; i < 3; i++) chain = chain.kaleid(4 + i);
      chain.scale(wobble(1)).out()
    `;
    const live = compileFxSource(src);
    expect(live.passList.passes).toHaveLength(1);
    expect(live.passList.passes[0].glsl).toContain('fx_prim_kaleid(');
  });

  it('builds a chain through a local variable, and a function that returns one', () => {
    const live = compileFxSource(`
      const ring = (n) => shape(n, 0.3, 1);
      const base = osc(8, 0.1, 1);
      base.mask(ring(5)).kaleid(m.kick > 0.5 ? 8 : 6).out()
    `);
    expect(live.bindings).toHaveLength(1);
    expect(live.passList.passes[0].glsl).toContain('fx_prim_mask(');
  });

  it('keeps an argument that reads a per-frame value live, through a helper', () => {
    const { live, values } = bindings(
      `
      const wob = (k) => 1 + k * 0.5;
      src().scale(wob(m.kick)).out()
    `,
      { kick: 0.4 },
    );
    expect(live.bindings).toHaveLength(1);
    expect(values[0]).toBeCloseTo(1.2, 6);
  });

  it('turns comparisons into 1 / 0 and ternaries into values', () => {
    const { values } = bindings('osc(() => (m.kick > 0.5) * 20 + 5).out()', { kick: 0.9 });
    expect(values[0]).toBe(25);
  });

  it('reads host globals and time inside nested expressions', () => {
    const { values } = bindings('osc(Math.max(0, level * 4 - time)).out()', { level: 0.5, time: 1 }, ['level']);
    expect(values[0]).toBe(1);
  });

  it('wraps an array that reads a value, and leaves a static one alone', () => {
    const live = compileFxSource('src().color([1, 0.5, 0.25, 1]).kaleid(() => [m.kick + 3]).out()');
    expect(live.bindings).toHaveLength(1);
  });

  it('takes option objects with per-key live values, and shorthand names', () => {
    const live = compileFxSource(`
      const steps = 40;
      fbm3(4).volumeMarch({ steps, density: 3 + m.bass * 4 }).out()
    `);
    expect(live.bindings).toHaveLength(1);
  });

  it('takes scene tuples with live seconds', () => {
    const live = compileFxSource(`
      stitch(
        scene(osc(10), 8 * m.cycle, { fadeIn: [2 * m.cycle, [1, 1, 1, 0.5]] }),
        scene(src(), 4 * m.cycle),
      ).out()
    `);
    expect(live.arrangement?.scenes).toHaveLength(2);
  });
});

describe('.out() and the result of the script', () => {
  it('the chain passed to .out() is the visual', () => {
    const { chain } = parseFxProgram('const a = osc(3); const b = shape(4); a.out(); b.out()');
    expect(chain.node.primitive).toBe('shape');
  });

  it('without .out(), the last expression is the chain', () => {
    expect(parseFxProgram('osc(3)').chain.node.primitive).toBe('osc');
  });

  it('a script with no chain says so', () => {
    expect(() => parseFxProgram('const a = osc(3);')).toThrow(/makes no chain/);
  });
});

describe('errors keep their positions', () => {
  const at = (src: string): FxParseError => {
    try {
      compileFxSource(src);
    } catch (err) {
      if (err instanceof FxParseError) return err;
      throw err;
    }
    throw new Error('did not throw');
  };

  it('reports a syntax error at its line and column', () => {
    const err = at('osc(13)\n  .kaleid(@)');
    expect(err.line).toBe(2);
    expect(err.column).toBe(11);
  });

  it('reports an unknown name where it is used', () => {
    const err = at('const a = 1;\nosc(() => level)');
    expect(err.line).toBe(2);
    expect(err.message).toMatch(/Unknown name "level"/);
  });

  it('refuses a per-frame read outside an argument', () => {
    const err = at('const k = m.kick;\nosc(k).out()');
    expect(err.message).toMatch(/"m\.kick" changes every frame/);
    expect(err.line).toBe(1);
  });

  it('rejects computed namespace reads and bad members', () => {
    expect(() => compileFxSource("osc(m['kick']).out()")).toThrow(FxParseError);
    expect(() => compileFxSource('osc(m.loudness).out()')).toThrow(/Unknown m\.loudness/);
  });

  it('a local named like a namespace is just a local', () => {
    const live = compileFxSource('const m = { kick: 3 }; osc(m.kick).out()');
    expect(live.bindings).toHaveLength(0);
  });
});
