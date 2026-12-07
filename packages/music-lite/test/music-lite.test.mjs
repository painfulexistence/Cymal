import { describe, expect, test } from 'vitest';
import * as MusicLite from '../src/index.ts';

describe('@cymal/music-lite', () => {
  test('exposes pure Strudel surface without vocal or WebAudioAdapter APIs', () => {
    expect(typeof MusicLite.createAudioEngine).toBe('function');
    expect(typeof MusicLite.StrudelAdapter).toBe('function');
    expect('WebAudioAdapter' in MusicLite).toBe(false);
    expect('VocalBankPlayer' in MusicLite).toBe(false);
    expect('extractVocalScoreFromCode' in MusicLite).toBe(false);
    expect('extractVocalScoreAsync' in MusicLite).toBe(false);

    const engine = MusicLite.createAudioEngine({ loadDefaultSamples: false });
    expect('setVocalPitchMode' in engine).toBe(false);
    expect('getVocalPitchMode' in engine).toBe(false);
    engine.destroy();
  });

  test('loads, plays, hot-swaps code, and tracks features', async () => {
    const engine = MusicLite.createAudioEngine({ loadDefaultSamples: false });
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
      loadDefaultSamples: false,
    });
    expect(wav.type).toBe('audio/wav');
    const bytes = new Uint8Array(await wav.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
    expect(bytes.byteLength).toBeGreaterThan(44);
  });
});
