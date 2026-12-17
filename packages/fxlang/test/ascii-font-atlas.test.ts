import { describe, expect, it } from 'vitest';
import { ASCII_FONT_COLUMNS, buildAsciiFontAtlas, type AsciiFontGlyph } from '../src/font';

const TW = 16;
const TH = 32;

/** A glyph whose ink is the pixels `inside(x, y)` says. */
function glyph(char: string, inside: (x: number, y: number) => boolean): AsciiFontGlyph {
  const alpha = new Uint8Array(TW * TH);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) alpha[y * TW + x] = inside(x, y) ? 255 : 0;
  return { char, alpha };
}
const bar = glyph('|', (x) => x >= 7 && x < 9);
const dash = glyph('-', (_, y) => y >= 15 && y < 17);
const dot = glyph('.', (x, y) => x >= 7 && x < 9 && y >= 26 && y < 28);
const colon = glyph(':', (x, y) => x >= 7 && x < 9 && ((y >= 12 && y < 14) || (y >= 26 && y < 28)));

describe('buildAsciiFontAtlas', () => {
  const atlas = buildAsciiFontAtlas({ tileWidth: TW, tileHeight: TH, lines: [bar, dash], tones: [colon, dot] });
  const at = (x: number, y: number) => Array.from(atlas.data.subarray((y * atlas.width + x) * 4, (y * atlas.width + x) * 4 + 4));
  // centre of data block `part` (0..3) of glyph `g`, in the column right of the tiles
  const block = (g: number, part: number) =>
    at(ASCII_FONT_COLUMNS * TW + Math.floor((part + 0.5) * (TW / 4)), Math.floor((g + 0.5) * (TH / 16)));

  it('lays out 16 x 16 tiles plus one data column, fully opaque', () => {
    expect([atlas.width, atlas.height]).toEqual([17 * TW, 16 * TH]);
    expect(atlas.data).toHaveLength(atlas.width * atlas.height * 4);
    for (let i = 3; i < atlas.data.length; i += 4) if (atlas.data[i] !== 255) throw new Error(`alpha at ${i}`);
  });

  it('numbers line glyphs from 1, then tone glyphs from lightest to darkest', () => {
    expect(atlas.lines).toEqual(['|', '-']);
    expect(atlas.tones).toEqual(['.', ':']);
  });

  it('stores a distance field: 0.5 on the outline, more inside, less outside', () => {
    // glyph 1 ('|') is the second tile: its bar covers x 7..8
    expect(at(TW + 8, 16)[0]).toBeGreaterThan(140);
    expect(at(TW + 5, 16)[0]).toBeLessThan(110);
    expect(at(TW + 5, 16)[0]).toBeGreaterThan(at(TW + 2, 16)[0]);
    expect(at(TW + 1, 16)[0]).toBe(0); // further than the spread (a eighth of the tile height)
    expect(at(3, 16)[0]).toBe(0); // glyph 0 is blank
  });

  it('writes the glyph counts and the tile size in glyph 0 data blocks', () => {
    expect(block(0, 0).slice(0, 3)).toEqual([2, 2, 1]);
    expect(block(0, 1).slice(0, 2)).toEqual([TW / 4, TH / 16]);
  });

  it('writes each line glyph as an 8 x 8 mask, one byte per row, bit x = column x', () => {
    const rows = (g: number) => [0, 1, 2].flatMap((part) => block(g, part).slice(0, 3)).slice(0, 8);
    expect(rows(1)).toEqual(new Array(8).fill(0b00011000)); // the bar touches columns 3 and 4
    expect(rows(2)).toEqual([0, 0, 0, 255, 255, 0, 0, 0]); // the dash touches rows 3 and 4
    expect(rows(3)).toEqual(new Array(8).fill(0)); // tone glyphs are not matched against edges
  });

  it('rejects tiles the data blocks do not fit and too many glyphs', () => {
    expect(() => buildAsciiFontAtlas({ tileWidth: 18, tileHeight: 32, lines: [], tones: [] })).toThrow(/multiple of 4/);
    expect(() => buildAsciiFontAtlas({ tileWidth: 16, tileHeight: 40, lines: [], tones: [] })).toThrow(/multiple of 16/);
    const many = Array.from({ length: 256 }, () => bar);
    expect(() => buildAsciiFontAtlas({ tileWidth: TW, tileHeight: TH, lines: many, tones: [] })).toThrow(/255/);
  });
});
