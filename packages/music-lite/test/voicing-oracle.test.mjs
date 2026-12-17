// On its own page: importing @strudel/tonal registers its own voicing(), so our PatternParser is sampled first
// and nothing else in the package runs after the import.
import { noteToMidi } from '@cymal/audio';
import { chord } from '@strudel/core';
import { test } from 'vitest';
import { evaluatePattern } from '../src/strudel/index.ts';

test('chord voicings align with the real @strudel/tonal (devDependency only, never bundled in src/)', async () => {
  const ORACLE_CHORDS = ['Am', 'F', 'C', 'G', 'E', 'Dm', 'Em'];
  const ourVoicings = {};
  for (const sym of ORACLE_CHORDS) {
    ourVoicings[sym] = evaluatePattern('chord("' + sym + '").voicing()')
      .pattern.queryArc(0, 1)
      .filter((h) => h.hasOnset())
      .map((h) => noteToMidi(h.value.note))
      .sort((a, b) => a - b);
  }

  // Now load the real @strudel/tonal oracle and compare!
  const oracle = await import('@strudel/tonal');
  let exactMatches = 0;
  let totalOracleNotes = 0;
  let totalAbsSemitoneErr = 0;
  const oracleDiff = {};
  for (const sym of ORACLE_CHORDS) {
    const expected = oracle
      .voicing(chord(sym))
      .queryArc(0, 1)
      .filter((h) => h.hasOnset())
      .map((h) => noteToMidi(h.value.note))
      .sort((a, b) => a - b);
    const actual = ourVoicings[sym];
    oracleDiff[sym] = { actual, oracle: expected };
    const expPcs = [...new Set(expected.map((m) => m % 12))].sort((a, b) => a - b);
    const actPcs = [...new Set(actual.map((m) => m % 12))].sort((a, b) => a - b);
    if (JSON.stringify(actPcs) !== JSON.stringify(expPcs)) {
      throw new Error('Pitch-class mismatch vs @strudel/tonal for ' + sym + ': got ' + JSON.stringify(actPcs) + ', oracle ' + JSON.stringify(expPcs));
    }
    const expSet = new Set(expected);
    for (let i = 0; i < expected.length; i++) {
      totalOracleNotes++;
      if (expSet.has(actual[i])) exactMatches++;
      totalAbsSemitoneErr += Math.abs((actual[i] ?? expected[i]) - expected[i]);
    }
  }
  const matchRatio = exactMatches / totalOracleNotes;
  const meanSemitoneErr = totalAbsSemitoneErr / totalOracleNotes;
  if (matchRatio < 0.85 || meanSemitoneErr > 1.5) {
    throw new Error(
      '@strudel/tonal oracle voicing alignment below threshold: matchRatio=' +
        (matchRatio * 100).toFixed(1) +
        '% (need >=85%), meanErr=' +
        meanSemitoneErr.toFixed(2) +
        'st (need <=1.5st) | diff=' +
        JSON.stringify(oracleDiff),
    );
  }
  console.log(`voicing alignment: ${(matchRatio * 100).toFixed(1)}% exact, mean error ${meanSemitoneErr.toFixed(2)} st`);
});
