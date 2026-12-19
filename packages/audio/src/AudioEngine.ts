export type AudioBusKind = 'chord' | 'bass' | 'drums' | 'lead';

/** A scheduled musical note or drum onset in song time (same clock domain as `AudioFeatures.time`). */
export interface AudioScheduledEvent {
  /** Exact onset timestamp in seconds relative to playback start (`AudioFeatures.time`). */
  time: number;
  /** Event duration in seconds. */
  duration: number;
  /** Strudel sound/voice name (e.g. 'bd', 'sd', 'rim', 'hh', 'crash', 'tremGtr', 'pad'). */
  voice: string;
  /** Coarse bus classification ('chord' | 'bass' | 'drums' | 'lead'). */
  bus: AudioBusKind;
  /** Strudel `.orbit(n)` channel index (0 when unspecified). */
  orbit: number;
  /** MIDI pitch number for pitched notes (`undefined` for unpitched drums). */
  midi?: number;
  /** Normalized velocity/gain [0..1]. */
  gain: number;
  /** Stereo pan in Strudel convention: 0 = left, 0.5 = center, 1 = right. */
  pan: number;
  /** Active 4-bar cycle index (0..3). */
  barIndex: number;
}

/** Live per-orbit state for multi-track visualizers (e.g. dual guitars on `.orbit(1)` / `.orbit(2)`). */
export interface OrbitFeature {
  /** Smoothed activity envelope [0..1]. */
  env: number;
  /** Latest triggered MIDI pitch on this orbit (0 when unpitched/none). */
  midi: number;
  /** Latest stereo pan [0..1] (0.5 = center). */
  pan: number;
  /** Latest sound/voice name triggered on this orbit. */
  voice: string;
}

/** Pure audio configuration passed into IAudioEngine after the app strips custom visual metadata. */
export interface AudioSongConfig {
  /**
   * Live-codable Strudel JS pattern expression (e.g. `stack(note(...).s("pad"), s("bd ~ bd ~"))`). It is also
   * the only place the tempo is written (songTempo.ts): 120 BPM when the code sets none.
   */
  code: string;
  /** Optional URL to a @strudel/sampler-compatible strudel.json map */
  samplesUrl?: string;
  /** Initial RTPC defaults */
  reverbWet?: number;
  delayWet?: number;
  lpfHz?: number;
  hpfHz?: number;
  distort?: number;
  tapeWow?: number;
  masterGain?: number;
  // Not read by the current engines (room size and echo time follow each note's own params); kept so
  // existing song files still type-check
  /** Hall reverb tail length in seconds. */
  roomSeconds?: number;
  /** Raw bright reverb character for cold/metal rooms. */
  rawRoom?: boolean;
  /** Delay time in beats. */
  delayBeats?: number;
}

/**
 * `visualOffsetMs` shifts what the visuals treat as "now" on top of the automatic output-latency
 * compensation (positive = visuals later). Use it to calibrate Bluetooth headphones, whose
 * `AudioContext.outputLatency` is often reported as 0 or too small.
 */
export type AudioRtpcName =
  | 'masterGain'
  | 'lpfHz'
  | 'hpfHz'
  | 'distort'
  | 'reverbWet'
  | 'delayWet'
  | 'tapeWow'
  | 'bpm'
  | 'visualOffsetMs';

/** One note-on of the active pattern, in cycles (bars), read from the pattern itself (nothing is rendered). */
export interface AudioNoteEvent {
  beginCycle: number;
  endCycle: number;
  /** Strudel `s` sound/voice name (e.g. a synth, drum, or sample name). */
  sound: string;
  bank?: string;
  orbit: number;
  midi?: number;
}

export interface AudioNoteFilter {
  /** Only notes on this `.orbit(n)` (0 = default orbit). */
  orbit?: number;
}

/** Frame-rate audio analysis & beat envelopes consumed directly inside Pixi tickers. */
export interface AudioFeatures {
  /** Frequency magnitudes [0..255] from Web Audio AnalyserNode */
  fft: Uint8Array;
  /** Time-domain waveform [0..255] from Web Audio AnalyserNode */
  waveform: Uint8Array;
  /** Band energies [0..1] */
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  /** Triggered voice envelopes [0..1] */
  kick: number;
  snare: number;
  hat: number;
  melody: number;
  /** Grouped bus envelopes [0..1] for multi-track visualizers */
  chordBus: number;
  bassBus: number;
  drumsBus: number;
  leadBus: number;
  /** Live per-orbit state keyed by Strudel `.orbit(n)` (0 = default orbit). */
  orbits: Record<number, OrbitFeature>;
  /** Events already scheduled by the audio clock ahead of `time` (~100–160ms lookahead). */
  upcomingEvents: readonly AudioScheduledEvent[];
  /** Active 4-bar cycle index (0..3) */
  barIndex: number;
  /** Continuous musical cycle (bar) position from the scheduler (stays locked across live BPM changes). */
  cycle: number;
  /** Smooth beat phase [0..1) */
  beatPhase: number;
  /** Beats per minute. */
  bpm: number;
  /** Cycles per second: `bpm / 60 / beats per cycle` (see songTempo.ts). One cycle lasts `1 / cps` seconds. */
  cps: number;
  time: number;
  playing: boolean;
}

/**
 * Engine-agnostic audio contract isolating Strudel (or future FMOD/Wwise-like adapters)
 * from the Pixi rendering loop and UI.
 */
export interface IAudioEngine {
  /**
   * Load a song (its samples and banks included). Only the latest call counts: an earlier one still loading
   * resolves false and changes nothing more. If the previous song was playing, or `play()` is called while
   * this loads, the new song starts once it is in.
   */
  load(config: AudioSongConfig): Promise<boolean>;
  /** Start or resume; during a load, start once the song is in. */
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  /** Seek musical playback position to a target cycle (bar) index, keeping audio & visuals locked. */
  seekCycle(cycle: number): void;
  isPlaying(): boolean;
  setRtpc(name: AudioRtpcName, value: number): void;
  getRtpc(name: AudioRtpcName): number;
  /** Advance envelopes by `dt` seconds and populate latest AnalyserNode FFT/waveform buffers. */
  getFeatures(dt?: number): AudioFeatures;
  /**
   * Query upcoming note/drum onsets for the next `lookaheadSec` seconds (e.g. 1.5–2.0s for
   * rhythm-game note highways or long animation anticipation). Timestamps match `AudioFeatures.time`.
   */
  queryUpcoming(lookaheadSec: number): AudioScheduledEvent[];
  /** Live hot-swap the active Strudel pattern code without stopping the clock. */
  updateCode(code: string): Promise<void>;
  /** Return the current Strudel pattern source code. */
  getCode(): string;
  /** Reload external .wav samples (used by Vite HMR when sample files change). */
  reloadSamples(): Promise<void>;
  destroy(): void;
}

/** One note-on to render offline: a plain, structured-clonable copy of a Strudel hap. */
export interface OfflineHap {
  cycleBegin: number;
  durSec: number;
  val: Record<string, unknown>;
}
