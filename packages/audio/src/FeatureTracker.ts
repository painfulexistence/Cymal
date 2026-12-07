import type { Cyclist, StrudelHap } from '@strudel/core';
import type { AudioFeatures, AudioNoteEvent, AudioNoteFilter, AudioScheduledEvent, OrbitFeature } from './AudioEngine';
import { classifyBus, noteToMidi } from './PatternParser';

export function extractAudioEvent(
  hap: StrudelHap,
  targetTime: number,
  startedAt: number,
  duration: number,
  defaultVoice: string,
): AudioScheduledEvent {
  const wholeBegin = typeof hap.whole?.begin === 'object' ? hap.whole.begin.valueOf() : Number(hap.whole?.begin ?? 0);
  return audioEventFromValue((hap.value ?? {}) as Record<string, unknown>, targetTime - startedAt, duration, wholeBegin, defaultVoice);
}

/** `extractAudioEvent` for a plain hap value (e.g. an `OfflineHap`), at `time` seconds of song time. */
export function audioEventFromValue(
  val: Record<string, unknown>,
  time: number,
  duration: number,
  wholeBegin: number,
  defaultVoice: string,
): AudioScheduledEvent {
  const voice = String(val.s ?? defaultVoice);
  const rawGain = typeof val.gain === 'number' ? val.gain : Number(val.gain ?? 0.6);
  const gain = Number.isFinite(rawGain) ? Math.max(0, Math.min(1, rawGain)) : 0.6;
  const midi = val.note !== undefined ? noteToMidi(val.note) : undefined;
  const bus = classifyBus(voice, midi, val.chord !== undefined);
  const rawOrbit = val.orbit !== undefined ? Number(val.orbit) : 0;
  const orbit = Number.isFinite(rawOrbit) ? Math.floor(rawOrbit) : 0;
  const rawPan = val.pan !== undefined ? Number(val.pan) : 0.5;
  const pan = Number.isFinite(rawPan) ? Math.max(0, Math.min(1, rawPan)) : 0.5;
  const barIndex = ((Math.floor(wholeBegin) % 4) + 4) % 4;

  return {
    time: Math.max(0, time),
    duration: Math.max(0.01, duration),
    voice,
    bus,
    orbit,
    midi,
    gain,
    pan,
    barIndex,
  };
}

/** Cap on automatic output-latency compensation: a bogus browser estimate must not shift visuals by seconds. */
export const MAX_OUTPUT_LATENCY_SEC = 0.5;

/**
 * How long after `ctx.currentTime` a sample actually leaves the speaker: the context's own processing
 * latency plus the output device's. Strudel schedules against `currentTime`, so without this correction
 * the visuals run ahead of what the listener hears, by 10-40 ms on wired output and 150 ms or more on
 * Bluetooth. `offsetMs` is the user's manual calibration on top (can be negative).
 */
export function perceivedLatencySec(
  ctx: { baseLatency?: number; outputLatency?: number },
  offsetMs = 0,
): number {
  const finite = (v: number | undefined) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const auto = Math.min(MAX_OUTPUT_LATENCY_SEC, finite(ctx.baseLatency) + finite(ctx.outputLatency));
  const manual = Number.isFinite(offsetMs) ? offsetMs / 1000 : 0;
  return Math.max(0, Math.min(1, auto + manual));
}

/** The position on the audio clock that the listener is hearing right now (`currentTime` minus output latency). */
export function audibleNow(
  ctx: { currentTime: number; baseLatency?: number; outputLatency?: number },
  offsetMs = 0,
): number {
  return ctx.currentTime - perceivedLatencySec(ctx, offsetMs);
}

/**
 * Note onsets of a pattern between two cycles, straight from Strudel's query. Used to zip lyrics onto the
 * notes the pattern really plays, so the notes stay the single source of truth for timing.
 */
