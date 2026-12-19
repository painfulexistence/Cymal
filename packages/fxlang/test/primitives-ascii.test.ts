import { describe, expect, it } from 'vitest';
import {
  compileFx,
  compileFxSource,
  createChain,
  fx,
  fxParam,
  FxPrimitiveRegistry,
  type FxArg,
} from '../src/compiler';
import { registerBuiltinPrimitives } from '../src/primitives';
import type { FxPrimitiveDef } from '../src/types';

function makeRegistry() {
  const reg = new FxPrimitiveRegistry();
  registerBuiltinPrimitives(reg);
  return reg;
}

describe('structural params on multipass primitives', () => {
  // A multipass primitive whose `n` sets something fixed at compile time (a target's scale, say).
  const mpTest: FxPrimitiveDef = {
    name: 'mpTest',
    tier: 'multipass',
    category: 'color',
    params: [{ name: 'n', type: 'f32', default: 2, structural: true }],
    expand: (ctx) => ({
      targets: { [`${ctx.prefix}_out`]: { format: 'rgba8', scale: 1 / Number(ctx.params.n) } },
      passes: [
        {
          key: 'mpTest',
          glsl: 'vec4 fx_main(vec2 uv) { return fx_sample_input(uv); }',
          resources: { params: [], textures: [] },
          inputs: { fx_input: ctx.inputTarget },
          output: `${ctx.prefix}_out`,
        },
      ],
      result: `${ctx.prefix}_out`,
    }),
    provenance: 'original',
  };
  const chain = (arg: FxArg) => createChain({ primitive: 'mpTest', upstream: fx.src().node, args: [arg] });
  const registry = () => {
    const reg = makeRegistry();
    reg.register(mpTest);
    return reg;
  };

  it('accepts a constant', () => {
    expect(() => compileFx(chain(4), { registry: registry() })).not.toThrow();
  });

  it('rejects an fxParam()', () => {
    expect(() => compileFx(chain(fxParam('n', 2)), { registry: registry() })).toThrow(
      /Structural parameter "n" on "mpTest" cannot be a dynamic fxParam\(\)/,
    );
  });

  it('rejects a per-frame function', () => {
    expect(() => compileFx(chain(() => 3), { registry: registry() })).toThrow(
      /Structural parameter "n" on "mpTest" cannot be a dynamic function/,
    );
  });
});

