import {
  ASCII_FONT_LINE_CHARS,
  ASCII_FONT_TONE_CHARS,
  buildAsciiFontAtlas,
  type AsciiFontAtlas,
  type AsciiFontGlyph,
} from '@cymal/fxlang';
import { BufferImageSource, Texture } from 'pixi.js';
import { rasterizeGlyphs } from './rasterizeGlyphs';

/**
 * Wrap a font atlas (`buildAsciiFontAtlas`) in a texture for `effect.setTexture(name, texture)`.
 * Linear filtering, no mipmaps: the shaders read the data blocks at their centres, where filtering
 * returns the exact bytes, and the glyph tiles are distance fields, which filter well.
 */
export function createAsciiFontTexture(atlas: Pick<AsciiFontAtlas, 'width' | 'height' | 'data'>): Texture {
  return new Texture({
    source: new BufferImageSource({
      resource: atlas.data,
      width: atlas.width,
      height: atlas.height,
      format: 'rgba8unorm',
      alphaMode: 'no-premultiply-alpha',
      scaleMode: 'linear',
      addressMode: 'clamp-to-edge',
    }),
  });
}

export interface CreateAsciiFontOptions {
  /** CSS font family, e.g. `'"MS PGothic", monospace'`. Load web fonts first (`document.fonts.load`). */
  fontFamily: string;
  fontWeight?: string;
  /** Characters matched against edges and characters that fill flat areas (defaults: `ASCII_FONT_*_CHARS`). */
  lines?: string;
  tones?: string;
  /** Tile height in pixels, a multiple of 16 (default 64). */
  tileHeight?: number;
  /** Tile width / height: the `aspect` the script passes to `.ascii()` (default 0.5). */
  aspect?: number;
  fontScale?: number;
  matchReach?: number;
}

/**
 * Build a font atlas from a font the browser has, at run time: rasterise, build, wrap in a texture.
 * Characters wider than a tile are left out. For a file to ship instead, see `scripts/bake-ascii-font.mjs`.
 */
export function createAsciiFont(options: CreateAsciiFontOptions): { atlas: AsciiFontAtlas; texture: Texture } {
  const tileHeight = options.tileHeight ?? 64;
  const tileWidth = Math.max(8, Math.round((tileHeight * (options.aspect ?? 0.5)) / 4) * 4);
  const glyphs = (chars: string): AsciiFontGlyph[] => {
    const list = [...new Set(chars)].filter((c) => c.trim() !== '');
    const tiles = rasterizeGlyphs({ ...options, chars: list, tileWidth, tileHeight });
    return list.flatMap((char, i) => (tiles[i] ? [{ char, alpha: Uint8Array.from(tiles[i]!) }] : []));
  };
  const atlas = buildAsciiFontAtlas({
    tileWidth,
    tileHeight,
    lines: glyphs(options.lines ?? ASCII_FONT_LINE_CHARS),
    tones: glyphs(options.tones ?? ASCII_FONT_TONE_CHARS),
    matchReach: options.matchReach,
  });
  return { atlas, texture: createAsciiFontTexture(atlas) };
}
