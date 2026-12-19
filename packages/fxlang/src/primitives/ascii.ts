import type { FxExpandContext, FxPrimitiveDef, FxSubgraph } from '../types';
import { kernelPass } from './kernels';

function hashSubpassKey(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fx_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

// Cell height in pixels. Above the maximum the pick pass would step over one-pixel edges
// (asciiPick.slang).
const MIN_HEIGHT = 8;
const MAX_HEIGHT = 96;
const MIN_WIDTH = 4;
const MIN_ASPECT = 0.25;

/** A float literal valid in both GLSL and WGSL. */
const lit = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

/**
 * Line-art ASCII (`multipass` tier): redraws the image's outlines with characters whose strokes
 * follow them, as Japanese ASCII art does, and fills flat areas with dots by tone, instead of mapping
 * brightness to character density.
 *
 * Pass 1 (`scale: 1`): edges of the upstream image, thinned to one pixel, plus its darkness and
 *   brightness for the tone fill.
 * Pass 2 (`scale: 2 / cell width`, two texels per character cell width): compares every glyph's
 *   strokes with the edges inside the cell and writes the best glyph's index, or a tone glyph where
 *   the cell has no line.
 * Pass 3 (`scale: 1`): draws each cell's glyph in `ink` over `paper` over the upstream image.
 *
 * `stability` (0..1) is how much each cell holds on to the previous frame's pick, so it doesn't flicker
 * between two glyphs that match almost equally or across the line / tone thresholds (see asciiPick.slang);
 * the pick target is kept from frame to frame for it. 0 picks every frame afresh.
 *
 * `cell` is the character height in pixels and `aspect` the cell's width / height (0.5: half-width
 * characters, 1: square). Both are structural because they set the pick target's scale; the width is
 * a whole number of pixels, at least 4, and the aspect used is that width over the height.
 *
 * Glyphs are line segments in a table in `slang/asciiGlyph.slang` unless `font` names a font atlas
 * the host supplies (`font/asciiFontAtlas.ts` builds one, `FxEffect.setTexture` hands it over): then
 * passes 2 and 3 match and draw the atlas's glyphs instead, and `lineWidth` 1 is the font's own weight.
 * The draw pass derives the cell grid from the cell width the way
 * the runtime sizes the pick target. That holds at the effect's default `resolution` of 1. Below 1 it
 * holds only while `.ascii()` is the chain's last step and `resolution` is at least `2 / width`: the
 * runtime scales a later step's frame but not this one's pick target, and the two fall out of step.
 * Shaders only know the frame's size in CSS pixels, so above a device pixel ratio of 1 edges are
 * thinned to one CSS pixel, not one device pixel, and an edge on a cell boundary can be drawn by both
 * cells.
 *
 * Premultiplied-alpha safe, dual-backend (GLSL + WGSL from the Slang kernels). Provenance: original.
 */
export const asciiPrimitive: FxPrimitiveDef = {
  name: 'ascii',
  tier: 'multipass',
  category: 'color',
  params: [
    { name: 'cell', type: 'f32', default: 16.0, structural: true },
    { name: 'threshold', type: 'f32', default: 0.3 },
    { name: 'lineWidth', type: 'f32', default: 1.0 },
    { name: 'ink', type: 'vec4', default: [0.0, 0.0, 0.0, 1.0] },
    { name: 'paper', type: 'vec4', default: [1.0, 1.0, 1.0, 1.0] },
    { name: 'tone', type: 'f32', default: 1.0 },
    { name: 'aspect', type: 'f32', default: 0.5, structural: true },
    { name: 'stability', type: 'f32', default: 0.0 },
  ],
  textureArgs: ['font'],
  expand(ctx: FxExpandContext): FxSubgraph {
    const height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(Number(ctx.params.cell ?? 16)) || MIN_HEIGHT));
    const wanted = Math.min(1, Math.max(MIN_ASPECT, Number(ctx.params.aspect ?? 0.5) || 0.5));
    const width = Math.max(MIN_WIDTH, Math.round(height * wanted));
    const threshold = Number(ctx.params.threshold ?? 0.3);
    const lineWidth = Number(ctx.params.lineWidth ?? 1);
    const ink = ctx.params.ink ?? [0, 0, 0, 1];
    const paper = ctx.params.paper ?? [1, 1, 1, 1];
    const tone = Number(ctx.params.tone ?? 1);
    const stability = Number(ctx.params.stability ?? 0);
    const uThreshold = ctx.paramNames?.threshold ?? `p_${ctx.prefix}_threshold`;
    const uLineWidth = ctx.paramNames?.lineWidth ?? `p_${ctx.prefix}_lineWidth`;
    const uInk = ctx.paramNames?.ink ?? `p_${ctx.prefix}_ink`;
    const uPaper = ctx.paramNames?.paper ?? `p_${ctx.prefix}_paper`;
    const uTone = ctx.paramNames?.tone ?? `p_${ctx.prefix}_tone`;
    const uStability = ctx.paramNames?.stability ?? `p_${ctx.prefix}_stability`;
    const edgeTarget = `${ctx.prefix}_edge`;
    const pickTarget = `${ctx.prefix}_pick`;
    const outTarget = `${ctx.prefix}_out`;

    // Shader logic lives in slang/ascii*.slang (one source -> GLSL + WGSL); each pass here only adds
    // the fx_main that feeds it this instance's uniforms. asciiGlyph goes first: pick and draw call it.
    const g = (name: string) => `fxUniforms.${name}`;
    // the cell as the kernels take it: width in pixels, width / height
    const cellLit = `${lit(width)}, ${lit(width / height)}`;
    const edgePass = kernelPass('asciiEdge', {
      glsl: 'vec4 fx_main(vec2 uv) {\n  return fx_prim_asciiEdge(uv);\n}',
      wgsl: 'fn fx_main(uv: vec2<f32>) -> vec4<f32> {\n  return fx_prim_asciiEdge(uv);\n}',
    });
    // With a font atlas the glyphs come from a texture: the Font kernels read it through
    // fx_asciiFont_tex, defined here per backend in front of them.
    const font = ctx.textures?.font;
    const pickFn = font ? 'fx_prim_asciiFontPick' : 'fx_prim_asciiPick';
    const drawFn = font ? 'fx_prim_asciiFontDraw' : 'fx_prim_asciiDraw';
    const withAtlas = (pass: { glsl: string; wgsl: string }) =>
      font
        ? {
            glsl: `vec4 fx_asciiFont_tex(vec2 uv) {\n  return fx_sample(font, uv);\n}\n\n${pass.glsl}`,
            wgsl: `fn fx_asciiFont_tex(uv: vec2<f32>) -> vec4<f32> {\n  return fx_sample_font(uv);\n}\n\n${pass.wgsl}`,
          }
        : pass;
    const fontTextures = font ? ['font'] : [];
    const fontInputs: Record<string, string> = font ? { font: `$tex:${font}` } : {};
    const pickPass = withAtlas(
      kernelPass(font ? 'asciiFontPick' : ['asciiGlyph', 'asciiPick'], {
        glsl: `vec4 fx_main(vec2 uv) {\n  return ${pickFn}(uv, ${uThreshold}, ${uTone}, ${cellLit}, fx_sample(prev, uv), ${uStability});\n}`,
        wgsl: `fn fx_main(uv: vec2<f32>) -> vec4<f32> {\n  return ${pickFn}(uv, ${g(uThreshold)}, ${g(uTone)}, ${cellLit}, fx_sample_prev(uv), ${g(uStability)});\n}`,
      }),
    );
    const drawPass = withAtlas(
      kernelPass(font ? ['asciiCellUv', 'asciiFontDraw'] : ['asciiGlyph', 'asciiCellUv', 'asciiDraw'], {
        glsl: [
          'vec4 fx_main(vec2 uv) {',
          `  vec2 cellUv = fx_prim_asciiCellUv(uv, ${cellLit});`,
          // the cell's colour block: the image averaged over four points around the cell centre
          `  vec2 grid = max(floor(fx_resolution * 2.0 / ${lit(width)} + 0.5), vec2(2.0)) * vec2(0.5, ${lit(0.5 * (width / height))});`,
          '  vec2 c = (floor(uv * grid) + 0.5) / grid;',
          '  vec2 q = 0.25 / grid;',
          '  vec4 block = 0.25 * (fx_sample(fx_input, c - q) + fx_sample(fx_input, c + q) + fx_sample(fx_input, c + vec2(q.x, -q.y)) + fx_sample(fx_input, c + vec2(-q.x, q.y)));',
          `  return ${drawFn}(block, fx_sample(pick, cellUv), uv, ${cellLit}, ${uLineWidth}, ${uInk}, ${uPaper});`,
          '}',
        ].join('\n'),
        wgsl: [
          'fn fx_main(uv: vec2<f32>) -> vec4<f32> {',
          `  let cellUv = fx_prim_asciiCellUv(uv, ${cellLit});`,
          `  let grid = max(floor(fxUniforms.fx_resolution * 2.0 / ${lit(width)} + 0.5), vec2<f32>(2.0)) * vec2<f32>(0.5, ${lit(0.5 * (width / height))});`,
          '  let c = (floor(uv * grid) + 0.5) / grid;',
          '  let q = 0.25 / grid;',
          '  let block = 0.25 * (fx_sample_input(c - q) + fx_sample_input(c + q) + fx_sample_input(c + vec2<f32>(q.x, -q.y)) + fx_sample_input(c + vec2<f32>(-q.x, q.y)));',
          `  return ${drawFn}(block, fx_sample_pick(cellUv), uv, ${cellLit}, ${g(uLineWidth)}, ${g(uInk)}, ${g(uPaper)});`,
          '}',
        ].join('\n'),
      }),
    );
    const variant = font ? 'font' : 'strokes';

    return {
      targets: {
        [edgeTarget]: { format: 'rgba8', scale: 1 },
        // kept from frame to frame: the pick pass reads its own previous result (`stability`)
        [pickTarget]: { format: 'rgba8', scale: 2 / width, feedback: true },
        [outTarget]: { format: 'rgba8', scale: 1 },
      },
      passes: [
        {
          key: 'ascii_edge',
          ...edgePass,
          resources: { params: [], textures: [] },
          inputs: { fx_input: ctx.inputTarget },
          output: edgeTarget,
        },
        {
          key: `ascii_pick_${hashSubpassKey(`${variant}:${cellLit}:${uThreshold}:${uTone}:${uStability}`)}`,
          ...pickPass,
          resources: {
            params: [
              { name: uThreshold, type: 'f32', default: threshold },
              { name: uTone, type: 'f32', default: tone },
              { name: uStability, type: 'f32', default: stability },
            ],
            textures: ['prev', ...fontTextures],
          },
          inputs: { fx_input: edgeTarget, prev: `$prev:${pickTarget}`, ...fontInputs },
          output: pickTarget,
        },
        {
          key: `ascii_draw_${hashSubpassKey(`${variant}:${cellLit}:${uLineWidth}:${uInk}:${uPaper}`)}`,
          ...drawPass,
          resources: {
            params: [
              { name: uLineWidth, type: 'f32', default: lineWidth },
              { name: uInk, type: 'vec4', default: ink },
              { name: uPaper, type: 'vec4', default: paper },
            ],
            textures: ['pick', ...fontTextures],
          },
          inputs: {
            fx_input: ctx.inputTarget,
            pick: pickTarget,
            ...fontInputs,
          },
          output: outTarget,
        },
      ],
      result: outTarget,
    };
  },
  provenance: 'original',
};
