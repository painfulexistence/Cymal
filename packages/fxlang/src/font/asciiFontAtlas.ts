/**
 * Font atlas for `.ascii({ font })`: one texture that holds every glyph as a signed distance field
 * and, beside them, what the shader needs to choose between them. No imports and no DOM, so the same
 * code runs in a build script and in the browser.
 *
 * Layout (the shaders in `primitives/slang/asciiFont*.slang` read exactly this):
 * - 16 x 16 tiles of `tileWidth` x `tileHeight` pixels. Glyph `g` (0..255) is tile `g % 16`, `g / 16`.
 *   Glyph 0 is blank, line glyphs follow from 1, tone glyphs after them, lightest first.
 * - A tile is a distance field in red, green and blue: 0.5 on the outline, more inside, reaching 0 and
 *   1 at an eighth of the tile height from it.
 * - Right of the tiles, one more tile-wide column of data: glyph `g` owns a band a 256th of the
 *   texture's height, cut into four blocks across. Blocks 0..2 of a line glyph hold its 8 x 8 match
 *   mask, one byte per row in red, green, blue (bit x = column x, the ninth byte unused). Glyph 0's
 *   blocks hold the header: block 0 = line glyph count, tone glyph count, format version; block 1 =
 *   tile width / 4, tile height / 16.
 * - Every pixel is opaque, so premultiplying on upload changes nothing, and every block is a flat
 *   colour read at its centre, so a filtered lookup returns the exact bytes.
 */

export const ASCII_FONT_COLUMNS = 16;
export const ASCII_FONT_ROWS = 16;
export const ASCII_FONT_MAX_GLYPHS = 255;
export const ASCII_FONT_VERSION = 1;
const MASK = 8;

export interface AsciiFontGlyph {
  readonly char: string;
  /** Coverage of the glyph in its tile, `tileWidth * tileHeight` bytes, row by row from the top. */
  readonly alpha: Uint8Array | Uint8ClampedArray;
}

export interface AsciiFontAtlasInput {
  /** Tile size in pixels: the width a multiple of 4, the height a multiple of 16. */
  readonly tileWidth: number;
  readonly tileHeight: number;
  /** Glyphs matched against the image's edges. */
  readonly lines: readonly AsciiFontGlyph[];
  /** Glyphs that fill flat areas; they are sorted from least ink to most. */
  readonly tones: readonly AsciiFontGlyph[];
  /**
   * How far from a square of the match mask ink may be and still count, in tile pixels (default 0:
   * the ink has to touch the square). More makes glyphs match edges that are a little off their strokes.
   */
  readonly matchReach?: number;
}

export interface AsciiFontAtlas {
  readonly width: number;
  readonly height: number;
  /** RGBA, row by row from the top. */
  readonly data: Uint8Array;
  readonly tileWidth: number;
  readonly tileHeight: number;
  /** Line glyphs in atlas order (glyph 1 first). */
  readonly lines: string[];
  /** Tone glyphs in atlas order, lightest first. */
  readonly tones: string[];
}

/**
 * Default glyph sets for a half-width (1:2) atlas: the punctuation and letters that read as strokes,
 * and the half-width katakana that do, which Japanese ASCII art uses for bends and details. Kept
 * small on purpose: with dense glyphs to choose from, busy parts of an image fill up with them.
 */
export const ASCII_FONT_LINE_CHARS = '/\\|_-~^\'"`,()<>[]=+!ilLTVYJ7¯´ｰ｢｣､ﾉｿﾊﾍﾚﾌｲﾄﾐﾆﾘﾝｼﾂｸﾑ';
/** Every half-width katakana and more letters: more texture in detailed areas, and more clutter. */
export const ASCII_FONT_LINE_CHARS_FULL =
  '/\\|_-~^\'"`,()<>[]{}=+!ilIjrtfvyxLTVYJ7¯´' +
  'ｰ｢｣､ｧｨｩｪｫｬｭｮｯｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜｦﾝ';
export const ASCII_FONT_TONE_CHARS = '.:;i';

const FAR = 1e20;

/** One-dimensional squared distance transform (Felzenszwalb and Huttenlocher), in place along a stride. */
function edt1d(grid: Float64Array, offset: number, stride: number, n: number, f: Float64Array, v: Uint16Array, z: Float64Array): void {
  for (let q = 0; q < n; q++) f[q] = grid[offset + q * stride];
  let k = 0;
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  for (let q = 1; q < n; q++) {
    let s: number;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    grid[offset + q * stride] = f[r] + (q - r) * (q - r);
  }
}

