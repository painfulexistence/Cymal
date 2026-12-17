// One-shot sound effects on a context the caller owns (#194): the sample player and the procedural voices
import { expect, test, vi } from 'vitest';
import { OneShotPlayer, registerOneShotVoices } from '../src/oneShotVoices.ts';
import { SamplePlayer } from '../src/samplePlayer.ts';
import { encodeChannelsToWav } from '../src/wavEncoder.ts';

const RATE = 44100;

/** Renders `seconds` of what `build` plays on an offline context, and returns the samples. */
async function render(seconds, build) {
  const ctx = new OfflineAudioContext(1, RATE * seconds, RATE);
  await build(ctx);
  return (await ctx.startRendering()).getChannelData(0);
}

/** Peak level of `data` between two times in seconds. */
function peak(data, from, to) {
  let max = 0;
  for (let i = Math.floor(from * RATE); i < Math.floor(to * RATE); i++) max = Math.max(max, Math.abs(data[i]));
  return max;
}

/** A URL of a 50 ms WAV of a 440 Hz sine. */
function sampleUrl() {
  const data = Float32Array.from({ length: RATE * 0.05 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / RATE));
  return URL.createObjectURL(new Blob([encodeChannelsToWav([data], RATE)], { type: 'audio/wav' }));
}

test('tone sounds for its duration at its gain, then is silent', async () => {
  const data = await render(0.5, (ctx) => {
    new OneShotPlayer(ctx).play('tone', { duration: 0.1, gain: 0.5, params: { freq: 440, endFreq: 880 } });
  });
  expect(peak(data, 0, 0.1)).toBeGreaterThan(0.3);
  expect(peak(data, 0, 0.1)).toBeLessThanOrEqual(0.5);
  expect(peak(data, 0.15, 0.5)).toBe(0);
});

test('delay moves the onset, and attack fades it in', async () => {
  const data = await render(0.5, (ctx) => {
    new OneShotPlayer(ctx).play('tone', { duration: 0.2, gain: 0.5, delay: 0.1, params: { freq: 440, attack: 0.05 } });
  });
  expect(peak(data, 0, 0.09)).toBe(0);
  expect(peak(data, 0.1, 0.105)).toBeLessThan(0.1);
  expect(peak(data, 0.14, 0.16)).toBeGreaterThan(0.3);
});

test('noise sounds past the length of its buffer, then stops', async () => {
  const data = await render(2, (ctx) => {
    new OneShotPlayer(ctx).play('noise', { duration: 1.5, gain: 0.5, params: { cutoff: 8000 } });
  });
  expect(peak(data, 0, 0.1)).toBeGreaterThan(0.05);
  // Past the one-second buffer the envelope is low, but the noise still plays
  expect(peak(data, 1.05, 1.2)).toBeGreaterThan(0);
  expect(peak(data, 1.6, 2)).toBe(0);
});

test('arpeggio plays its tones one step apart', async () => {
  const data = await render(0.5, (ctx) => {
    new OneShotPlayer(ctx).play('arpeggio', { duration: 0.05, gain: 0.5, params: { freqs: [440, 660, 880], step: 0.1 } });
  });
  for (const onset of [0, 0.1, 0.2]) {
    expect(peak(data, onset, onset + 0.02)).toBeGreaterThan(0.2);
    expect(peak(data, onset + 0.06, onset + 0.09)).toBe(0);
  }
});

test('a sound of the app is one more voice in the registry, and an unknown sound is not played', async () => {
  const voice = vi.fn();
  const ctx = new OfflineAudioContext(1, RATE, RATE);
  const player = new OneShotPlayer(ctx, { voices: registerOneShotVoices().register('laser', voice) });
  expect(player.play('laser', { duration: 0.2, gain: 0.7, params: { power: 3 } })).toBe(true);
  expect(voice.mock.calls[0][0]).toMatchObject({ sound: 'laser', duration: 0.2, gain: 0.7, params: { power: 3 } });
  expect(player.play('nothing')).toBe(false);
});

test('a preloaded sample plays at its volume into the given output', async () => {
  const url = sampleUrl();
  const ctx = new AudioContext();
  await ctx.resume();
  const analyser = ctx.createAnalyser();
  const player = new SamplePlayer(ctx, analyser);
  expect(player.has(url)).toBe(false);
  expect(await player.preload(url)).toBeInstanceOf(AudioBuffer);
  expect(player.has(url)).toBe(true);
  expect(player.play(url, { volume: 0.5 })).toBe(true);

  // The loudest the analyser hears over the 50 ms of the sample
  const frame = new Float32Array(analyser.fftSize);
  let level = 0;
  for (let i = 0; i < 20; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    analyser.getFloatTimeDomainData(frame);
    level = Math.max(level, ...frame.map(Math.abs));
  }
  expect(level).toBeGreaterThan(0.2);
  expect(level).toBeLessThan(0.3);
  await ctx.close();
});

test('a sample is silent while the context is not running, and on the play that starts its decode', async () => {
  const url = sampleUrl();
  const ctx = new AudioContext();
  await ctx.suspend();
  const player = new SamplePlayer(ctx);
  await player.preload(url);
  expect(player.play(url)).toBe(false);

  await ctx.resume();
  const fresh = new SamplePlayer(ctx);
  expect(fresh.play(url)).toBe(false);
  await fresh.preload(url);
  expect(fresh.play(url)).toBe(true);
  await ctx.close();
});

test('a sample that cannot be loaded warns once and stays silent', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const ctx = new AudioContext();
  await ctx.resume();
  const player = new SamplePlayer(ctx);
  expect(await player.preload('/no-such-sample.wav')).toBe(null);
  expect(await player.preload('/no-such-sample.wav')).toBe(null);
  expect(player.play('/no-such-sample.wav')).toBe(false);
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
  await ctx.close();
});
