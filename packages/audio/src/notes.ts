/** Note names and bus classes, shared by live playback, offline rendering and visuals. */
import { Note } from 'tonal';
import type { AudioBusKind } from './AudioEngine';

export type BusKind = AudioBusKind;

export function noteToMidi(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return 60;
  return Note.midi(raw.trim()) ?? 60;
}

/**
 * `.octave(n)` moves a note by whole octaves, whatever plays it. Superdough applies the octave to the frequency
 * of its synths and not to a sampled sound, whose pitch it reads from `note` or `freq` alone; so the octave goes
 * into the note (or the frequency) here and is taken off the value, before any sound engine sees it. A synth and
 * a sampled sound then move alike, and neither moves twice.
 *
 * A value with no octave, or with no note or frequency to move, is returned as it is.
 */
export function withOctave<T extends Record<string, unknown>>(value: T): T {
  const { octave } = value;
  if (typeof octave !== 'number' || !Number.isFinite(octave)) return value;
  const { octave: _used, ...rest } = value;
  if (typeof value.freq === 'number') return { ...rest, freq: value.freq * 2 ** octave } as unknown as T;
  const midi = typeof value.note === 'number' ? value.note : typeof value.note === 'string' ? Note.midi(value.note.trim()) : null;
  if (midi === null || !Number.isFinite(midi)) return value;
  return { ...rest, note: midi + 12 * octave } as unknown as T;
}

export function classifyBus(voice: string, midi?: number, hasChord = false): BusKind {
  const v = voice.toLowerCase();
  if (v === 'bd' || v === 'sbd' || v === 'rim' || v === 'sd' || v === 'cp' || v === 'hh' || v === 'oh' || v === 'cr') {
    return 'drums';
  }
  if (v === 'bass' || v === 'warmbass' || v === 'vaporbass' || v === 'enginebass' || v === 'metalbass') return 'bass';
  if (hasChord || v === 'pad' || v === 'darkpad' || v === 'junopad' || v === 'tremgtr' || v === 'strings') {
    return 'chord';
  }
  if (
    v === 'arp' ||
    v === 'melody' ||
    v === 'vocal' ||
    v === 'slushbell' ||
    v === 'chilllead' ||
    v === 'dxlead' ||
    v === 'darkarp' ||
    v === 'bmlead' ||
    v === 'fm' ||
    v === 'sine'
  ) {
    return 'lead';
  }
  // Heuristic when standard waveforms ('sawtooth', 'triangle', 'piano') are used across registers
  if (typeof midi === 'number') {
    if (midi <= 52) return 'bass';
    if (midi >= 70) return 'lead';
  }
  return 'chord';
}
