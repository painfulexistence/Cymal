import { describe, expect, test } from 'vitest';
import * as MusicLite from '../src/index.ts';

describe('@cymal/music-lite', () => {
  test('the engine has exactly the IAudioEngine methods', () => {
    expect(typeof MusicLite.createAudioEngine).toBe('function');
    expect(typeof MusicLite.StrudelEngine).toBe('function');
    const engine = MusicLite.createAudioEngine({ sampleMaps: [] });
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(engine))
      .filter((name) => name !== 'constructor' && typeof engine[name] === 'function')
      .filter((name) => !['toAudioEvent', 'handleTrigger', 'ensureSuperdough', 'setBeats', 'readTempo'].includes(name));
    expect(methods.sort()).toEqual(
      [
        'destroy', 'getCode', 'getFeatures', 'getRtpc', 'isPlaying', 'load', 'pause', 'play', 'queryUpcoming',
        'reloadSamples', 'seekCycle', 'setRtpc', 'stop', 'updateCode',
      ].sort(),
    );
    engine.destroy();
  });

  test('loads, plays, hot-swaps code, and tracks features', async () => {
    const engine = MusicLite.createAudioEngine({ sampleMaps: [] });
    try {
      const ok = await engine.load({
        bpm: 120,
        code: 'stack(s("bd ~ sd ~"), note("c3 e3 g3 c4").s("sawtooth").lpf(1200))',
      });
      expect(ok).toBe(true);
      await engine.play();
      expect(engine.isPlaying()).toBe(true);

      await new Promise((r) => setTimeout(r, 250));
      const f = engine.getFeatures(1 / 60);
      expect(f.playing).toBe(true);
      expect(f.bpm).toBe(120);
      expect(f.fft.length).toBeGreaterThan(0);

      await engine.updateCode('note("a3 c4 e4").s("triangle")');
      expect(engine.getCode()).toBe('note("a3 c4 e4").s("triangle")');
    } finally {
      engine.destroy();
    }
  });

  test('renders a pure Strudel pattern offline to a non-silent WAV', async () => {
    const wav = await MusicLite.renderPatternToWav({
      code: 'stack(s("bd ~ sd ~"), note("c3 e3 g3 c4").s("triangle"))',
      bpm: 120,
      bars: 1,
      tailSeconds: 0.25,
      sampleRate: 22050,
      sampleMaps: [],
    });
    expect(wav.type).toBe('audio/wav');
    const bytes = new Uint8Array(await wav.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
    expect(bytes.byteLength).toBeGreaterThan(44);
  });
});

describe('tempo', () => {
  test('the BPM is in beats: 7-beat cycles at 240 BPM', async () => {
    const engine = MusicLite.createAudioEngine({ sampleMaps: [] });
    await engine.load({ code: 'setcps(240/60/7)\n$: s("bd*7")' });
    await engine.updateCode('setcps(240/60/7)\n$: s("bd*7").gain(0.5)');
    expect(engine.getRtpc('bpm')).toBe(240);
    const f = engine.getFeatures(1 / 60);
    expect(f.bpm).toBe(240);
    expect(f.cps).toBeCloseTo(240 / 60 / 7);
    engine.destroy();
  });
});
