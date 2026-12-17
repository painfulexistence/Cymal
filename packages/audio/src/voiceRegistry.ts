/**
 * The voice seam (docs/audio-engine-architecture.md, D8). An engine turns each scheduled note into a
 * `VoiceNote` and asks a `VoiceRegistry` which voice sounds it; a voice builds its own nodes into
 * `note.fx` (the note's effects) or `note.dry` (straight to the mix). Adding a voice is a `register` call:
 * the engine does not change.
 *
 * A voice is a plain function, so it can be hand-written with Web Audio nodes (the built-in voices), wrap
 * a sample player, or later be compiled from a synth description (step 2's DSP DSL), the way fxlang
 * builds shaders from primitives.
 */
import type { AudioBusKind } from './AudioEngine';

/** One note for a voice to sound, with everything it may read. */
export interface VoiceNote {
  /** The context to build nodes in: a live `AudioContext` or an `OfflineAudioContext` for export. */
  readonly ctx: BaseAudioContext;
  /** Onset, on `ctx`'s clock (seconds). */
  readonly time: number;
  /** Length of the note (seconds). */
  readonly duration: number;
  /** The sound name, from `s(...)` (e.g. `'bd'`, `'sawtooth'`, `'pad'`). */
  readonly sound: string;
  /** Coarse bus of the sound. */
  readonly bus: AudioBusKind;
  /** MIDI pitch, when the note has one. */
  readonly midi: number | undefined;
  /** Velocity in [0, 1]. */
  readonly gain: number;
  /** `.orbit(n)` (0 when not set). */
  readonly orbit: number;
  /** The note's full parameter bag, for anything else a voice reads (`decay`, `release`, `lpf`, `n`, ...). */
  readonly params: Readonly<Record<string, unknown>>;
  /**
   * The params as the pattern wrote them, before the song-wide fallbacks were added to `params`: for a voice
   * that only follows what a note asks for itself.
   */
  readonly written: Readonly<Record<string, unknown>>;
  /**
   * The note's own effects chain (its `gain`, filters, shaper, pan and sends), into the mix. An engine may build
   * it on first read, so a voice that never reads it costs no nodes.
   */
  readonly fx: AudioNode;
  /** The mix, past every per-note effect: for a voice that does its own (a sampler, a DSP core). */
  readonly dry: AudioNode;
  /**
   * The inputs of the reverb and the delay of the note's effect bus (its orbit), for a voice that does its own
   * effects and sends into them itself, at the note's `room` and `delay`. `fx` already feeds them. An engine may
   * set them up on first read (and the echo time for the note); `null` when it has none.
   */
  readonly reverb: AudioNode | null;
  readonly delay: AudioNode | null;
  /** A buffer of white noise the voice may play (shared, never modify it). */
  readonly noise: AudioBuffer | null;
  /** Song-wide values a voice may follow. */
  readonly song: { readonly bpm: number; readonly tapeWow: number };
}

/**
 * Sounds a note. Return `false` to decline it (e.g. a sampler with no sample for the sound), so the
 * registry tries the next candidate; anything else means the note was handled.
 */
export type Voice = (note: VoiceNote) => boolean | void;

/**
 * Which voice sounds a note. Candidates, in order:
 * 1. *Interceptors*, in the order added (e.g. a sample bank that plays any sound it has samples for).
 * 2. The voice registered under the note's sound name.
 * 3. The fallback for the note's bus, then the default fallback.
 * The first that does not decline wins; a note nobody takes is silent.
 */
export class VoiceRegistry {
  private readonly byName = new Map<string, Voice>();
  private readonly byBus = new Map<AudioBusKind, Voice>();
  private readonly interceptors: Voice[] = [];
  private defaultVoice: Voice | undefined;

  /** Registers `voice` for one or more sound names, replacing any voice those names had. */
  register(names: string | readonly string[], voice: Voice): this {
    for (const name of typeof names === 'string' ? [names] : names) this.byName.set(name, voice);
    return this;
  }

  /** Removes the voices registered under these names. */
  unregister(names: string | readonly string[]): this {
    for (const name of typeof names === 'string' ? [names] : names) this.byName.delete(name);
    return this;
  }

  /** Plays the notes of a bus whose sound has no voice of its own. */
  fallback(bus: AudioBusKind, voice: Voice): this {
    this.byBus.set(bus, voice);
    return this;
  }

  /** Plays any note nothing else took. */
  setDefault(voice: Voice): this {
    this.defaultVoice = voice;
    return this;
  }

  /** Adds a voice that gets every note first and declines the ones it doesn't play. */
  intercept(voice: Voice): this {
    this.interceptors.push(voice);
    return this;
  }

  /** The voice registered under this sound name, if any. */
  get(name: string): Voice | undefined {
    return this.byName.get(name);
  }

  /** Whether a voice is registered under this sound name. */
  has(name: string): boolean {
    return this.byName.has(name);
  }

  /** The registered sound names. */
  names(): string[] {
    return [...this.byName.keys()];
  }

  /** Sounds the note with the first candidate that takes it. Returns whether one did. */
  play(note: VoiceNote): boolean {
    for (const voice of this.candidates(note)) {
      if (voice(note) !== false) return true;
    }
    return false;
  }

  private *candidates(note: VoiceNote): Generator<Voice> {
    yield* this.interceptors;
    const named = this.byName.get(note.sound);
    if (named) yield named;
    const bus = this.byBus.get(note.bus);
    if (bus) yield bus;
    if (this.defaultVoice) yield this.defaultVoice;
  }
}
