import { samples } from '@strudel/webaudio';
import { expect, test } from 'vitest';
import { evaluateSnippet } from '../src/index.ts';
import { renderPatternToPcm } from '../src/strudel/index.ts';

// `.octave(n)` moves a note by whole octaves whatever plays it: a synth, a sampled sound, a chord's notes.
// Strudel moves its synths only; this is where Cymal differs from it on purpose (LANGUAGE-REFERENCE.md).

/** A sine of `hz`, one second of it, as a WAV in a data: URL. */
function sineWav(hz, rate = 22050) {
  const bytes = new Uint8Array(44 + rate * 2);
  const view = new DataView(bytes.buffer);
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + rate * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, rate * 2, true);
  for (let i = 0; i < rate; i++) view.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 20000), true);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/** The pitch of what `code` renders: upward zero crossings a second, over its loud part. */
async function pitchOf(code) {
  const pcm = await renderPatternToPcm({ code: `setcps(1)\n${code}`, bpm: 120, bars: 1, tailSeconds: 0, sampleMaps: [] });
  const x = pcm.left;
  const from = Math.floor(pcm.sampleRate * 0.1);
  const to = Math.floor(pcm.sampleRate * 0.4);
  let crossings = 0;
  for (let i = from + 1; i < to; i++) if (x[i - 1] < 0 && x[i] >= 0) crossings++;
  return crossings / ((to - from) / pcm.sampleRate);
}

test('a synth moves by octaves, once', async () => {
  expect(await pitchOf('note("a3").s("sine")')).toBeCloseTo(220, -1);
  expect(await pitchOf('note("a3").s("sine").octave(1)')).toBeCloseTo(440, -1);
  expect(await pitchOf('note("a3").s("sine").octave(-1)')).toBeCloseTo(110, -1);
});

test('a sampled sound moves by octaves, as a synth does', async () => {
  await samples({ tone: { a3: sineWav(220) } });
  expect(await pitchOf('note("a3").s("tone")')).toBeCloseTo(220, -1);
  expect(await pitchOf('note("a3").s("tone").octave(1)')).toBeCloseTo(440, -1);
  expect(await pitchOf('note("a3").s("tone").octave(-1)')).toBeCloseTo(110, -1);
});

test('a chord\'s notes move by octaves too: .voicing() places the chord, the octave then moves each note', async () => {
  await samples({ tone: { a3: sineWav(220) } });
  const plain = await pitchOf('n("0").chord("Am7").voicing().s("tone")');
  expect(await pitchOf('n("0").chord("Am7").octave(1).voicing().s("tone")')).toBeCloseTo(plain * 2, -1);
});

// .voicing() does not read the octave (it is not one of @strudel/tonal's controls): it stays on the notes
test('.voicing() places a chord the same with an octave or without, and leaves the octave on its notes', () => {
  const values = (code) => evaluateSnippet(code).pattern.queryArc(0, 1).filter((h) => h.hasOnset()).map((h) => h.value);
  const plain = values('chord("Am7").voicing()');
  const withOctave = values('chord("Am7").octave(2).voicing()');
  expect(withOctave.map((v) => v.note)).toEqual(plain.map((v) => v.note));
  for (const value of withOctave) expect(value.octave).toBe(2);
  // picked one at a time with n, too
  expect(values('n("0 1").chord("Am7").octave(2).voicing()').map((v) => v.note)).toEqual(values('n("0 1").chord("Am7").voicing()').map((v) => v.note));
});
