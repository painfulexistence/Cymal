// A demo track's tempo is written in its code only.
import { declaredTempo } from '@cymal/audio';
import { describe, expect, test } from 'vitest';
import { codeBpm } from './codeTempo';
import { STARTER_TRACKS } from './starterTracks';

describe('starter tracks', () => {
  test.each(STARTER_TRACKS.map((t) => [t.id, t] as const))('%s: declares its tempo as setcps(bpm / 60 / beats)', (_id, track) => {
    expect(track).not.toHaveProperty('bpm');
    expect(declaredTempo(track.code)?.bpm).toBeGreaterThan(0);
  });
});

describe('codeBpm', () => {
  test('is the BPM the code declares', () => {
    expect(codeBpm('setcps(240/60/7)\n$: s("bd*7")')).toBe(240);
  });

  test('is 120 for a code that sets no tempo', () => {
    expect(codeBpm('$: s("bd*4")')).toBe(120);
  });
});