export function queryPatternNotes(
  pattern: { queryArc?: (begin: number, end: number, state?: Record<string, unknown>) => StrudelHap[] },
  cps: number,
  fromCycle: number,
  toCycle: number,
  filter: AudioNoteFilter = {},
): AudioNoteEvent[] {
  if (!pattern.queryArc || !(toCycle > fromCycle)) return [];
  const eps = 1e-9;
  const num = (x: { valueOf(): number } | number | undefined) => (typeof x === 'object' ? x.valueOf() : Number(x ?? 0));
  const out: AudioNoteEvent[] = [];
  for (const hap of pattern.queryArc(fromCycle, toCycle, { _cps: cps })) {
    if (!hap.whole || !hap.hasOnset()) continue;
    const begin = num(hap.whole.begin);
    if (begin < fromCycle - eps || begin >= toCycle - eps) continue;
    hap.ensureObjectValue?.();
    const val = (hap.value ?? {}) as Record<string, unknown>;
    const rawOrbit = val.orbit !== undefined ? Number(val.orbit) : 0;
    const orbit = Number.isFinite(rawOrbit) ? Math.floor(rawOrbit) : 0;
    if (filter.orbit !== undefined && orbit !== filter.orbit) continue;
    out.push({
      beginCycle: begin,
      endCycle: num(hap.whole.end),
      sound: String(val.s ?? ''),
      bank: val.bank !== undefined ? String(val.bank) : undefined,
      orbit,
      midi: val.note !== undefined ? noteToMidi(val.note) : undefined,
    });
  }
  out.sort((a, b) => a.beginCycle - b.beginCycle);
  return out;
}

/**
 * Compute the exact musical cycle (bar) currently hitting the speaker from a running Strudel `Cyclist`.
 * Because `Cyclist` anchors `(num_cycles_at_cps_change, seconds_at_cps_change)` on every `setCps()`,
 * this value stays seamlessly phase-locked even when BPM is dragged live.
 */
export function computeCyclistCycle(cyclist: Cyclist | null, nowAudioTime: number, playing: boolean): number | undefined {
  if (!playing || !cyclist) return undefined;
  const cps = cyclist.cps;
  const baseSec = cyclist.seconds_at_cps_change;
  if (!cps || cps <= 0 || baseSec === undefined) return 0;
  const latency = cyclist.latency ?? 0.1;
  const baseCycles = cyclist.num_cycles_at_cps_change ?? 0;
  return Math.max(0, baseCycles + (nowAudioTime - baseSec - latency) * cps);
}

/**
 * Reposition a Strudel `Cyclist` scheduler to `targetCycle` (bar index) without restarting the AudioContext.
 */
export function seekCyclistToCycle(cyclist: Cyclist | null, targetCycle: number, nowAudioTime: number): void {
  if (!cyclist) return;
  const c = Math.max(0, targetCycle);
  const latency = cyclist.latency ?? 0.1;
  cyclist.lastBegin = c;
  cyclist.lastEnd = c;
  cyclist.num_cycles_at_cps_change = c;
  cyclist.num_ticks_since_cps_change = 0;
  cyclist.seconds_at_cps_change = nowAudioTime - latency;
}

/**
 * Query upcoming events from a running Strudel `Cyclist` over `[now, now + lookaheadSec]`,
 * returning timestamps in the `AudioFeatures.time` clock domain (`targetTime - startedAt`).
 */
export function queryCyclistUpcoming(
  cyclist: Cyclist | null,
  startedAt: number,
  nowAudioTime: number,
  lookaheadSec: number,
  playing: boolean,
  defaultVoice: string,
  fallbackQueue: readonly AudioScheduledEvent[],
): AudioScheduledEvent[] {
  if (!playing || !cyclist || lookaheadSec <= 0) return [];
  const pat = cyclist.pattern;
  const cps = cyclist.cps;
  const baseSec = cyclist.seconds_at_cps_change;
  if (!pat?.queryArc || !cps || cps <= 0 || baseSec === undefined) {
    const nowSong = Math.max(0, nowAudioTime - startedAt);
    return fallbackQueue.filter((ev) => ev.time >= nowSong && ev.time <= nowSong + lookaheadSec);
  }

  const latency = cyclist.latency ?? 0.1;
  const baseCycles = cyclist.num_cycles_at_cps_change ?? 0;
  const nowCycle = Math.max(0, baseCycles + (nowAudioTime - baseSec - latency) * cps);
  const endCycle = nowCycle + lookaheadSec * cps;
  const haps = pat.queryArc(nowCycle, endCycle, { _cps: cps, cyclist: 'lookahead' });
  const out: AudioScheduledEvent[] = [];

  for (const hap of haps) {
    if (!hap.hasOnset()) continue;
    const wholeBegin = typeof hap.whole?.begin === 'object' ? hap.whole.begin.valueOf() : Number(hap.whole?.begin ?? 0);
    const targetTime = (wholeBegin - baseCycles) / cps + baseSec + latency;
    if (targetTime < nowAudioTime - 0.005 || targetTime > nowAudioTime + lookaheadSec + 0.005) continue;
    const dur = (typeof hap.duration === 'number' && hap.duration > 0 ? hap.duration : 0.25) / cps;
    out.push(extractAudioEvent(hap, targetTime, startedAt, dur, defaultVoice));
  }

  out.sort((a, b) => a.time - b.time);
  return out;
}

