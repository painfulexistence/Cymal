// What a video export is rendered at, and how its progress reads.
import { describe, expect, it } from 'vitest';
import { videoProgress, videoSize } from './videoExport';

describe('videoSize', () => {
  it('is 1080p on a computer and 720p on a phone, which draws less than half the pixels', () => {
    expect(videoSize(false)).toEqual({ width: 1920, height: 1080, label: '1080p' });
    expect(videoSize(true)).toEqual({ width: 1280, height: 720, label: '720p' });
    const phone = videoSize(true);
    expect(phone.width * phone.height).toBeLessThan(1920 * 1080 * 0.5);
    // an encoder wants even sides
    for (const size of [videoSize(false), videoSize(true)]) expect([size.width % 2, size.height % 2]).toEqual([0, 0]);
  });
});

describe('videoProgress', () => {
  it('says which frame of how many, and where in the song that is', () => {
    expect(videoProgress(0, 5400, 30)).toBe('Rendering video: frame 0 of 5,400 (0%) · 0:00 / 3:00');
    expect(videoProgress(1234, 5400, 30)).toBe('Rendering video: frame 1,234 of 5,400 (23%) · 0:41 / 3:00');
    expect(videoProgress(5399, 5400, 30)).toBe('Rendering video: frame 5,399 of 5,400 (100%) · 2:59 / 3:00');
  });
});
