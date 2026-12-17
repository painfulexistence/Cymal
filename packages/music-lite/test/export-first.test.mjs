// An export can be the first thing on a page to need audio. Given the app's shared context, it boots
// Superdough on that context, so the live engine created afterwards with the same context still starts.
// This file needs a fresh page (Vitest gives each test file one): Superdough must not have booted yet.
import { getAudioContext } from '@strudel/webaudio';
import { expect, test } from 'vitest';
import { bootSuperdough, renderPatternToWav } from '../src/strudel/index.ts';

test('an export before the first playback boots on the shared context, and playback can boot after it', async () => {
  const shared = new AudioContext({ latencyHint: 'playback' });

  const wav = await renderPatternToWav({
    code: 'note("c3 e3 g3 c4").s("sine")',
    bpm: 120,
    bars: 1,
    tailSeconds: 0.1,
    sampleMaps: [],
    context: shared,
  });

  expect(wav.type).toBe('audio/wav');
  expect(wav.size).toBeGreaterThan(44);
  expect(getAudioContext()).toBe(shared);
  // What the live engine does on Play: before the fix this threw "already runs on another AudioContext"
  await expect(bootSuperdough({ context: shared })).resolves.toBe(shared);
});
