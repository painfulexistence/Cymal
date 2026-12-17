export interface RasterizeGlyphsOptions {
  /** One entry per glyph: a character (or a short string drawn as one glyph). */
  chars: readonly string[];
  /** CSS font family, e.g. `'"Sarasa Mono J", monospace'`. The font must already be loaded. */
  fontFamily: string;
  fontWeight?: string;
  /** Tile size in pixels. */
  tileWidth: number;
  tileHeight: number;
  /**
   * Font size as a share of the tile height. Default: as large as lets the digit `0` fit the tile's
   * width, at most 1 (so 1 for a font whose half-width glyphs are half an em wide in a 1:2 tile, and
   * about 0.83 for the usual monospace font, 0.6 em wide).
   */
  fontScale?: number;
}

/**
 * Draw each character into a tile with a 2D canvas and return its coverage (`tileWidth * tileHeight`
 * bytes, top row first), or `null` for a character wider than the tile (a full-width character in a
 * half-width tile). The line box is centred in the tile and what sticks out is cut off.
 *
 * Self-contained on purpose (no imports, no outer names): the bake script runs it inside a browser
 * page by its source text.
 */
export function rasterizeGlyphs(options: RasterizeGlyphsOptions): (number[] | null)[] {
  const { chars, fontFamily, tileWidth: tw, tileHeight: th } = options;
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('rasterizeGlyphs: no 2D canvas context');
  const fontAt = (px: number) => `${options.fontWeight ?? 'normal'} ${px}px ${fontFamily}`;
  ctx.font = fontAt(th);
  const size = th * (options.fontScale ?? Math.min(1, tw / ctx.measureText('0').width));
  ctx.font = fontAt(size);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  const box = ctx.measureText('|');
  const baseline = (th - (box.fontBoundingBoxAscent + box.fontBoundingBoxDescent)) / 2 + box.fontBoundingBoxAscent;
  return chars.map((char) => {
    const advance = ctx.measureText(char).width;
    if (advance > tw * 1.05) return null;
    ctx.clearRect(0, 0, tw, th);
    ctx.fillText(char, (tw - advance) / 2, baseline);
    const rgba = ctx.getImageData(0, 0, tw, th).data;
    const alpha = new Array<number>(tw * th);
    for (let i = 0; i < tw * th; i++) alpha[i] = rgba[i * 4 + 3];
    return alpha;
  });
}
