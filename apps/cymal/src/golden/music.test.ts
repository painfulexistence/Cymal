// Golden test for the demo songs' music: every note each starter plays over its whole length (its `arrange()`,
// or one loop), as the engine and the exports query it. A change that alters what a demo plays fails here;
// if it is meant, update the files with `pnpm --filter @cymal/playground test -u` and review their diff.
import { queryOfflineHaps } from '@cymal/music-lite';
import { describe, expect, test } from 'vitest';
import { STARTER_TRACKS } from '../starterTracks';

/** Rounded so that float noise in the last digits is not a change. */
function show(v: unknown): string {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(4)));
  if (Array.isArray(v)) return `[${v.map(show).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${k}:${show((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return typeof v === 'string' ? v : String(v);
}

/** One line per note: its start in cycles, its length in seconds, then its controls in name order. */
export function musicGolden(code: string): string {
  const { cps, bars, haps } = queryOfflineHaps(code, 120);
  const lines = haps.map((h) => {
    const controls = Object.keys(h.val)
      .sort()
      .map((k) => `${k}=${show(h.val[k])}`)
      .join(' ');
    return `${h.cycleBegin.toFixed(4)} +${h.durSec.toFixed(4)}s ${controls}`;
  });
  // Notes that start together come in no set order: sort them
  lines.sort();
  return `cps ${show(cps)}, ${bars} cycles, ${haps.length} notes\n${lines.join('\n')}\n`;
}

describe('demo songs: music golden', () => {
  test.each(STARTER_TRACKS.map((t) => [t.id, t.code] as const))('%s', async (id, code) => {
    await expect(musicGolden(code)).toMatchFileSnapshot(`./music/${id}.txt`);
  });
});
