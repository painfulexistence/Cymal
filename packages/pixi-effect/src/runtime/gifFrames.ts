/** When a frame of an animated GIF shows, in milliseconds from the start of the loop. */
export interface GifFrameSpan {
  start: number;
  end: number;
}

/**
 * Whether an image url is a GIF: by its `data:` type, or by the end of its path. An address that
 * serves a GIF under another name is loaded as a still image (its first frame).
 */
export function isGifUrl(url: string): boolean {
  if (/^data:/i.test(url)) return /^data:image\/gif[;,]/i.test(url);
  return /\.gif$/i.test(url.split(/[?#]/, 1)[0]);
}

/** The index of the frame showing at `seconds`, the GIF playing in a loop from time 0 (backwards before it). */
export function gifFrameAt(frames: readonly GifFrameSpan[], seconds: number): number {
  const duration = frames.length > 0 ? frames[frames.length - 1].end : 0;
  if (!(duration > 0) || !Number.isFinite(seconds)) return 0;
  const t = (((seconds * 1000) % duration) + duration) % duration;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t < frames[mid].end) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
