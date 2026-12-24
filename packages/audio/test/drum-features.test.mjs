// Which drum raises which of the tracker's drum features (kick, snare, hat).
import { expect, test } from 'vitest';
import { FeatureTracker } from '../src/FeatureTracker.ts';

/** The features right after one hit of `voice`. */
function afterHit(voice) {
  const tracker = new FeatureTracker(120);
  tracker.enqueue({ time: 0, duration: 0.1, voice, bus: 'drums', orbit: 0, gain: 0.8, pan: 0.5, barIndex: 0 });
  return tracker.sample(0, 0, 0, 120, true, null, 0);
}

test.for(['hh', 'oh', 'cr'])('a cymbal (%s) raises hat', (voice) => {
  const f = afterHit(voice);
  expect(f.hat).toBeCloseTo(0.8);
  expect(f.kick).toBe(0);
  expect(f.snare).toBe(0);
});

test('a kick and a snare raise their own feature, not hat', () => {
  expect(afterHit('bd')).toMatchObject({ kick: 0.8, hat: 0 });
  expect(afterHit('sd')).toMatchObject({ snare: 0.8, hat: 0 });
});