describe('ascii', () => {
  const compile = (src: string) => compileFxSource(src, { registry: makeRegistry() });
  const pickTarget = (src: string) => {
    const { targets } = compile(src).passList;
    const name = Object.keys(targets).find((t) => t.endsWith('_pick'));
    return name ? targets[name] : undefined;
  };

  it('adds an edge, a pick and a draw pass on both backends', () => {
    const plain = compile('osc(10).out()').passList;
    const list = compile('osc(10).ascii().out()').passList;
    expect(list.passes).toHaveLength(plain.passes.length + 3);
    const [edge, pick, draw] = list.passes.slice(-3);
    for (const [pass, fn] of [[edge, 'asciiEdge'], [pick, 'asciiPick'], [draw, 'asciiDraw']] as const) {
      expect(pass.glsl).toContain(`fx_prim_${fn}(`);
      expect(pass.wgsl).toContain(`fn fx_prim_${fn}(`);
    }
    // the pick pass reads the edge pass, the draw pass reads the image and the pick pass
    expect(pick.inputs.fx_input).toBe(edge.output);
    expect(draw.inputs.fx_input).toBe(edge.inputs.fx_input);
    expect(draw.inputs.pick).toBe(pick.output);
    expect(draw.output).toBe('screen');
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
  });

  it('defines the glyph table before the kernels that call it', () => {
    const [, pick, draw] = compile('osc(10).ascii().out()').passList.passes.slice(-3);
    for (const pass of [pick, draw]) {
      for (const code of [pass.glsl, pass.wgsl!]) {
        const def = code.search(/(float|fn) fx_prim_asciiGlyph\(/);
        expect(def).toBeGreaterThan(-1);
        expect(def).toBeLessThan(code.search(/(vec4|fn) fx_prim_ascii(Pick|Draw)\(/));
      }
    }
  });

  // `cell` is the character height; cells are half as wide by default. Two texels per cell width: the
  // draw pass reads a cell's glyph with a filtered lookup at the cell centre, which only returns the
  // exact index if every texel it touches belongs to that cell.
  it('sizes the pick target two texels per cell width', () => {
    expect(pickTarget('osc(10).ascii().out()')).toEqual({ format: 'rgba8', scale: 2 / 8, feedback: true });
    expect(pickTarget('osc(10).ascii(24).out()')).toEqual({ format: 'rgba8', scale: 2 / 12, feedback: true });
  });

  // stability: the pick pass reads its own previous frame, so a cell keeps its glyph (and its tone
  // level) unless a new one wins by a margin. 0 is the old behaviour; it is a uniform, so it can move.
  // What shows through a transparent paper or ink is the cell's colour block, not the image's pixels.
  it('draws over each cell\'s colour block, averaged around the cell centre', () => {
    const draw = compileFxSource('osc(10).ascii().out()', { registry: makeRegistry() }).passList.passes.at(-1)!;
    expect(draw.glsl.match(/fx_sample\(fx_input, c[^)]*\)/g)).toHaveLength(4);
    expect(draw.glsl).not.toContain('fx_sample(fx_input, uv)');
    expect(draw.wgsl!.match(/fx_sample_input\(c[^)]*\)/g)).toHaveLength(4);
  });

  it('reads the previous pick frame and binds stability as a uniform', () => {
    for (const src of ['osc(10).ascii({ stability: 0.5 }).out()', 'osc(10).ascii({ font: true, stability: 0.5 }).out()']) {
      const pick = compileFxSource(src, { registry: makeRegistry() }).passList.passes.at(-2)!;
      expect(pick.inputs.prev).toBe(`$prev:${pick.output}`);
      expect(pick.resources.textures).toContain('prev');
      expect(pick.resources.params.find((p) => p.name.endsWith('stability'))?.default).toBe(0.5);
      expect(pick.glsl).toMatch(/fx_prim_ascii(Font)?Pick\([^;]*fx_sample\(prev, uv\)/);
      expect(pick.wgsl).toContain('fx_sample_prev(uv)');
    }
    const live = compileFxSource('osc(10).ascii({ stability: () => 0.3 }).out()', { registry: makeRegistry() });
    expect(live.passList.passes.at(-2)!.resources.params.some((p) => p.name.endsWith('stability'))).toBe(true);
  });

  it('takes the cell shape from aspect (width / height)', () => {
    const square = 'osc(10).ascii(16, 0.1, 1, [0, 0, 0, 1], [1, 1, 1, 1], 1, 1).out()';
    expect(pickTarget(square)?.scale).toBe(2 / 16);
    const draw = compile(square).passList.passes.at(-1)!;
    expect(draw.glsl).toContain('fx_prim_asciiCellUv(uv, 16.0, 1.0)');
    expect(compile('osc(10).ascii().out()').passList.passes.at(-1)!.glsl).toContain('fx_prim_asciiCellUv(uv, 8.0, 0.5)');
    expect(() => compile('osc(10).ascii(16, 0.1, 1, [0, 0, 0, 1], [1, 1, 1, 1], 1, () => 0.5 + m.kick).out()')).toThrow(
      /Structural parameter "aspect" on "ascii"/,
    );
  });

  it('keeps cells whole pixels, at least 8 tall and 4 wide', () => {
    expect(pickTarget('osc(10).ascii(2.4).out()')?.scale).toBe(2 / 4);
    expect(pickTarget('osc(10).ascii(19.6).out()')?.scale).toBe(2 / 10);
    // 20 tall at aspect 0.1 would be 2 wide: the width stops at 4, the aspect follows
    const narrow = compile('osc(10).ascii(20, 0.1, 1, [0, 0, 0, 1], [1, 1, 1, 1], 1, 0.1).out()').passList;
    expect(narrow.passes.at(-1)!.glsl).toContain('fx_prim_asciiCellUv(uv, 5.0, 0.25)');
  });

  it('caps the cell size, so a huge value still compiles to valid shaders', () => {
    expect(pickTarget('osc(10).ascii(500).out()')?.scale).toBe(2 / 48);
    const draw = compile('osc(10).ascii(1e21).out()').passList.passes.at(-1)!;
    expect(draw.glsl).toContain('fx_prim_asciiCellUv(uv, 48.0, 0.5)');
  });

  it('lets the tone fill follow the music', () => {
    const live = compile('osc(10).ascii(16, 0.1, 1, [0, 0, 0, 1], [1, 1, 1, 1], () => m.energy).out()');
    expect(live.bindings).toHaveLength(1);
    const pick = live.passList.passes.at(-2)!;
    expect(pick.resources.params.map((p) => p.name)).toContain(live.bindings[0].name);
  });

  it('compiles a different shader for a different cell size', () => {
    const key = (src: string) => compile(src).passList.passes.at(-1)!.key;
    expect(key('osc(10).ascii(8).out()')).not.toBe(key('osc(10).ascii(16).out()'));
  });

  it('rejects a cell size that changes per frame', () => {
    expect(() => compile('osc(10).ascii(() => 8 + m.kick).out()')).toThrow(/Structural parameter "cell" on "ascii"/);
  });

  it('lets the threshold follow the music', () => {
    const live = compile('osc(10).ascii(16, () => 0.3 - m.kick * 0.1).out()');
    expect(live.bindings).toHaveLength(1);
    const pick = live.passList.passes.at(-2)!;
    expect(pick.resources.params.map((p) => p.name)).toContain(live.bindings[0].name);
  });

  it('takes ink and paper colours', () => {
    const draw = compile('osc(10).ascii(12, 0.25, 1, [1, 0, 0, 1], [0, 0, 0, 0]).out()').passList.passes.at(-1)!;
    const defaults = draw.resources.params.map((p) => p.default);
    expect(defaults).toContainEqual([1, 0, 0, 1]);
    expect(defaults).toContainEqual([0, 0, 0, 0]);
  });
});

describe('ascii with a font atlas', () => {
  const compile = (src: string) => compileFxSource(src, { registry: makeRegistry() });

  it('reads the atlas as an external texture in the pick and draw passes', () => {
    const [edge, pick, draw] = compile("osc(10).ascii({ font: 'aa' }).out()").passList.passes.slice(-3);
    expect(edge.glsl).toContain('fx_prim_asciiEdge(');
    for (const [pass, fn] of [[pick, 'asciiFontPick'], [draw, 'asciiFontDraw']] as const) {
      expect(pass.glsl).toContain(`fx_prim_${fn}(`);
      expect(pass.wgsl).toContain(`fn fx_prim_${fn}(`);
      expect(pass.resources.textures).toContain('font');
      expect(pass.inputs.font).toBe('$tex:aa');
      // the kernels read the atlas through a function the pass defines before them
      for (const code of [pass.glsl, pass.wgsl!]) {
        const def = code.search(/(vec4|fn) fx_asciiFont_tex\(/);
        expect(def).toBeGreaterThan(-1);
        expect(def).toBeLessThan(code.search(/(vec4|fn) fx_prim_asciiFont(Pick|Draw)\(/));
      }
    }
    expect(draw.inputs.pick).toBe(pick.output);
  });

  it('takes the font as the last positional argument too', () => {
    const draw = compile("osc(10).ascii(16, 0.1, 1, [0, 0, 0, 1], [1, 1, 1, 1], 1, 0.5, 0, 'aa').out()").passList.passes.at(-1)!;
    expect(draw.inputs.font).toBe('$tex:aa');
  });

  it('font: true is the built-in font, which the runtime loads by itself', () => {
    const [, pick, draw] = compile('osc(10).ascii({ font: true }).out()').passList.passes.slice(-3);
    expect(pick.inputs.font).toBe('$tex:fx_ascii_font');
    expect(draw.inputs.font).toBe('$tex:fx_ascii_font');
    expect(draw.glsl).toContain('fx_prim_asciiFontDraw(');
    const positional = compile('osc(10).ascii(16, 0.3, 1, [0, 0, 0, 1], [1, 1, 1, 1], 1, 0.5, 0, true).out()');
    expect(positional.passList.passes.at(-1)!.inputs.font).toBe('$tex:fx_ascii_font');
  });

  // `.ascii(12, { font: true })`: the natural way to write it. It used to put the object in the
  // threshold slot, which drew every faint edge in stroke glyphs, whatever `font` said.
  it('takes options after positional arguments', () => {
    const list = compile('osc(10).ascii(12, { font: true }).out()').passList;
    const [, pick, draw] = list.passes.slice(-3);
    expect(draw.inputs.font).toBe('$tex:fx_ascii_font');
    expect(draw.glsl).toContain('fx_prim_asciiCellUv(uv, 6.0, 0.5)');
    expect(pick.resources.params.find((p) => p.name.endsWith('threshold'))?.default).toBe(0.3);
    const tuned = compile('osc(10).ascii(12, 0.2, { tone: 0 }).out()').passList.passes.at(-2)!;
    expect(tuned.resources.params.map((p) => p.default)).toEqual([0.2, 0, 0]);
  });

  it('rejects an option given twice, and an options object that is not last', () => {
    expect(() => compile('osc(10).ascii(12, { cell: 16 }).out()')).toThrow(/"cell" .* given twice/);
    expect(() => compile('osc(10).ascii({ font: true }, 12).out()')).toThrow(/options .* last/);
  });

  it('font: false is the stroke glyphs', () => {
    const draw = compile('osc(10).ascii({ font: false }).out()').passList.passes.at(-1)!;
    expect(draw.resources.textures).toEqual(['pick']);
  });

  it('keeps the stroke glyphs without a font', () => {
    const draw = compile('osc(10).ascii().out()').passList.passes.at(-1)!;
    expect(draw.resources.textures).toEqual(['pick']);
  });

  it('compiles a different shader with and without a font', () => {
    const key = (src: string) => compile(src).passList.passes.at(-1)!.key;
    expect(key("osc(10).ascii({ font: 'aa' }).out()")).not.toBe(key('osc(10).ascii().out()'));
  });

  it('rejects a texture name that is not an identifier', () => {
    expect(() => compile("osc(10).ascii({ font: 'my font' }).out()")).toThrow(/Texture "font" on "ascii"/);
    expect(() => compile('osc(10).ascii({ font: 3 }).out()')).toThrow(/Texture "font" on "ascii"/);
  });
});
