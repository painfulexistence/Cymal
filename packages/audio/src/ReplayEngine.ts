import type { AudioFeatures, AudioRtpcName, AudioScheduledEvent, AudioSongConfig, IAudioEngine } from './AudioEngine';
import { audioEventFromValue, FeatureTracker, type SpectrumSource } from './FeatureTracker';
import type { OfflineHap } from './AudioEngine';
import { beatsPerCycle, bpmOfCps } from './songTempo';

/** How far ahead of song time events reach the tracker, like the live Cyclist's scheduling lookahead. */
const SCHEDULE_LOOKAHEAD_SEC = 0.12;

/**
 * An AnalyserNode computed from rendered PCM at a chosen song time, with the live analyser's settings
 * (fftSize 256, smoothing 0.8, -100..-30 dB) and the Web Audio spec's algorithm: mono down-mix of the last
 * `fftSize` samples, Blackman window, FFT, magnitude / N, smoothing over successive calls, dB, bytes.
 */
export class PcmSpectrum implements SpectrumSource {
  readonly fftSize = 256;
  readonly frequencyBinCount = 128;
  readonly smoothingTimeConstant = 0.8;
  readonly minDecibels = -100;
  readonly maxDecibels = -30;
  private readonly mono: Float32Array;
  private readonly window = new Float32Array(this.fftSize);
  private readonly re = new Float32Array(this.fftSize);
  private readonly im = new Float32Array(this.fftSize);
  private readonly smoothed = new Float32Array(this.frequencyBinCount);
  readonly sampleRate: number;
  private end = 0;

  constructor(channels: readonly Float32Array[], sampleRate: number) {
    this.sampleRate = sampleRate;
    const n = channels[0]?.length ?? 0;
    this.mono = new Float32Array(n);
    for (const ch of channels) for (let i = 0; i < n; i++) this.mono[i]! += ch[i]! / channels.length;
    const N = this.fftSize;
    for (let i = 0; i < N; i++) {
      this.window[i] = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N);
    }
  }

  /** The analysis window ends at `sec` (exclusive), as a live analyser's does at the current audio time. */
  setTime(sec: number): void {
    this.end = Math.round(sec * this.sampleRate);
  }

  reset(): void {
    this.smoothed.fill(0);
  }

  private sample(i: number): number {
    return i >= 0 && i < this.mono.length ? this.mono[i]! : 0;
  }

  getByteTimeDomainData(array: Uint8Array): void {
    const n = Math.min(array.length, this.fftSize);
    const start = this.end - this.fftSize;
    for (let i = 0; i < n; i++) {
      array[i] = Math.max(0, Math.min(255, Math.floor(128 * (1 + this.sample(start + i)))));
    }
  }

  getByteFrequencyData(array: Uint8Array): void {
    const N = this.fftSize;
    const start = this.end - N;
    for (let i = 0; i < N; i++) {
      this.re[i] = this.sample(start + i) * this.window[i]!;
      this.im[i] = 0;
    }
    fftInPlace(this.re, this.im);

    const tau = this.smoothingTimeConstant;
    const scale = 255 / (this.maxDecibels - this.minDecibels);
    const n = Math.min(array.length, this.frequencyBinCount);
    for (let k = 0; k < this.frequencyBinCount; k++) {
      const mag = Math.hypot(this.re[k]!, this.im[k]!) / N;
      const s = tau * this.smoothed[k]! + (1 - tau) * mag;
      this.smoothed[k] = Number.isFinite(s) ? s : 0;
      if (k < n) {
        const db = this.smoothed[k]! > 0 ? 20 * Math.log10(this.smoothed[k]!) : -Infinity;
        array[k] = Math.max(0, Math.min(255, Math.floor(scale * (db - this.minDecibels))));
      }
    }
  }
}

