// A song's tempo as its code declares it (src/songTempo.ts), and what the feature tracker reports from it.
import { describe, expect, test } from 'vitest';
import { FeatureTracker } from '../src/FeatureTracker.ts';
import { beatsPerCycle, bpmOfCps, cpsOfBpm, declaredTempo } from '../src/songTempo.ts';

describe('beats per cycle', () => {
  test('setcps(bpm / 60 / beats) declares the beats', () => {
    expect(beatsPerCycle('setcps(184/60/8)\n$: s("bd")')).toBe(8);
    expect(beatsPerCycle('setcps( 240 / 60 / 7 )')).toBe(7);
    expect(beatsPerCycle('setcps(92.5/60/4)')).toBe(4);
  });

  test('setcpm(bpm / beats) declares the beats', () => {
    expect(beatsPerCycle('setcpm(184/8)')).toBe(8);
  });

  test('any other way of writing the tempo is 4 beats', () => {
    expect(beatsPerCycle('setcps(0.5)')).toBe(4);
    expect(beatsPerCycle('setcps(tempo/60/8)')).toBe(4);
    expect(beatsPerCycle('setcpm(30)')).toBe(4);
  });

  test('code without a tempo is 4 beats', () => {
    expect(beatsPerCycle('$: s("bd*4")')).toBe(4);
    expect(beatsPerCycle('')).toBe(4);
  });

  test('a commented-out tempo is not read', () => {
    expect(beatsPerCycle('// setcps(184/60/8)\nsetcps(120/60/4)')).toBe(4);
    expect(beatsPerCycle('setcps(120/60/4) // was setcps(184/60/8)')).toBe(4);
  });

  test('the last tempo wins, as it does when the code runs', () => {
    expect(beatsPerCycle('setcps(120/60/4)\nsetcps(184/60/8)')).toBe(8);
  });
});

describe('declared tempo', () => {
  test('reads the BPM, the beats and the cycle speed', () => {
    expect(declaredTempo('setcps(184/60/8)')).toEqual({ bpm: 184, beatsPerCycle: 8, cps: 184 / 60 / 8 });
    expect(declaredTempo('setcpm(90/6)')).toEqual({ bpm: 90, beatsPerCycle: 6, cps: 90 / 6 / 60 });
  });

  test('nothing when the code does not write its tempo as bpm and beats', () => {
    expect(declaredTempo('setcps(0.5)')).toBeNull();
    expect(declaredTempo('$: s("bd")')).toBeNull();
  });
});

describe('bpm and cycle speed', () => {
  test('convert with the beats per cycle', () => {
    expect(bpmOfCps(184 / 60 / 8, 8)).toBeCloseTo(184);
    expect(cpsOfBpm(184, 8)).toBeCloseTo(184 / 60 / 8);
    expect(bpmOfCps(0.5, 4)).toBe(120);
  });
});

describe('feature tracker', () => {
  test('reports the cycle speed from the BPM and the beats per cycle', () => {
    const tracker = new FeatureTracker(120);
    tracker.setBeatsPerCycle(8);
    const f = tracker.sample(1 / 60, 0, 0, 184, true, null, 0);
    expect(f.bpm).toBe(184);
    expect(f.cps).toBeCloseTo(184 / 60 / 8);
  });

  test('4 beats per cycle unless told', () => {
    const f = new FeatureTracker(120).sample(1 / 60, 0, 0, 120, true, null, 0);
    expect(f.cps).toBeCloseTo(0.5);
  });

  test('the beat phase counts real beats', () => {
    const tracker = new FeatureTracker(120);
    tracker.setBeatsPerCycle(8);
    // 1/16 of an 8-beat cycle is half a beat
    expect(tracker.sample(1 / 60, 0, 0, 184, true, null, 1 / 16).beatPhase).toBeCloseTo(0.5);
    expect(tracker.beatPhaseAt(1 / 16)).toBeCloseTo(0.5);
  });

  test('without a cycle from the scheduler, the cycle advances at the cycle speed', () => {
    const tracker = new FeatureTracker(120);
    tracker.setBeatsPerCycle(8);
    const f = tracker.sample(1, 0, 0, 240, true, null);
    expect(f.cycle).toBeCloseTo(0.5); // 240 BPM / 8 beats = 30 cycles a minute
  });
});