function edt(grid: Float64Array, w: number, h: number): void {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const v = new Uint16Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) edt1d(grid, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, f, v, z);
}

/** Distance to the glyph's outline in pixels for every pixel of its tile: negative inside. */
function signedDistance(alpha: ArrayLike<number>, w: number, h: number): Float64Array {
  const outer = new Float64Array(w * h);
  const inner = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i] / 255;
    // partly covered pixels sit on the outline: their coverage says how far across it
    outer[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    inner[i] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  edt(outer, w, h);
  edt(inner, w, h);
  const out = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(outer[i]) - Math.sqrt(inner[i]);
  return out;
}

/** Build the atlas from glyphs that were rasterised into tiles (by a canvas, or anything else). */
export function buildAsciiFontAtlas(input: AsciiFontAtlasInput): AsciiFontAtlas {
  const { tileWidth: tw, tileHeight: th } = input;
  if (!Number.isInteger(tw) || tw < 8 || tw % 4 !== 0 || tw > 1020) {
    throw new Error(`ascii font atlas: tileWidth must be a multiple of 4 from 8 to 1020, got ${tw}.`);
  }
  if (!Number.isInteger(th) || th < 16 || th % 16 !== 0 || th > 4080) {
    throw new Error(`ascii font atlas: tileHeight must be a multiple of 16 from 16 to 4080, got ${th}.`);
  }
  if (input.lines.length + input.tones.length > ASCII_FONT_MAX_GLYPHS) {
    throw new Error(
      `ascii font atlas: at most ${ASCII_FONT_MAX_GLYPHS} glyphs, got ${input.lines.length + input.tones.length}.`,
    );
  }
  for (const g of [...input.lines, ...input.tones]) {
    if (g.alpha.length !== tw * th) {
      throw new Error(`ascii font atlas: glyph "${g.char}" has ${g.alpha.length} bytes, expected ${tw * th}.`);
    }
  }

  const ink = (g: AsciiFontGlyph) => {
    let sum = 0;
    for (let i = 0; i < g.alpha.length; i++) sum += g.alpha[i];
    return sum;
  };
  const tones = [...input.tones].sort((a, b) => ink(a) - ink(b));
  const glyphs = [...input.lines, ...tones];

  const width = (ASCII_FONT_COLUMNS + 1) * tw;
  const height = ASCII_FONT_ROWS * th;
  const data = new Uint8Array(width * height * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;

  const blockW = tw / 4;
  const blockH = th / 16;
  const writeBlock = (glyph: number, part: number, rgb: readonly number[]) => {
    for (let y = glyph * blockH; y < (glyph + 1) * blockH; y++) {
      for (let x = ASCII_FONT_COLUMNS * tw + part * blockW; x < ASCII_FONT_COLUMNS * tw + (part + 1) * blockW; x++) {
        data.set(rgb, (y * width + x) * 4);
      }
    }
  };
  writeBlock(0, 0, [input.lines.length, tones.length, ASCII_FONT_VERSION]);
  writeBlock(0, 1, [blockW, blockH, 0]);

  const spread = th / 8;
  const reach = input.matchReach ?? 0;
  glyphs.forEach((glyph, idx) => {
    const g = idx + 1;
    const dist = signedDistance(glyph.alpha, tw, th);
    const ox = (g % ASCII_FONT_COLUMNS) * tw;
    const oy = Math.floor(g / ASCII_FONT_COLUMNS) * th;
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const v = Math.round(255 * Math.min(1, Math.max(0, 0.5 - dist[y * tw + x] / (2 * spread))));
        data.fill(v, ((oy + y) * width + ox + x) * 4, ((oy + y) * width + ox + x) * 4 + 3);
      }
    }
    if (idx >= input.lines.length) return;
    // match mask: which squares of an 8 x 8 grid over the tile the ink reaches
    const rows = new Array<number>(9).fill(0);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        if (dist[y * tw + x] > reach) continue;
        rows[Math.floor((y * MASK) / th)] |= 1 << Math.floor((x * MASK) / tw);
      }
    }
    for (let part = 0; part < 3; part++) writeBlock(g, part, rows.slice(part * 3, part * 3 + 3));
  });

  return {
    width,
    height,
    data,
    tileWidth: tw,
    tileHeight: th,
    lines: input.lines.map((g) => g.char),
    tones: tones.map((g) => g.char),
  };
}
