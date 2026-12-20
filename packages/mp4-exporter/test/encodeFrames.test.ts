// The frame loop of an export: how often it lets the page breathe, and that it can be called off.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeFrames, YIELD_EVERY_MS } from '../src/exportMp4';

/** A clock the test moves: every frame drawn takes `frameMs`. */
let now = 0;
const encoder = { encodeQueueSize: 0, encode: vi.fn(), addEventListener: vi.fn() } as unknown as VideoEncoder;
const canvas = {} as OffscreenCanvas;

beforeEach(() => {
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal(
    'VideoFrame',
    class {
      close() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const run = (frames: number, frameMs: number, extra: { signal?: AbortSignal; onFrame?: (i: number) => void } = {}) => {
  const progress: { frame: number; totalFrames: number }[] = [];
  const drawn: number[] = [];
  const done = encodeFrames(
    encoder,
    {
      canvas,
      fps: 30,
      signal: extra.signal,
      renderFrame: (i) => {
        drawn.push(i);
        now += frameMs;
        extra.onFrame?.(i);
      },
      onProgress: (p) => progress.push({ frame: p.frame, totalFrames: p.totalFrames }),
    },
    0,
    frames,
    () => null,
  );
  return { done, progress, drawn };
};

describe('encodeFrames', () => {
  it('lets the page breathe by the clock, not by the frame count: slow frames yield after each one', async () => {
    // 300 ms a frame, as a heavy visual at full size on a phone: 30 frames used to pass before the first yield
    const { done, progress } = run(30, 300);
    await done;
    expect(YIELD_EVERY_MS).toBeLessThanOrEqual(50);
    expect(progress.map((p) => p.frame)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it('does not stop for breath after every quick frame', async () => {
    // 5 ms a frame: a yield about every ten frames
    const { done, progress } = run(60, 5);
    await done;
    expect(progress.length).toBeGreaterThanOrEqual(5);
    expect(progress.length).toBeLessThanOrEqual(8);
    expect(progress.at(-1)).toEqual({ frame: 60, totalFrames: 60 });
  });

  it('stops at once when called off, having drawn nothing more', async () => {
    const controller = new AbortController();
    const { done, drawn } = run(100, 20, { signal: controller.signal, onFrame: (i) => i === 4 && controller.abort() });
    await expect(done).rejects.toMatchObject({ name: 'AbortError' });
    expect(drawn).toEqual([0, 1, 2, 3, 4]);
  });

  it('draws nothing when it was called off before it began', async () => {
    const { done, drawn } = run(10, 20, { signal: AbortSignal.abort() });
    await expect(done).rejects.toMatchObject({ name: 'AbortError' });
    expect(drawn).toEqual([]);
  });
});
