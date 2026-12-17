import { expect, test } from 'vitest';
import { evaluateSnippet } from '../src/index.ts';

// `.transpose`, which Cymal documents, as @strudel/tonal defines it
function notes(code) {
  const { pattern } = evaluateSnippet(code);
  return pattern.queryArc(0, 1).filter((h) => h.hasOnset()).map((h) => h.value.note);
}

test('adds semitones to numeric notes', () => {
  expect(notes('note("48 50").transpose(2)')).toEqual([50, 52]);
  expect(notes('note("48").transpose("3M")')).toEqual([52]);
});

test('keeps note names as names, spelled by the interval', () => {
  expect(notes('note("c3 e3").transpose(12)')).toEqual(['C4', 'E4']);
  expect(notes('note("c3").transpose("3m")')).toEqual(['Eb3']);
  expect(notes('note("c3").transpose(-1)')).toEqual(['B2']);
});

test('takes a patterned amount', () => {
  expect(notes('note("48 48").transpose("<0 7>")')).toEqual([48, 48]);
  const { pattern } = evaluateSnippet('note("48").transpose("<0 7>")');
  expect(pattern.queryArc(1, 2).filter((h) => h.hasOnset()).map((h) => h.value.note)).toEqual([55]);
});
