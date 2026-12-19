// The song clock visual scripts read (src/runtime/StageFeatureSmoother.ts).
import { describe, expect, test } from 'vitest';
import { StageFeatureSmoother } from '../src/runtime/StageFeatureSmoother';

const features = (over: object) => ({
  energy: 0, bass: 0, kick: 0, snare: 0, hat: 0, melody: 0, bpm: 120, cycle: 0, orbits: {}, ...over,
});

describe('StageFeatureSmoother song clock', () => {
  test('a cycle lasts 1 / cps seconds, whatever the BPM', () => {
    // 184 BPM with 8 beats a cycle
    const { ctx, songSeconds } = new StageFeatureSmoother().update(features({ bpm: 184, cps: 184 / 60 / 8, cycle: 2 }), 1 / 60);
    expect(ctx.bpm).toBe(184);
    expect(ctx.cycle).toBeCloseTo((8 * 60) / 184);
    expect(songSeconds).toBeCloseTo((2 * 8 * 60) / 184);
  });

  test('without a cycle speed, the BPM counts 4 beats a cycle', () => {
    const { ctx } = new StageFeatureSmoother().update(features({ bpm: 120 }), 1 / 60);
    expect(ctx.cycle).toBeCloseTo(2);
  });
});
