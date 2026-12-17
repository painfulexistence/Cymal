// The song-wide fallbacks a note gets when it sets nothing itself (src/songFallbacks.ts).
import { describe, expect, test } from 'vitest';
import { DEFAULT_SOUND, withSongFallbacks } from '../src/songFallbacks.ts';

/** The engines' defaults when a song sets none. */
const DEFAULTS = { lpfHz: 18000, hpfHz: 20, distort: 0, reverbWet: 0, delayWet: 0 };

describe('song-wide fallbacks', () => {
  test('a note with no sound plays the default sound', () => {
    expect(DEFAULT_SOUND).toBe('triangle');
  });

  test('with the defaults, a note is left as it is', () => {
    const params = { s: 'sawtooth', note: 'c4', gain: 0.5 };
    expect(withSongFallbacks(params, DEFAULTS)).toEqual(params);
  });

  test('a new object: the pattern\'s params are not changed', () => {
    const params = { s: 'pad' };
    const out = withSongFallbacks(params, { ...DEFAULTS, reverbWet: 0.5 });
    expect(out).not.toBe(params);
    expect(params).toEqual({ s: 'pad' });
  });

  test('reverbWet, delayWet and distort fill room, delay and distort when the note has none', () => {
    const song = { ...DEFAULTS, reverbWet: 0.5, delayWet: 0.3, distort: 0.2 };
    expect(withSongFallbacks({ s: 'pad' }, song)).toMatchObject({ room: 0.5, delay: 0.3, distort: 0.2 });
  });

  test('the note\'s own value wins, a 0 included', () => {
    const song = { ...DEFAULTS, reverbWet: 0.5, delayWet: 0.3, distort: 0.2 };
    expect(withSongFallbacks({ room: 0, delay: 0.1, distort: 0 }, song)).toEqual({ room: 0, delay: 0.1, distort: 0 });
  });

  test('values at or under their threshold mean off', () => {
    const song = { lpfHz: 16000, hpfHz: 30, distort: 0.005, reverbWet: 0.01, delayWet: 0.01 };
    expect(withSongFallbacks({}, song)).toEqual({});
  });

  test('lpfHz and hpfHz are written as lpf and hpf (not cutoff / hcutoff)', () => {
    const out = withSongFallbacks({}, { ...DEFAULTS, lpfHz: 7200, hpfHz: 120 });
    expect(out).toEqual({ lpf: 7200, hpf: 120 });
    expect(out.cutoff).toBeUndefined();
    expect(out.hcutoff).toBeUndefined();
  });

  test('a note with its own cutoff gets no lpf fallback', () => {
    expect(withSongFallbacks({ cutoff: 900 }, { ...DEFAULTS, lpfHz: 7200 })).toEqual({ cutoff: 900 });
  });
});