const RING_CAPACITY = 256;
const RING_MASK = RING_CAPACITY - 1;

/**
 * Fixed-capacity power-of-2 ring buffer keeping scheduled events chronologically ordered
 * with O(1) monotonic push/shift and zero per-frame array allocations.
 */
export class EventRingBuffer {
  private readonly buf: (AudioScheduledEvent | undefined)[] = new Array(RING_CAPACITY);
  private head = 0;
  private count = 0;
  private dirty = false;

  get size(): number {
    return this.count;
  }

  peek(): AudioScheduledEvent | undefined {
    return this.count > 0 ? this.buf[this.head] : undefined;
  }

  shift(): AudioScheduledEvent | undefined {
    if (this.count === 0) return undefined;
    const ev = this.buf[this.head];
    this.buf[this.head] = undefined;
    this.head = (this.head + 1) & RING_MASK;
    this.count--;
    this.dirty = true;
    return ev;
  }

  pushSorted(ev: AudioScheduledEvent): void {
    // Drop oldest event in O(1) if ring is full
    if (this.count === RING_CAPACITY) {
      this.buf[this.head] = undefined;
      this.head = (this.head + 1) & RING_MASK;
      this.count--;
    }

    // Fast path: monotonic append (99% of Strudel scheduled events)
    if (this.count === 0 || this.buf[(this.head + this.count - 1) & RING_MASK]!.time <= ev.time) {
      this.buf[(this.head + this.count) & RING_MASK] = ev;
      this.count++;
      this.dirty = true;
      return;
    }

    // Out-of-order insertion: shift only the trailing slots in-place
    let offset = this.count;
    while (offset > 0) {
      const prevIdx = (this.head + offset - 1) & RING_MASK;
      const prev = this.buf[prevIdx]!;
      if (prev.time <= ev.time) break;
      this.buf[(this.head + offset) & RING_MASK] = prev;
      offset--;
    }
    this.buf[(this.head + offset) & RING_MASK] = ev;
    this.count++;
    this.dirty = true;
  }

  clear(): void {
    for (let i = 0; i < this.count; i++) {
      this.buf[(this.head + i) & RING_MASK] = undefined;
    }
    this.head = 0;
    this.count = 0;
    this.dirty = true;
  }

  /** Sync ring contents into a reusable contiguous array only when mutated (zero per-frame allocations). */
  syncInto(target: AudioScheduledEvent[]): void {
    if (!this.dirty) return;
    target.length = this.count;
    for (let i = 0; i < this.count; i++) {
      target[i] = this.buf[(this.head + i) & RING_MASK]!;
    }
    this.dirty = false;
  }
}

/** Where `FeatureTracker` reads FFT/waveform bytes: a live AnalyserNode, or a replay of rendered PCM. */
export type SpectrumSource = Pick<AnalyserNode, 'getByteFrequencyData' | 'getByteTimeDomainData'>;

/**
 * Shared frame-rate feature & envelope tracker used by audio engine adapters.
 * Consumes scheduled note/drum events in sync with song time, maintains per-orbit
 * state (`orbits`) plus the live `upcomingEvents` lookahead queue, and pulls FFT/waveform
 * data from an AnalyserNode without per-frame allocations.
 */
export class FeatureTracker {
  private readonly ring = new EventRingBuffer();
  private readonly upcomingView: AudioScheduledEvent[] = [];
  private readonly fft = new Uint8Array(128);
  private readonly waveform = new Uint8Array(256);
  private readonly orbits: Record<number, OrbitFeature> = {};
  readonly features: AudioFeatures;

  constructor(initialBpm: number) {
    this.features = {
      fft: this.fft,
      waveform: this.waveform,
      bass: 0,
      mid: 0,
      treble: 0,
      energy: 0,
      kick: 0,
      snare: 0,
      hat: 0,
      melody: 0,
      chordBus: 0,
      bassBus: 0,
      drumsBus: 0,
      leadBus: 0,
      orbits: this.orbits,
      upcomingEvents: this.upcomingView,
      barIndex: 0,
      cycle: 0,
      beatPhase: 0,
      bpm: initialBpm,
      time: 0,
      playing: false,
    };
  }

  /** Insert scheduled event keeping chronological order by `ev.time` (O(1) ring append in common case). */
  enqueue(ev: AudioScheduledEvent): void {
    this.ring.pushSorted(ev);
  }