/** Iterative radix-2 Cooley-Tukey FFT; `re.length` must be a power of two. */
function fftInPlace(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

export interface ReplayEngineOptions {
  /** The rendered song (the Export full mix), one array per channel, starting at song time 0. */
  channels: readonly Float32Array[];
  sampleRate: number;
  /** Tempo the song was rendered at (`BackingQuery.cps`). */
  cps: number;
  /** Beats in one cycle; read from `code` when left out (songTempo.ts). */
  beatsPerCycle?: number;
  /** Every note-on of the song. */
  haps: readonly OfflineHap[];
  code?: string;
  rtpc?: Partial<Record<AudioRtpcName, number>>;
}

/**
 * An `IAudioEngine` whose clock is set by hand (`setTime`), for frame-exact offline video rendering.
 * Features come from the rendered mix and the song's haps instead of live Web Audio, so the visuals react to
 * exactly the audio the video is muxed with, and the same frame always looks the same.
 */
export class ReplayEngine implements IAudioEngine {
  private readonly tracker: FeatureTracker;
  private readonly spectrum: PcmSpectrum;
  private readonly events: AudioScheduledEvent[];
  private readonly cps: number;
  private readonly code: string;
  private readonly rtpc: Record<AudioRtpcName, number>;
  private next = 0;
  private time = 0;

  constructor(opts: ReplayEngineOptions) {
    this.cps = opts.cps;
    this.code = opts.code ?? '';
    const beats = opts.beatsPerCycle ?? beatsPerCycle(this.code);
    this.rtpc = {
      masterGain: 0.85,
      lpfHz: 18000,
      hpfHz: 20,
      distort: 0,
      reverbWet: 0,
      delayWet: 0,
      tapeWow: 0,
      ...opts.rtpc,
      bpm: bpmOfCps(opts.cps, beats),
      // offline frames are the song time itself: no output latency to compensate
      visualOffsetMs: 0,
    };
    this.tracker = new FeatureTracker(this.rtpc.bpm);
    this.tracker.setBeatsPerCycle(beats);
    this.spectrum = new PcmSpectrum(opts.channels, opts.sampleRate);
    this.events = opts.haps
      .map((h) => audioEventFromValue({ ...h.val }, h.cycleBegin / opts.cps, h.durSec, h.cycleBegin, 'triangle'))
      .sort((a, b) => a.time - b.time);
  }

  /** Song time in seconds that the next `getFeatures()` reports. Going back replays from the start. */
  setTime(sec: number): void {
    if (sec < this.time) {
      this.next = 0;
      this.tracker.clear(true);
      this.tracker.resetOrbits();
      this.spectrum.reset();
    }
    this.time = sec;
    this.spectrum.setTime(sec);
    while (this.next < this.events.length && this.events[this.next]!.time <= sec + SCHEDULE_LOOKAHEAD_SEC) {
      this.tracker.enqueue(this.events[this.next++]!);
    }
  }

  getFeatures(dt = 1 / 60): AudioFeatures {
    return this.tracker.sample(dt, this.time, 0, this.rtpc.bpm, true, this.spectrum, this.time * this.cps);
  }

  queryUpcoming(lookaheadSec: number): AudioScheduledEvent[] {
    const from = this.time - 0.005;
    const to = this.time + lookaheadSec + 0.005;
    let lo = 0;
    let hi = this.events.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.events[mid]!.time < from) lo = mid + 1;
      else hi = mid;
    }
    const out: AudioScheduledEvent[] = [];
    for (let i = lo; i < this.events.length && this.events[i]!.time <= to; i++) out.push(this.events[i]!);
    return out;
  }

  seekCycle(cycle: number): void {
    this.setTime(cycle / this.cps);
  }

  isPlaying(): boolean {
    return true;
  }

  setRtpc(name: AudioRtpcName, value: number): void {
    if (name !== 'bpm') this.rtpc[name] = value;
  }

  getRtpc(name: AudioRtpcName): number {
    return this.rtpc[name];
  }

  getCode(): string {
    return this.code;
  }

  // The song is already rendered: transport and loading do nothing
  async load(_config: AudioSongConfig): Promise<boolean> {
    return true;
  }
  async play(): Promise<void> {}
  pause(): void {}
  stop(): void {}
  async updateCode(_code: string): Promise<void> {}
  async reloadSamples(): Promise<void> {}
  destroy(): void {}
}
