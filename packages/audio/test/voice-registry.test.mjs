// The voice seam (docs/audio-engine-architecture.md, D8): which voice a VoiceRegistry hands a note to
import { expect, test } from 'vitest';
import { VoiceRegistry } from '../src/voiceRegistry.ts';

const note = (sound, bus = 'chord') => ({ sound, bus });

function recorder() {
  const calls = [];
  const voice = (label, result) => (n) => {
    calls.push(`${label}:${n.sound}`);
    return result;
  };
  return { calls, voice };
}

test('a note goes to the voice registered under its sound name, then to its bus, then to the default', () => {
  const { calls, voice } = recorder();
  const reg = new VoiceRegistry()
    .register(['bd', 'sbd'], voice('kick'))
    .fallback('bass', voice('bass'))
    .setDefault(voice('pad'));
  reg.play(note('bd', 'drums'));
  reg.play(note('sbd', 'drums'));
  reg.play(note('sawtooth', 'bass'));
  reg.play(note('whatever', 'lead'));
  expect(calls).toEqual(['kick:bd', 'kick:sbd', 'bass:sawtooth', 'pad:whatever']);
});

test('the sound name wins over the bus', () => {
  const { calls, voice } = recorder();
  const reg = new VoiceRegistry().register('piano', voice('piano')).fallback('lead', voice('lead'));
  reg.play(note('piano', 'lead'));
  expect(calls).toEqual(['piano:piano']);
});

test('interceptors get every note first, and a voice that declines passes it on', () => {
  const { calls, voice } = recorder();
  const has = new Set(['bd']);
  const reg = new VoiceRegistry()
    .intercept((n) => {
      calls.push(`bank?:${n.sound}`);
      return has.has(n.sound) ? undefined : false;
    })
    .register('bd', voice('kick'))
    .register('sd', voice('declines', false))
    .setDefault(voice('pad'));
  expect(reg.play(note('bd'))).toBe(true);
  expect(reg.play(note('sd'))).toBe(true);
  expect(calls).toEqual(['bank?:bd', 'bank?:sd', 'declines:sd', 'pad:sd']);
});

test('a note nobody takes is reported as not played', () => {
  const reg = new VoiceRegistry().register('bd', () => false);
  expect(reg.play(note('bd'))).toBe(false);
  expect(reg.play(note('hh'))).toBe(false);
});

test('register replaces, get returns, unregister removes, names lists', () => {
  const { calls, voice } = recorder();
  const b = voice('b');
  const reg = new VoiceRegistry().register('bd', voice('a')).register('bd', b).register('sd', voice('c'));
  reg.play(note('bd'));
  expect(calls).toEqual(['b:bd']);
  expect(reg.get('bd')).toBe(b);
  expect(reg.names().sort()).toEqual(['bd', 'sd']);
  reg.unregister('bd');
  expect(reg.has('bd')).toBe(false);
  expect(reg.get('bd')).toBeUndefined();
  expect(reg.play(note('bd'))).toBe(false);
});
