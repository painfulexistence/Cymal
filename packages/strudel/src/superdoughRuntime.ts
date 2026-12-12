/// <reference path="./strudel.d.ts" />
import type { StrudelPattern } from '@strudel/core';
import {
  getAudioContext,
  getSampleBuffer,
  initAudio,
  registerSound,
  registerSynthSounds,
  registerZZFXSounds,
  samples,
  setAudioContext,
  soundMap,
} from '@strudel/webaudio';
import { hasAudioWorklet, noteToMidi, warnNoAudioWorklet } from '@cymal/audio';

/** Superdough's one boot per page, and the live context it runs on (offline export swaps the global one). */
let boot: Promise<void> | null = null;
let liveContext: AudioContext | null = null;
let sharedNoiseBuf: AudioBuffer | null = null;

/**
 * Strudel's official sample maps (drum machines, Salamander piano, Dirt-Samples), as felixroos/dough-samples
 * publishes them. Pass them, with an app's own maps if it has some, as `sampleMaps`.
 */
export const DEFAULT_STRUDEL_SAMPLE_MAPS: readonly string[] = [
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/piano.json',
  'https://raw.githubusercontent.com/felixroos/dough-samples/main/Dirt-Samples.json',
];

export interface StrudelAdapterOptions {
  /**
   * Sample maps to load: URLs of Strudel sample-map JSON, e.g. `DEFAULT_STRUDEL_SAMPLE_MAPS` plus an app's own.
   * Only their names are fetched up front; each sample downloads when played. Sounds no map provides fall back
   * to this repo's synthesized voices (`registerOfflineFallbacks`). Default: none.
   */
  sampleMaps?: readonly string[];
  /**
   * The page's shared `AudioContext`, owned by the app (as pixi-effect runs on the app's renderer), so music
   * and sound effects share one unlock, one iOS reconnect and one clock. The engine never closes it.
   * Superdough boots once per page: pass it to the first engine. Omit it and Superdough makes its own.
   *
   * Its `latencyHint` is the app's call: `'playback'` buffers more and costs less power (music, longer
   * sessions on phones), `'interactive'` answers a tap sooner (hit sounds, games) at more CPU and battery.
   */
  context?: AudioContext;
}

/** Each sample map is fetched once per page (a failed one is not retried). */
const sampleMapLoads = new Map<string, Promise<void>>();

function loadSampleMaps(urls: readonly string[]): Promise<void> {
  return Promise.allSettled(
    urls.map((url) => {
      let load = sampleMapLoads.get(url);
      if (!load) {
        load = samples(url);
        sampleMapLoads.set(url, load);
      }
      return load;
    }),
  ).then(() => undefined);
}

/**
 * Boot Superdough once per page and register every sound a song can name: built-in synths, ZZFX, the
 * official sample maps (optional) and this repo's fallbacks (`pad`, offline drums). Live playback and
 * offline export both go through here, so an export renders with exactly the sounds playback uses.
 * `sampleWaitMs` caps the wait for the sample maps (live playback must not stall; an export can wait).
 */
export async function bootSuperdough(
  opts: {
    sampleMaps?: readonly string[];
    sampleWaitMs?: number;
    context?: AudioContext;
  } = {},
): Promise<AudioContext> {
  if (!boot) {
    if (!hasAudioWorklet()) warnNoAudioWorklet();
    const ctx = opts.context ?? new AudioContext({ latencyHint: 'playback' });
    liveContext = ctx;
    setAudioContext(ctx);
    boot = (async () => {
      await initAudio({ multiChannelOrbits: true });
      registerSynthSounds();
      registerZZFXSounds();
    })().catch((err: unknown) => {
      // Let a later call try again
      boot = null;
      liveContext = null;
      throw err;
    });
  } else if (opts.context && opts.context !== liveContext) {
    throw new Error(
      '[strudel] Superdough already runs on another AudioContext: pass the shared context to the first engine, before it boots.',
    );
  }
  await boot;
  const maps = opts.sampleMaps ?? [];
  if (maps.length > 0) {
    const wait = opts.sampleWaitMs ?? Infinity;
    await (Number.isFinite(wait)
      ? Promise.race([loadSampleMaps(maps), new Promise<void>((resolve) => setTimeout(resolve, wait))])
      : loadSampleMaps(maps));
  }
  // Register offline synth/drum fallbacks after default sample manifests (and keep custom `pad` synth)
  registerOfflineFallbacks();
  return getAudioContext();
}

