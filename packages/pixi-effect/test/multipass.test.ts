import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { RenderTexture, Texture, type FilterSystem, type RenderSurface } from 'pixi.js';
import {
  bloomPrimitive,
  compileFx,
  compileFxStack,
  createChain,
  feedbackPrimitive,
  fx,
  fxParam,
  FxPrimitiveRegistry,
  registerBuiltinPrimitives,
} from '@cymal/fxlang';
import { FxFilter } from '../src/runtime/FxFilter';
import { FxParams } from '../src/runtime/FxParams';
import { buildGlslFragment } from '../src/runtime/glslPrelude';

let hadDocument = false;

beforeAll(() => {
  hadDocument = 'document' in globalThis;
  if (!hadDocument) {
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({
        getContext: () => null,
      }),
    };
  }
});

afterAll(() => {
  if (!hadDocument) {
    delete (globalThis as Record<string, unknown>).document;
  }
});

function makeRegistry() {
  const reg = new FxPrimitiveRegistry();
  registerBuiltinPrimitives(reg);
  return reg;
}

describe('@cymal/pixi-effect M5 multipass & feedback', () => {
  it('expands bloom() on bare fx.src() into 3 passes with half-res blur targets and direct screen composite', () => {
    const registry = makeRegistry();
    const list = compileFx(
      fx.src().bloom(fxParam('threshold', 0.65), fxParam('intensity', 0.75), fxParam('radius', 1.5)),
      { registry },
    );

    expect(list.version).toBe(1);
    expect(list.output).toBe('screen');
    expect(list.passes).toHaveLength(3);
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);

    // Half-res targets only (final composite retargeted directly to 'screen')
    expect(Object.keys(list.targets)).toEqual(['mp0_blur_h', 'mp0_blur_v']);
    expect(list.targets.mp0_blur_h).toEqual({ format: 'rgba8', scale: 0.5 });
    expect(list.targets.mp0_blur_v).toEqual({ format: 'rgba8', scale: 0.5 });

    // Pass 0: bright extract + H blur
    expect(list.passes[0].inputs).toEqual({ fx_input: '$source' });
    expect(list.passes[0].output).toBe('mp0_blur_h');
    expect(list.passes[0].resources.params.map((p) => p.name)).toEqual(['p_threshold', 'p_radius']);

    // Pass 1: V blur
    expect(list.passes[1].inputs).toEqual({ fx_input: 'mp0_blur_h' });
    expect(list.passes[1].output).toBe('mp0_blur_v');
    expect(list.passes[1].resources.params.map((p) => p.name)).toEqual(['p_radius']);

    // Pass 2: additive composite reading $source + mp0_blur_v via extra texture `bloom`
    expect(list.passes[2].inputs).toEqual({ fx_input: '$source', bloom: 'mp0_blur_v' });
    expect(list.passes[2].resources.textures).toEqual(['bloom']);
    expect(list.passes[2].resources.params.map((p) => p.name)).toEqual(['p_intensity']);
    expect(list.passes[2].output).toBe('screen');

    // Structural keys stay identical when only default values change
    const list2 = compileFx(
      fx.src().bloom(fxParam('threshold', 0.3), fxParam('intensity', 1.4), fxParam('radius', 3.0)),
      { registry },
    );
    expect(list.passes.map((p) => p.key)).toEqual(list2.passes.map((p) => p.key));

    // GLSL fragment assembly includes uTex_bloom, uTexMax_bloom, and fx_sample_bloom
    const compFrag = buildGlslFragment(list.passes[2]);
    expect(compFrag).toContain('#version 300 es');
    expect(compFrag).toContain('uniform sampler2D uTex_bloom;');
    expect(compFrag).toContain('uniform vec2 uTexMax_bloom;');
    expect(compFrag).toContain('vec4 fx_sample_bloom(vec2 uv)');
    expect(compFrag).toContain('uniform float p_intensity;');
  });

  it('expands feedback() with persistent feedback target, $prev:<target> input, and screen blit', () => {
    const registry = makeRegistry();
    const list = compileFx(
      fx.src().feedback(fxParam('decay', 0.86), fxParam('zoom', 1.012), fxParam('hueShift', 0.02)),
      { registry },
    );

    expect(list.passes).toHaveLength(2);
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);
    expect(list.targets).toEqual({
      mp0_fb: { format: 'rgba8', scale: 1, feedback: true },
    });

    // Pass 0 writes into persistent feedback target while reading $prev:mp0_fb
    expect(list.passes[0].inputs).toEqual({
      fx_input: '$source',
      prev: '$prev:mp0_fb',
    });
    expect(list.passes[0].resources.textures).toEqual(['prev']);
    expect(list.passes[0].resources.params.map((p) => p.name)).toEqual(['p_decay', 'p_zoom', 'p_hueShift']);
    expect(list.passes[0].output).toBe('mp0_fb');

    // Pass 1 blits persistent feedback target to screen
    expect(list.passes[1].inputs).toEqual({ fx_input: 'mp0_fb' });
    expect(list.passes[1].output).toBe('screen');

    const fbFrag = buildGlslFragment(list.passes[0]);
    expect(fbFrag).toContain('uniform sampler2D uTex_prev;');
    expect(fbFrag).toContain('uniform vec2 uTexMax_prev;');
    expect(fbFrag).toContain('vec4 fx_sample_prev(vec2 uv)');
    expect(fbFrag).toContain('uniform float p_decay;');
    expect(fbFrag).toContain('uniform float p_zoom;');
    expect(fbFrag).toContain('uniform float p_hueShift;');
  });

  it('compiles mixed chain fx.src().kaleid(6).bloom(...).hue(0.1) seamlessly', () => {
    const registry = makeRegistry();
    const list = compileFx(
      fx.src().kaleid(6).bloom(0.6, 0.8, 1.5).hue(0.1),
      { registry },
    );

    expect(list.passes).toHaveLength(5);
    expect(JSON.parse(JSON.stringify(list))).toEqual(list);

    // Pass 0: materialized upstream kaleid -> t_0
    expect(list.passes[0].inputs).toEqual({ fx_input: '$source' });
    expect(list.passes[0].output).toBe('t_0');
    expect(list.passes[0].glsl).toContain('fx_prim_kaleid(');

    // Pass 1..3: bloom subgraph reading t_0 and outputting mp0_out
    expect(list.passes[1].inputs).toEqual({ fx_input: 't_0' });
    expect(list.passes[1].output).toBe('mp0_blur_h');
    expect(list.passes[2].inputs).toEqual({ fx_input: 'mp0_blur_h' });
    expect(list.passes[2].output).toBe('mp0_blur_v');
    expect(list.passes[3].inputs).toEqual({ fx_input: 't_0', bloom: 'mp0_blur_v' });
    expect(list.passes[3].output).toBe('mp0_out');

    // Pass 4: downstream hue reading mp0_out -> screen
    expect(list.passes[4].inputs).toEqual({ fx_input: 'mp0_out' });
    expect(list.passes[4].output).toBe('screen');
    expect(list.passes[4].glsl).toContain('fx_prim_hue(');
  });

  it('feeds feedback() output directly into downstream pixel pass without redundant blit', () => {
    const registry = makeRegistry();
    const list = compileFx(fx.src().feedback(0.88, 1.01, 0.03).hue(0.15), { registry });

    expect(list.passes).toHaveLength(2);
    expect(list.targets.mp0_fb.feedback).toBe(true);
    expect(list.passes[0].output).toBe('mp0_fb');
    expect(list.passes[1].inputs).toEqual({ fx_input: 'mp0_fb' });
    expect(list.passes[1].output).toBe('screen');
    expect(list.passes[1].glsl).toContain('fx_prim_hue(');
  });

  it('supports chaining multiple multipass nodes with unique prefixes (bloom -> feedback and feedback -> bloom)', () => {
    const registry = makeRegistry();

    const bloomThenFb = compileFx(fx.src().bloom().feedback(), { registry });
    expect(JSON.parse(JSON.stringify(bloomThenFb))).toEqual(bloomThenFb);
    expect(bloomThenFb.passes).toHaveLength(5);
    expect(bloomThenFb.passes[3].inputs).toEqual({ fx_input: 'mp0_out', prev: '$prev:mp1_fb' });
    expect(bloomThenFb.passes[3].output).toBe('mp1_fb');
    expect(bloomThenFb.passes[4].inputs).toEqual({ fx_input: 'mp1_fb' });
    expect(bloomThenFb.passes[4].output).toBe('screen');

    const fbThenBloom = compileFx(fx.src().feedback().bloom(), { registry });
    expect(JSON.parse(JSON.stringify(fbThenBloom))).toEqual(fbThenBloom);
    expect(fbThenBloom.passes).toHaveLength(4);
    expect(fbThenBloom.passes[0].output).toBe('mp0_fb');
    expect(fbThenBloom.passes[1].inputs).toEqual({ fx_input: 'mp0_fb' });
    expect(fbThenBloom.passes[3].inputs).toEqual({ fx_input: 'mp0_fb', bloom: 'mp1_blur_v' });
    expect(fbThenBloom.passes[3].output).toBe('screen');

    const stacked = compileFxStack([fx.src().kaleid(6), fx.src().bloom(), fx.src().hue(0.2)], { registry });
    expect(stacked.passes).toHaveLength(5);
  });

  it('validates multipass primitive errors and enforces original provenance', () => {
    expect(bloomPrimitive.provenance).toBe('original');
    expect(feedbackPrimitive.provenance).toBe('original');

    const registry = makeRegistry();
    expect(() => compileFx(fx.bloom(), { registry })).toThrow(/requires an upstream source/i);

    registry.register({
      name: 'brokenMultipass',
      tier: 'multipass',
      params: [],
      provenance: 'original',
    });
    const brokenChain = createChain({
      primitive: 'brokenMultipass',
      upstream: fx.src().node,
      args: [],
    });
    expect(() => compileFx(brokenChain, { registry })).toThrow(/missing required expand\(\)/i);

    // a chain given as an argument is drawn to a target of its own, and read from there
    const nested = compileFx(fx.src().blend(fx.src().bloom(), 0.5), { registry });
    const last = nested.passes[nested.passes.length - 1];
    expect(Object.keys(last.inputs).some((name) => name.startsWith('fx_arg_'))).toBe(true);
  });

  it('FxFilter binds extra uTex_* samplers, rents scaled targets, and ping-pongs $prev:<target> across frames', () => {
    const registry = makeRegistry();
    const list = compileFx(fx.src().feedback(0.85, 1.01, 0.02), { registry });
    const params = new FxParams(list);
    const fxFilter = new FxFilter(list, params, { time: 'manual' });

    const calls: Array<{
      uTexPrev: unknown;
      inTex: Texture;
      outSurface: RenderSurface;
      clear: boolean;
    }> = [];
    const clearCalls: Array<{ target: RenderSurface }> = [];

    const mockFilterSystem = {
      renderer: {
        renderTarget: {
          clear: vi.fn((target: RenderSurface) => {
            clearCalls.push({ target });
          }),
        },
      },
      applyFilter: vi.fn((filter: { resources: Record<string, unknown> }, inTex: Texture, outSurface: RenderSurface, clear: boolean) => {
        calls.push({
          uTexPrev: filter.resources.uTex_prev,
          inTex,
          outSurface,
          clear,
        });
      }),
    } as unknown as FilterSystem;

    const inputTex = RenderTexture.create({ width: 320, height: 180, resolution: 1, dynamic: true });
    const outputTex = RenderTexture.create({ width: 320, height: 180, resolution: 1, dynamic: true });

    // Frame 1: uninitialized read buffer binds Texture.EMPTY.source (no ad-hoc FBO clear)
    fxFilter.apply(mockFilterSystem, inputTex, outputTex, true);
    expect(clearCalls).toHaveLength(0);
    expect(calls).toHaveLength(2);

    const frame1WriteTex = calls[0].outSurface as RenderTexture;
    expect(calls[0].uTexPrev).toBe(Texture.EMPTY.source);
    // Pass 1 reads the newly written frame1WriteTex and outputs to outputTex
    expect(calls[1].inTex).toBe(frame1WriteTex);
    expect(calls[1].outSurface).toBe(outputTex);

    // Frame 2: ping-pong buffers have swapped!
    fxFilter.apply(mockFilterSystem, inputTex, outputTex, true);
    expect(calls).toHaveLength(4);
    expect(calls[2].uTexPrev).toBe(frame1WriteTex.source);
    expect(calls[2].outSurface).not.toBe(frame1WriteTex);

    // Resize resets initialized state so first post-resize frame binds Texture.EMPTY.source
    inputTex.resize(640, 360, 1);
    fxFilter.apply(mockFilterSystem, inputTex, outputTex, true);
    expect(calls[4].uTexPrev).toBe(Texture.EMPTY.source);

    // Clean destroy releases persistent RenderTextures
    expect(() => fxFilter.destroy()).not.toThrow();
    inputTex.destroy(true);
    outputTex.destroy(true);
  });

  it('FxFilter binds uTex_bloom and rents half-scale targets for bloom()', () => {
    const registry = makeRegistry();
    const list = compileFx(fx.src().bloom(0.65, 0.75, 1.5), { registry });
    const params = new FxParams(list);
    const fxFilter = new FxFilter(list, params, { time: 'manual' });

    const observed: Array<{
      inTex: Texture;
      outSurface: RenderSurface;
      uTexBloom: unknown;
    }> = [];

    const mockFilterSystem = {
      applyFilter: vi.fn((filter: { resources: Record<string, unknown> }, inTex: Texture, outSurface: RenderSurface) => {
        observed.push({
          inTex,
          outSurface,
          uTexBloom: filter.resources.uTex_bloom,
        });
      }),
    } as unknown as FilterSystem;

    const inputTex = RenderTexture.create({ width: 400, height: 200, resolution: 1, dynamic: true });
    const outputTex = RenderTexture.create({ width: 400, height: 200, resolution: 1, dynamic: true });

    fxFilter.apply(mockFilterSystem, inputTex, outputTex, true);
    expect(observed).toHaveLength(3);

    // Pass 0 -> half-res blur_h
    const blurHTex = observed[0].outSurface as Texture;
    expect(blurHTex.source.resolution).toBeCloseTo(0.5);
    expect(blurHTex.frame.width).toBe(400);
    expect(blurHTex.frame.height).toBe(200);

    // Pass 1 -> half-res blur_v
    const blurVTex = observed[1].outSurface as Texture;
    expect(observed[1].inTex).toBe(blurHTex);
    expect(blurVTex.source.resolution).toBeCloseTo(0.5);

    // Pass 2 -> composite reads $source + uTex_bloom=blurVTex.source -> outputTex
    expect(observed[2].inTex).toBe(inputTex);
    expect(observed[2].uTexBloom).toBe(blurVTex.source);
    expect(observed[2].outSurface).toBe(outputTex);

    fxFilter.destroy();
    inputTex.destroy(true);
    outputTex.destroy(true);
  });
});
