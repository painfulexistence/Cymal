/**
 * Frames to render for a time range: frame `i` shows song time `i / fps`. `first` is the first
 * frame at or after `from`; `end` is exclusive and covers `to`, so a whole song of `durationSec`
 * gets `ceil(durationSec * fps)` frames.
 */
export function frameRange(fps: number, durationSec: number, from = 0, to = durationSec): { first: number; end: number } {
  if (!(fps > 0)) throw new Error(`fps must be > 0, got ${fps}`);
  const clampedTo = Math.min(Math.max(to, 0), durationSec);
  const clampedFrom = Math.min(Math.max(from, 0), clampedTo);
  // The epsilon keeps 20 s at 30 fps on frame 600 instead of 601 from float error.
  const first = Math.max(0, Math.ceil(clampedFrom * fps - 1e-6));
  const end = Math.max(first, Math.ceil(clampedTo * fps - 1e-6));
  return { first, end };
}