/**
 * Pre-fetch and decode all unique sample buffers referenced in the first 4 cycles of `pattern`
 * so the first 1–2 bars never drop notes while waiting for lazy HTTP sample downloads.
 */
export async function prewarmPatternSamples(pattern: StrudelPattern, timeoutMs = 2500): Promise<void> {
  if (!pattern?.queryArc) return;
  const dict = (soundMap?.get?.() ?? {}) as Record<string, { data?: { type?: string; samples?: unknown } }>;
  const haps = pattern.queryArc(0, 4);
  const seen = new Set<string>();
  const tasks: Promise<unknown>[] = [];

  for (const hap of haps) {
    if (!hap.hasOnset()) continue;
    const val = (hap.value ?? {}) as Record<string, unknown>;
    const rawS = typeof val.s === 'string' ? val.s : '';
    if (!rawS) continue;
    const rawBank = typeof val.bank === 'string' ? val.bank : '';
    const normS = rawS.toLowerCase().replace(/\s+/g, '_');
    const normBank = rawBank.toLowerCase().replace(/\s+/g, '_');
    const key = normBank && dict[`${normBank}_${normS}`] ? `${normBank}_${normS}` : normS;
    const entry = dict[key];
    if (entry?.data?.type !== 'sample' || !entry.data.samples) continue;

    const dedup = `${key}|${String(val.n ?? 0)}|${String(val.note ?? '')}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);
    tasks.push(getSampleBuffer({ ...val, s: key }, entry.data.samples).catch(() => undefined));
  }

  if (tasks.length === 0) return;
  await Promise.race([
    Promise.allSettled(tasks),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

function getSharedNoise(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuf && sharedNoiseBuf.sampleRate === ctx.sampleRate) return sharedNoiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.7);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  sharedNoiseBuf = buf;
  return buf;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Registers clean offline synth/drum fallbacks on Superdough (only if not already provided
 * by an external sample pack) so both standard Strudel patterns AND song.json voices
 * (`pad`, `bass`, `arp`, `bd`, `sd`, `rim`, `hh`, `crash`, `fm`) work 100% offline.
 */
export function registerOfflineFallbacks(): void {
  const existing = soundMap?.get?.() ?? {};

  if (!existing.bd) {
    registerSound(
      'bd',
      (t, _val, onended) => {
        const ctx = getAudioContext();
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.85, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        osc.connect(g);
        osc.onended = () => onended();
        osc.start(t);
        osc.stop(t + 0.34);
        return { node: g, stop: (end: number) => osc.stop(Math.max(t + 0.01, end)) };
      },
      { type: 'synth', prebake: true },
    );
  }

  if (!existing.rim) {
    registerSound(
      'rim',
      (t, _val, onended) => {
        const ctx = getAudioContext();
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(840, t);
        osc.frequency.exponentialRampToValueAtTime(410, t + 0.024);
        bp.type = 'bandpass';
        bp.frequency.value = 1450;
        bp.Q.value = 2.4;
        g.gain.setValueAtTime(0.6, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
        osc.connect(bp);
        bp.connect(g);
        osc.onended = () => onended();
        osc.start(t);
        osc.stop(t + 0.07);
        return { node: g, stop: (end: number) => osc.stop(Math.max(t + 0.01, end)) };
      },
      { type: 'synth', prebake: true },
    );
  }

  if (!existing.sd) {
    registerSound(
      'sd',
      (t, _val, onended) => {
        const ctx = getAudioContext();
        const out = ctx.createGain();
        const body = ctx.createOscillator();
        const bg = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(195, t);
        body.frequency.exponentialRampToValueAtTime(118, t + 0.09);
        bg.gain.setValueAtTime(0.45, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        body.connect(bg);
        bg.connect(out);
        body.start(t);
        body.stop(t + 0.15);

        const src = ctx.createBufferSource();
        src.buffer = getSharedNoise(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1850;
        bp.Q.value = 0.65;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.001, t);
        ng.gain.linearRampToValueAtTime(0.55, t + 0.004);
        ng.gain.setValueAtTime(0.35, t + 0.14);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        src.onended = () => onended();
        src.start(t);
        src.stop(t + 0.24);
        return {
          node: out,
          stop: (end: number) => {
            body.stop(Math.max(t + 0.01, end));
            src.stop(Math.max(t + 0.01, end));
          },
        };
      },
      { type: 'synth', prebake: true },
    );
  }

  for (const [key, hpHz, decay] of [
    ['hh', 7600, 0.06],
    ['oh', 6200, 0.24],
    ['crash', 4200, 0.45],
  ] as const) {
    if (!existing[key]) {
      registerSound(
        key,
        (t, _val, onended) => {
          const ctx = getAudioContext();
          const src = ctx.createBufferSource();
          src.buffer = getSharedNoise(ctx);
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = hpHz;
          const g = ctx.createGain();
          g.gain.setValueAtTime(key === 'crash' ? 0.36 : 0.26, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + decay);
          src.connect(hp);
          hp.connect(g);
          src.onended = () => onended();
          src.start(t);
          src.stop(t + decay + 0.03);
          return { node: g, stop: (end: number) => src.stop(Math.max(t + 0.01, end)) };
        },
        { type: 'synth', prebake: true },
      );
    }
  }

  // Lush detuned chorus pad (`s("pad")`) for ambient/slushwave/vaporwave songs
  // Always override Dirt-Samples' unpitched `pad` bank with our pitched chorus synth
  registerSound(
    'pad',
    (t, val, onended) => {
      const ctx = getAudioContext();
      const hz = midiToHz(noteToMidi(val.note ?? 60));
      const dur = Math.max(0.8, Number(val.duration ?? 1.2));
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + Math.min(0.35, dur * 0.28));
      g.gain.setValueAtTime(0.2, t + dur * 0.78);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.3);

      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'triangle';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(hz, t);
      oscB.frequency.setValueAtTime(hz, t);
      oscA.detune.setValueAtTime(-10, t);
      oscB.detune.setValueAtTime(10, t);
      oscA.connect(g);
      oscB.connect(g);
      oscA.onended = () => onended();
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + dur + 0.34);
      oscB.stop(t + dur + 0.34);
      return {
        node: g,
        stop: (end: number) => {
          oscA.stop(Math.max(t + 0.01, end));
          oscB.stop(Math.max(t + 0.01, end));
        },
      };
    },
    { type: 'synth', prebake: true },
  );

  if (!existing.bass) {
    registerSound(
      'bass',
      (t, val, onended) => {
        const ctx = getAudioContext();
        const hz = midiToHz(noteToMidi(val.note ?? 48));
        const dur = Math.max(0.25, Number(val.duration ?? 0.5));
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.5, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.1);
        osc.connect(g);
        osc.onended = () => onended();
        osc.start(t);
        osc.stop(t + dur + 0.14);
        return { node: g, stop: (end: number) => osc.stop(Math.max(t + 0.01, end)) };
      },
      { type: 'synth', prebake: true },
    );
  }

  for (const key of ['fm', 'arp', 'melody', 'piano'] as const) {
    if (!existing[key]) {
      registerSound(
        key,
        (t, val, onended) => {
          const ctx = getAudioContext();
          const hz = midiToHz(noteToMidi(val.note ?? 60));
          const dur = Math.max(0.25, Number(val.duration ?? 0.5));
          const car = ctx.createOscillator();
          const mod = ctx.createOscillator();
          const mg = ctx.createGain();
          car.type = 'sine';
          mod.type = 'sine';
          car.frequency.setValueAtTime(hz, t);
          mod.frequency.setValueAtTime(hz * (key === 'fm' ? 3 : 2), t);
          mg.gain.setValueAtTime(hz * (key === 'fm' ? 1.6 : 0.8), t);
          mg.gain.exponentialRampToValueAtTime(1, t + Math.min(0.28, dur * 0.7));
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.32, t + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.25);
          mod.connect(mg);
          mg.connect(car.frequency);
          car.connect(g);
          car.onended = () => onended();
          mod.start(t);
          car.start(t);
          mod.stop(t + dur + 0.27);
          car.stop(t + dur + 0.27);
          return {
            node: g,
            stop: (end: number) => {
              mod.stop(Math.max(t + 0.01, end));
              car.stop(Math.max(t + 0.01, end));
            },
          };
        },
        { type: 'synth', prebake: true },
      );
    }
  }
}
