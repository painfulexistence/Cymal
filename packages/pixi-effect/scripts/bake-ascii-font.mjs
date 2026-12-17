#!/usr/bin/env node
/**
 * Bake a font atlas for `.ascii({ font })` into a PNG (plus a JSON list of its glyphs):
 *
 *   node scripts/bake-ascii-font.mjs --font "Sarasa Mono J" --out assets/ascii-font/sarasa-mono-j
 *     [--tile 32x64] [--weight normal] [--scale <auto>] [--reach 0] [--set full | --lines "..."] [--tones "..."]
 *
 * The font has to be installed on this machine: a headless Chromium (Playwright's, or CHROME_PATH)
 * draws the glyphs, and `buildAsciiFontAtlas` turns them into distance fields and match masks.
 * Only bake fonts whose licence lets you ship pictures of their glyphs, and say which font it was.
 * Needs Node 23.6 or later (it imports the TypeScript sources directly).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright';
import {
  ASCII_FONT_LINE_CHARS,
  ASCII_FONT_LINE_CHARS_FULL,
  ASCII_FONT_TONE_CHARS,
  buildAsciiFontAtlas,
} from '../../fxlang/src/font/asciiFontAtlas.ts';
import { rasterizeGlyphs } from '../src/font/rasterizeGlyphs.ts';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined) throw new Error(`bad argument "${argv[i]}"`);
    args[argv[i].slice(2)] = argv[i + 1];
  }
  return args;
}

/** RGBA bytes -> PNG (8-bit RGB: the atlas is opaque, and without alpha nothing can premultiply it). */
function encodePng(width, height, rgba) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, body) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(body.length);
    const typed = Buffer.concat([Buffer.from(type, 'ascii'), body]);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(typed));
    return Buffer.concat([head, typed, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      raw.set(rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 3), y * (1 + width * 3) + 1 + x * 3);
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const args = parseArgs(process.argv.slice(2));
if (!args.font || !args.out) {
  console.error('usage: bake-ascii-font.mjs --font "<family>" --out <path without extension> [--tile 32x64] ...');
  process.exit(1);
}
const [tileWidth, tileHeight] = (args.tile ?? '32x64').split('x').map(Number);
const unique = (chars) => [...new Set(chars)].filter((c) => c.trim() !== '');
const lineChars = unique(args.lines ?? (args.set === 'full' ? ASCII_FONT_LINE_CHARS_FULL : ASCII_FONT_LINE_CHARS));
const toneChars = unique(args.tones ?? ASCII_FONT_TONE_CHARS);

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
let tiles;
try {
  const page = await browser.newPage();
  // An installed font measures the same whatever the fallback behind it; a missing one does not.
  const installed = await page.evaluate((family) => {
    const ctx = document.createElement('canvas').getContext('2d');
    const width = (fallback) => {
      ctx.font = `64px "${family}", ${fallback}`;
      return ctx.measureText('mmmmiiiilll').width;
    };
    return width('monospace') === width('serif');
  }, args.font);
  if (!installed) throw new Error(`font "${args.font}" is not installed on this machine`);
  tiles = await page.evaluate(
    ([fn, options]) => new Function(`return (${fn})`)()(options),
    [
      rasterizeGlyphs.toString(),
      {
        chars: [...lineChars, ...toneChars],
        fontFamily: `"${args.font}"`,
        fontWeight: args.weight ?? 'normal',
        tileWidth,
        tileHeight,
        ...(args.scale ? { fontScale: Number(args.scale) } : {}),
      },
    ],
  );
} finally {
  await browser.close();
}

const glyphs = (chars, offset) =>
  chars.flatMap((char, i) => {
    const alpha = tiles[offset + i];
    if (!alpha) console.warn(`[bake-ascii-font] "${char}" is wider than a tile: left out`);
    else if (!alpha.some((a) => a > 127)) console.warn(`[bake-ascii-font] "${char}" has no ink: left out`);
    else return [{ char, alpha: Uint8Array.from(alpha) }];
    return [];
  });
const atlas = buildAsciiFontAtlas({
  tileWidth,
  tileHeight,
  lines: glyphs(lineChars, 0),
  tones: glyphs(toneChars, lineChars.length),
  matchReach: Number(args.reach ?? 0),
});

fs.mkdirSync(path.dirname(args.out), { recursive: true });
fs.writeFileSync(`${args.out}.png`, encodePng(atlas.width, atlas.height, atlas.data));
fs.writeFileSync(
  `${args.out}.json`,
  `${JSON.stringify(
    {
      font: args.font,
      weight: args.weight ?? 'normal',
      tileWidth,
      tileHeight,
      aspect: tileWidth / tileHeight,
      matchReach: Number(args.reach ?? 0),
      lines: atlas.lines.join(''),
      tones: atlas.tones.join(''),
    },
    null,
    2,
  )}\n`,
);
console.log(
  `[bake-ascii-font] ${args.out}.png: ${atlas.width} x ${atlas.height}, ${atlas.lines.length} line glyphs, ${atlas.tones.length} tone glyphs`,
);
