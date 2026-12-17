import { describe, expect, it } from 'vitest';
import { formatMs, seekCycleAt } from './ProgressStrip';

describe('seekCycleAt', () => {
  it('lands on whole bars, never past the last one', () => {
    expect(seekCycleAt(0, false, 16)).toBe(0);
    expect(seekCycleAt(0.5, false, 16)).toBe(8);
    expect(seekCycleAt(1, false, 16)).toBe(15);
  });

  it('with fine, lands on quarter bars, up to the last quarter', () => {
    expect(seekCycleAt(0.51, true, 16)).toBe(8);
    expect(seekCycleAt(0.52, true, 16)).toBe(8.25);
    expect(seekCycleAt(1, true, 16)).toBe(15.75);
  });

  it('a one-bar loop stays on bar 0', () => {
    expect(seekCycleAt(1, false, 1)).toBe(0);
  });
});

describe('formatMs', () => {
  it('is m:ss', () => {
    expect(formatMs(0)).toBe('0:00');
    expect(formatMs(62_400)).toBe('1:02');
    expect(formatMs(253_000)).toBe('4:13');
  });
});
