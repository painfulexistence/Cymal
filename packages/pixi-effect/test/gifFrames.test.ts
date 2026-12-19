import { describe, expect, it } from 'vitest';
import { gifFrameAt, isGifUrl } from '../src/runtime/gifFrames';

// three frames: 0..100 ms, 100..400 ms, 400..500 ms
const frames = [
  { start: 0, end: 100 },
  { start: 100, end: 400 },
  { start: 400, end: 500 },
];

describe('the frame of a GIF at a time', () => {
  it('is the one whose span holds the time', () => {
    expect(gifFrameAt(frames, 0)).toBe(0);
    expect(gifFrameAt(frames, 0.099)).toBe(0);
    expect(gifFrameAt(frames, 0.1)).toBe(1);
    expect(gifFrameAt(frames, 0.399)).toBe(1);
    expect(gifFrameAt(frames, 0.45)).toBe(2);
  });

  it('starts over after the last frame', () => {
    expect(gifFrameAt(frames, 0.5)).toBe(0);
    expect(gifFrameAt(frames, 0.65)).toBe(1);
    expect(gifFrameAt(frames, 10.45)).toBe(2);
  });

  it('runs backwards before time 0', () => {
    expect(gifFrameAt(frames, -0.05)).toBe(2);
    expect(gifFrameAt(frames, -0.45)).toBe(0);
  });

  it('stays on the only frame of a still GIF, and on the first when the frames have no length', () => {
    expect(gifFrameAt([{ start: 0, end: 100 }], 7.3)).toBe(0);
    expect(gifFrameAt([{ start: 0, end: 0 }, { start: 0, end: 0 }], 7.3)).toBe(0);
    expect(gifFrameAt(frames, Number.NaN)).toBe(0);
  });
});

describe('an image url that is a GIF', () => {
  it('is known by its data: type or by the end of its path', () => {
    expect(isGifUrl('data:image/gif;base64,R0lGODlh')).toBe(true);
    expect(isGifUrl('https://example.com/cat.gif')).toBe(true);
    expect(isGifUrl('/pictures/cat.GIF?v=2#top')).toBe(true);
  });

  it('is not any other image', () => {
    expect(isGifUrl('data:image/png;base64,iVBOR')).toBe(false);
    expect(isGifUrl('https://example.com/cat.png')).toBe(false);
    expect(isGifUrl('https://example.com/gif/cat.webp')).toBe(false);
    expect(isGifUrl('https://example.com/cat.gif.png')).toBe(false);
  });
});