  clear(resetCycle = false): void {
    this.ring.clear();
    this.ring.syncInto(this.upcomingView);
    if (resetCycle) {
      this.features.cycle = 0;
      this.features.beatPhase = 0;
      this.features.time = 0;
    }
  }

  /** Reset per-orbit map (e.g. when loading a different song). */
  resetOrbits(): void {
    for (const k of Object.keys(this.orbits)) {
      delete this.orbits[Number(k)];
    }
  }

  sample(
    dt: number,
    nowAudioTime: number,
    startedAt: number,
    bpm: number,
    playing: boolean,
    analyser: SpectrumSource | null,
    cycle?: number,
  ): AudioFeatures {
    const f = this.features;
    f.playing = playing;
    f.bpm = bpm;
    const songTime = playing ? Math.max(0, nowAudioTime - startedAt) : f.time;
    f.time = songTime;
    if (cycle !== undefined) {
      f.cycle = cycle;
      f.beatPhase = ((cycle * 4) % 1 + 1) % 1;
    } else if (playing) {
      f.cycle += (dt * bpm) / 240;
      f.beatPhase = ((f.cycle * 4) % 1 + 1) % 1;
    }

    while (this.ring.size > 0 && this.ring.peek()!.time <= songTime + 0.015) {
      const ev = this.ring.shift()!;
      if (ev.voice === 'bd' || ev.voice === 'sbd') f.kick = Math.max(f.kick, ev.gain);
      else if (ev.voice === 'sd' || ev.voice === 'rim') f.snare = Math.max(f.snare, ev.gain);
      else if (ev.voice === 'hh' || ev.voice === 'oh' || ev.voice === 'crash') f.hat = Math.max(f.hat, ev.gain);
      else if (ev.bus === 'lead' || ev.bus === 'chord') f.melody = Math.max(f.melody, ev.gain);

      if (ev.bus === 'chord') {
        f.chordBus = Math.min(1, Math.max(f.chordBus, ev.gain * 1.15));
        f.barIndex = ev.barIndex;
      } else if (ev.bus === 'bass') {
        f.bassBus = Math.min(1, Math.max(f.bassBus, ev.gain * 1.15));
        f.barIndex = ev.barIndex;
      } else if (ev.bus === 'drums') {
        f.drumsBus = Math.min(1, Math.max(f.drumsBus, ev.gain * 1.15));
      } else if (ev.bus === 'lead') {
        f.leadBus = Math.min(1, Math.max(f.leadBus, ev.gain * 1.15));
      }

      let orb = this.orbits[ev.orbit];
      if (!orb) {
        orb = { env: 0, midi: 0, pan: 0.5, voice: ev.voice };
        this.orbits[ev.orbit] = orb;
      }
      orb.env = Math.min(1, Math.max(orb.env, ev.gain * 1.15));
      if (ev.midi !== undefined) orb.midi = ev.midi;
      orb.pan = ev.pan;
      orb.voice = ev.voice;
    }

    this.ring.syncInto(this.upcomingView);

    const decay = (v: number, rate: number) => Math.max(0, v * Math.exp(-rate * dt));
    f.kick = decay(f.kick, 6.5);
    f.snare = decay(f.snare, 5.0);
    f.hat = decay(f.hat, 12.0);
    f.melody = decay(f.melody, 2.2);
    f.chordBus = decay(f.chordBus, 1.4);
    f.bassBus = decay(f.bassBus, 6.5);
    f.drumsBus = decay(f.drumsBus, 9.5);
    f.leadBus = decay(f.leadBus, 5.0);

    for (const k of Object.keys(this.orbits)) {
      const orb = this.orbits[Number(k)];
      orb.env = decay(orb.env, 5.5);
    }

    if (analyser && playing) {
      analyser.getByteFrequencyData(this.fft);
      analyser.getByteTimeDomainData(this.waveform);
      const avg = (lo: number, hi: number) => {
        let sum = 0;
        for (let i = lo; i < hi; i++) sum += this.fft[i];
        return sum / Math.max(1, hi - lo) / 255;
      };
      f.bass = avg(0, 10);
      f.mid = avg(10, 42);
      f.treble = avg(42, 110);
      f.energy = f.bass * 0.5 + f.mid * 0.35 + f.treble * 0.15;
    } else {
      this.fft.fill(0);
      this.waveform.fill(128);
      f.bass = decay(f.bass, 6);
      f.mid = decay(f.mid, 6);
      f.treble = decay(f.treble, 6);
      f.energy = decay(f.energy, 6);
    }
    return f;
  }
}
