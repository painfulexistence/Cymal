import { expect, test } from 'vitest';
import { evaluateSnippet } from '../src/index.ts';

// `.scale`, as @strudel/tonal defines it: a step becomes a note, and the step is gone
function values(code, from = 0, to = 1) {
  const { pattern } = evaluateSnippet(code);
  return pattern.queryArc(from, to).filter((h) => h.hasOnset()).map((h) => h.value);
}

test('a step in n becomes a note of the scale, below the root too', () => {
  expect(values('n("0 2 4 7").scale("D2:minor")').map((v) => v.note)).toEqual([38, 41, 45, 50]);
  expect(values('n("-2 -4").scale("D2:minor")').map((v) => v.note)).toEqual([34, 31]);
});

// Superdough reads n as a waveform's count of partials (sawtooth, triangle, square) and as which sample of a
// sound: a step left there made a negative one throw (a Float32Array of -2) and a positive one change the timbre
test('the step does not stay in n, where the synth would take it for something else', () => {
  for (const value of values('n("<0 0 -2 -4>").scale("D2:minor").s("sawtooth")', 0, 4)) {
    expect(value).not.toHaveProperty('n');
    expect(value.s).toBe('sawtooth');
  }
  expect(values('n("3").scale("C4:major").s("marimba").gain(0.5)')).toEqual([{ note: 65, s: 'marimba', gain: 0.5 }]);
});

test('a value with no step is left as it is', () => {
  expect(values('s("bd hh").scale("C:major")')).toEqual([{ s: 'bd' }, { s: 'hh' }]);
});

// What it was found by: Ink Bloom's bass, n("<0 0 -2 -4>").scale("D2:minor").s("sawtooth"), silent on two notes
test('a step below the root sounds on a waveform synth, like the note it stands for', async () => {
  const { renderPatternToPcm } = await import('../src/strudel/index.ts');
  const peak = async (code) => {
    const pcm = await renderPatternToPcm({ code, bpm: 120, bars: 1, tailSeconds: 0.1, sampleMaps: [] });
    let max = 0;
    for (const x of pcm.left) max = Math.max(max, Math.abs(x));
    return max;
  };
  const asNote = await peak('note(34).s("sawtooth")');
  expect(asNote).toBeGreaterThan(0.01);
  expect(await peak('n("-2").scale("D2:minor").s("sawtooth")')).toBeCloseTo(asNote, 3);
  // and a step above it is the whole waveform, not one cut down to that many partials
  expect(await peak('n("2").scale("D2:minor").s("sawtooth")')).toBeCloseTo(await peak('note(41).s("sawtooth")'), 3);
});
