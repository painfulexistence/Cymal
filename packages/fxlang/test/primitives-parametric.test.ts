import { describe, expect, it } from 'vitest';
import { BUILTIN_PRIMITIVES, compileFxSource } from '../src';

/**
 * Literals of the looks that were once monolithic `.slang` shaders and have since been decomposed
 * into parametric primitives; none may survive in a primitive.
 *
 * The names here are the ones those shaders were decomposed *under*, so the list keeps dead names
 * (`pastel`, and `summertime`, which is what `hillshade` was then called) rather than tracking what
 * the presets are called today. `hillshade` is listed too, since that is the name a new leak would
 * now carry.
 */
const PRESET_RESIDUE = [
  /timeTravel|donut|pastel|summertime|hillshade|love.?exposure/i,
  /0\.420,\s*0\.696|0\.288,\s*0\.303|0\.746,\s*0\.815/, // palette `a` vectors
  /0\.835/, // the cyan sky
  /fx_time \* 0\.18|fx_time \* 0\.03|2\.47/, // hard-coded camera bob, sky scroll, heartbeat rate
];

const emitted = (src: string) => {
  const { glsl, wgsl } = compileFxSource(src).passList.passes[0];
  return `${glsl}\n${wgsl}`;
};

describe('no preset residue in primitives', () => {
  it('has no preset-named primitive or param', () => {
    expect(BUILTIN_PRIMITIVES.find((d) => d.name === 'cosinePalette')).toBeUndefined();
    for (const def of BUILTIN_PRIMITIVES) {
      for (const p of def.params) {
        for (const v of p.enumValues ?? []) expect(v).not.toMatch(PRESET_RESIDUE[0]);
      }
    }
  });

  it('has no preset literals in any shader, including the march bridges', () => {
    const sources = BUILTIN_PRIMITIVES.map((d) => `${d.name}\n${d.glsl}\n${d.wgsl ?? ''}`);
    sources.push(emitted('torusSdf().march().out()'), emitted('fbm(5).heightMarch().out()'));
    for (const text of sources) for (const re of PRESET_RESIDUE) expect(text).not.toMatch(re);
  });

  it('moves .heightMarch() only through its params', () => {
    const text = emitted('fbm(5).heightMarch().out()');
    const uses = [...text.matchAll(/fx_time \* (\w+)/g)].map((m) => m[1].replace(/_\d+$/, ""));
    expect(uses.length).toBeGreaterThan(0);
    expect(new Set(uses)).toEqual(new Set(['speed', 'bobRate', 'skySpeed']));
  });
});

describe('palette', () => {
  it('maps a Color2D by luminance and an SField2D by value, through separate Slang functions', () => {
    const color = emitted('osc(10).palette([0.5, 0.5, 0.5, 1], [0.5, 0.5, 0.5, 1], [1, 1, 1, 1], [0, 0.1, 0.2, 1], 0.8).out()');
    expect(color).toContain('fx_prim_palette(fx_prim_osc(');
    const scalar = emitted('vnoise(4).palette([0.2, 0.2, 0.2, 1]).out()');
    expect(scalar).toContain('fx_prim_paletteScalar(fx_prim_vnoise(');
    expect(scalar).toContain('fn fx_prim_paletteScalar(');
  });

  it('carries no time drift', () => {
    expect(emitted('osc(10).palette().out()')).not.toMatch(/fx_prim_palette[^}]*fx_time/);
  });
});

describe('.march() colour and light params', () => {
  it('passes every colour, light and material param as a uniform (only maxSteps is structural)', () => {
    const live = compileFxSource('torusSdf().march({ paletteGain: 0.5, lightPos: [0, 2, 10, 0], material1: [1, 0, 0, 1], depthShade: 1 }).out()');
    expect(live.passList.passes[0].glsl).toMatch(/fx_sphere_march_0\(uv, 96\.0(, p_0_\d+){18}\)/);
  });
});

describe('twist / swirl', () => {
  it('twists about the chosen axis (structural)', () => {
    const x = emitted("torusSdf().twist(1, 'x').march().out()");
    const z = emitted("torusSdf().twist(1, 'z').march().out()");
    expect(x).toMatch(/fx_prim_twist\(p, p_\d+_\d+, 0\.0\)/);
    expect(z).toMatch(/fx_prim_twist\(p, p_\d+_\d+, 2\.0\)/);
  });

  it('swirl is the radial rotation', () => {
    const text = emitted('boxFrameSdf().repeat().swirl(0.22).march().out()');
    expect(text).toContain('vec3 fx_prim_swirl(vec3');
    expect(text).toContain('fn fx_prim_swirl(');
    expect(text).toMatch(/length\(p_0\) \* amount_0/);
  });
});

describe('heartbeat', () => {
  it('takes its rate, gain and lift as params', () => {
    const text = emitted('osc(10).heartbeat(0.6, 2.47, 1.5, 0.1).out()');
    expect(text).toMatch(/fx_prim_heartbeat\(fx_prim_osc\([^;]*(, p_\d+_\d+){4}\)/);
  });
});
