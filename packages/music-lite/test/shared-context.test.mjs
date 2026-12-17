// Superdough boots once per page on the app's shared AudioContext, and refuses a different one afterwards
import { getAudioContext } from '@strudel/webaudio';
import { expect, test } from 'vitest';
import { bootSuperdough } from '../src/strudel/index.ts';

test('the first boot runs Superdough on the given context, and later boots keep it', async () => {
  const shared = new AudioContext({ latencyHint: 'interactive' });

  const [a, b] = await Promise.all([bootSuperdough({ context: shared }), bootSuperdough()]);

  expect(a).toBe(shared);
  expect(b).toBe(shared);
  expect(getAudioContext()).toBe(shared);
  await expect(bootSuperdough({ context: shared })).resolves.toBe(shared);
});

test('a boot with another context, once booted, throws instead of splitting the page in two', async () => {
  const live = await bootSuperdough();

  await expect(bootSuperdough({ context: new AudioContext() })).rejects.toThrow(/already runs on another AudioContext/);
  expect(getAudioContext()).toBe(live);
});
