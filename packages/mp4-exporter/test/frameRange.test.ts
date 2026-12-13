import { describe, expect, it } from 'vitest';
import { frameRange } from '../src';

describe('frameRange', () => {
  it('covers a whole piece with ceil(duration * fps) frames', () => {
    expect(frameRange(30, 182.5)).toEqual({ first: 0, end: 5475 });
    expect(frameRange(30, 1.01)).toEqual({ first: 0, end: 31 });
  });
  it('starts a range on the first frame at or after `from`, without float drift', () => {
    expect(frameRange(30, 182.5, 20, 22)).toEqual({ first: 600, end: 660 });
    expect(frameRange(30, 10, 0.7 * 3, 3)).toEqual({ first: 63, end: 90 });
  });
  it('clamps to the piece', () => {
    expect(frameRange(30, 10, -5, 50)).toEqual({ first: 0, end: 300 });
    expect(frameRange(30, 10, 12, 15)).toEqual({ first: 300, end: 300 });
  });
});
