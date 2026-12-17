/**
 * Procedural one-shot sounds (a jump blip, a hit click, a pickup jingle) as voices of the voice seam
 * (`voiceRegistry.ts`), and a player that sounds them on a context the caller owns. A game's effects and a
 * rhythm game's hits are these voices with different params, so nothing is synthesized twice; a sound they
 * don't cover is one more `register` call on the player's registry.
 *
 * No module state: the player never resumes or closes the context.
 */
import { VoiceRegistry, type Voice, type VoiceNote } from './voiceRegistry';

/** The level an envelope decays to: an exponential ramp cannot reach 0. */
const SILENCE = 0.001;

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** `note.gain` at the onset (after a linear `attack`, when the note has one), decaying to silence at its end. */
function envelope(note: VoiceNote, gain: GainNode): void {
  const attack = Math.min(num(note.params.attack, 0), note.duration);
  if (attack > 0) {
    gain.gain.setValueAtTime(SILENCE, note.time);
    gain.gain.linearRampToValueAtTime(note.gain, note.time + attack);
  } else {
    gain.gain.setValueAtTime(note.gain, note.time);
  }
  gain.gain.exponentialRampToValueAtTime(SILENCE, note.time + note.duration);
}

/**
 * An oscillator sweeping from `freq` to `endFreq`. Params:
 * - `freq`: start frequency in Hz (default: the note's MIDI pitch, else 440);
 * - `endFreq`: frequency the sweep ends on (default `freq`, no sweep);
 * - `glide`: seconds the sweep takes (default: the note's duration);
 * - `wave`: the `OscillatorType` (default `'sine'`);
 * - `attack`: seconds of linear fade-in (default 0, a hard onset).
 */
export const toneVoice: Voice = (note) => {
  const { ctx, time, duration, params } = note;
  const freq = num(params.freq, note.midi === undefined ? 440 : 440 * 2 ** ((note.midi - 69) / 12));
  const endFreq = num(params.endFreq, freq);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = (params.wave as OscillatorType | undefined) ?? 'sine';
  osc.frequency.setValueAtTime(freq, time);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), time + num(params.glide, duration));
  envelope(note, gain);
  osc.connect(gain).connect(note.fx);
  osc.start(time);
  osc.stop(time + duration);
};

/**
 * Filtered white noise, from the note's `noise` buffer: declines a note that has none. Params:
 * - `filter`: the `BiquadFilterType` (default `'lowpass'`);
 * - `cutoff`: filter frequency in Hz (default 1200);
 * - `endCutoff`: frequency the filter sweeps to over `glide` seconds (default `cutoff`, no sweep);
 * - `glide`: seconds the sweep takes (default: the note's duration);
 * - `q`: filter Q (default: the filter's own);
 * - `attack`: seconds of linear fade-in (default 0).
 */
export const noiseVoice: Voice = (note) => {
  if (!note.noise) return false;
  const { ctx, time, duration, params } = note;
  const cutoff = num(params.cutoff, 1200);
  const endCutoff = num(params.endCutoff, cutoff);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = note.noise;
  // The shared buffer may be shorter than the note
  src.loop = true;
  filter.type = (params.filter as BiquadFilterType | undefined) ?? 'lowpass';
  filter.frequency.setValueAtTime(cutoff, time);
  if (endCutoff !== cutoff) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(1, endCutoff), time + num(params.glide, duration));
  }
  if (typeof params.q === 'number') filter.Q.value = params.q;
  envelope(note, gain);
  src.connect(filter).connect(gain).connect(note.fx);
  src.start(time);
  src.stop(time + duration);
  return true;
};

/**
 * Tones played one after another, e.g. a pickup jingle. Params: `freqs` (the frequencies in Hz, in order),
 * `step` (seconds between two onsets, default 0.05), and `toneVoice`'s `wave` and `attack` for each tone.
 * The note's duration is the length of each tone.
 */
export const arpeggioVoice: Voice = (note) => {
  const freqs = Array.isArray(note.params.freqs) ? (note.params.freqs as unknown[]) : [];
  const step = num(note.params.step, 0.05);
  freqs.forEach((freq, i) => {
    // Inherits from the note rather than copying it: a copy would read `fx` and `noise`, which may be built on first read
    const tone: VoiceNote = Object.create(note, {
      time: { value: note.time + i * step },
      params: { value: { ...note.params, freq, endFreq: freq } },
    });
    toneVoice(tone);
  });
};

/** Registers the one-shot voices (`tone`, `noise`, `arpeggio`) in `registry` (default: a new one). */
export function registerOneShotVoices(registry: VoiceRegistry = new VoiceRegistry()): VoiceRegistry {
  return registry.register('tone', toneVoice).register('noise', noiseVoice).register('arpeggio', arpeggioVoice);
}

/** A buffer of white noise for `VoiceNote.noise` (mono, one second unless told otherwise). */
export function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export interface OneShotOptions {
  /** Length of the sound in seconds (default 0.1). */
  duration?: number;
  /** Peak gain (default 1). */
  gain?: number;
  /** Seconds from now to the onset (default 0). */
  delay?: number;
  /** What the voice reads: see each voice for its params. */
  params?: Readonly<Record<string, unknown>>;
}

/** Sounds the voices of a `VoiceRegistry` as one-shots, at the context's current time. */
export class OneShotPlayer {
  /** The voices `play` picks from by sound name: `tone`, `noise` and `arpeggio`, unless given another registry. */
  readonly voices: VoiceRegistry;
  private readonly ctx: BaseAudioContext;
  private readonly output: AudioNode;
  private noise: AudioBuffer | null = null;

  /** Plays into `output` (default: the context's destination). */
  constructor(ctx: BaseAudioContext, options: { voices?: VoiceRegistry; output?: AudioNode } = {}) {
    this.ctx = ctx;
    this.output = options.output ?? ctx.destination;
    this.voices = options.voices ?? registerOneShotVoices();
  }

  /** Sound `sound` once. Returns whether a voice took it. */
  play(sound: string, options: OneShotOptions = {}): boolean {
    const { ctx, output } = this;
    const params = options.params ?? {};
    // Made on first read, so a player that never plays noise never fills a buffer
    const noise = () => (this.noise ??= createNoiseBuffer(ctx));
    return this.voices.play({
      ctx,
      time: ctx.currentTime + (options.delay ?? 0),
      duration: options.duration ?? 0.1,
      sound,
      bus: 'lead',
      midi: undefined,
      gain: options.gain ?? 1,
      orbit: 0,
      params,
      written: params,
      fx: output,
      dry: output,
      reverb: null,
      delay: null,
      get noise() {
        return noise();
      },
      song: { bpm: 0, tapeWow: 0 },
    });
  }
}
