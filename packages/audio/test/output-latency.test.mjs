// What the listener hears: currentTime minus base + output latency, plus the manual offset, clamped
import { test } from 'vitest';
import { perceivedLatencySec } from '../src/FeatureTracker.ts';

test.each([
  [{ baseLatency: 0.01, outputLatency: 0.03 }, undefined, 0.04, 'wired'],
  [{ baseLatency: 0.01, outputLatency: 0.2 }, 30, 0.24, 'bluetooth + manual 30 ms'],
  [{ baseLatency: 0.01, outputLatency: 0.03 }, -100, 0, 'never negative'],
  [{ outputLatency: 3 }, undefined, 0.5, 'a bogus estimate is capped'],
  [{}, undefined, 0, 'browsers without the fields'],
])('perceivedLatencySec %j, offset %s ms → %s s (%s)', (ctx, offsetMs, want, label) => {
  const got = perceivedLatencySec(ctx, offsetMs);
  if (!(Math.abs(got - want) < 1e-9)) throw new Error('perceivedLatencySec ' + label + ': ' + got + ' != ' + want);
});
