// `.octave(n)` (src/notes.ts): a note moves by whole octaves, whatever plays it. Strudel's sound engine applies
// the octave to its synths only; here it goes into the note before any sound engine sees it.
import { expect, test } from 'vitest';
import { audioEventFromValue } from '../src/FeatureTracker.ts';
import { withOctave } from '../src/notes.ts';

test('the octave goes into the note and is taken off the value', () => {
  expect(withOctave({ note: 'a3', s: 'piano', octave: 1 })).toEqual({ note: 69, s: 'piano' });
  expect(withOctave({ note: 60, octave: -2 })).toEqual({ note: 36 });
  expect(withOctave({ note: 'c3', octave: 0 })).toEqual({ note: 48 });
});

test('a frequency is doubled for each octave', () => {
  expect(withOctave({ freq: 220, octave: 1 })).toEqual({ freq: 440 });
  expect(withOctave({ freq: 220, octave: -1 })).toEqual({ freq: 110 });
});

test('a value with no octave, or with nothing to move, is returned as it is', () => {
  const plain = { note: 'a3', s: 'piano' };
  expect(withOctave(plain)).toBe(plain);
  const drum = { s: 'bd', octave: 1 };
  expect(withOctave(drum)).toBe(drum);
  const odd = { note: 'a3', octave: 'x' };
  expect(withOctave(odd)).toBe(odd);
});

test('moving twice is moving once: the octave is used up', () => {
  expect(withOctave(withOctave({ note: 'a3', octave: 1 }))).toEqual({ note: 69 });
});

test('what the visuals are told is the note as it sounds', () => {
  expect(audioEventFromValue({ note: 'a3', s: 'piano', octave: 1 }, 0, 0.1, 0, 'triangle').midi).toBe(69);
});
