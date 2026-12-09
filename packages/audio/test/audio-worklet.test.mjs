// A page without AudioWorklets (http on a phone) warns once instead of failing on every note
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { playNote } from '../src/audioWorklet.ts';

const missing = () => new ReferenceError("Can't find variable: AudioWorkletNode");
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// Tests run in Chromium on localhost, where AudioWorkletNode exists: take it away like an http page
beforeEach(() => vi.stubGlobal('AudioWorkletNode', undefined));
afterEach(() => vi.unstubAllGlobals());

test('a missing AudioWorkletNode warns once, sync or async, and does not throw', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  playNote(() => Promise.reject(missing()));
  playNote(() => {
    throw missing();
  });
  await settle();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0][0]).toMatch(/AudioWorkletNode is not available/);
  warn.mockRestore();
});

test('any other failure still surfaces', () => {
  expect(() =>
    playNote(() => {
      throw new TypeError('boom');
    }),
  ).toThrow('boom');
});
