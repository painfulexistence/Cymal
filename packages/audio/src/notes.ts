/** Note names and bus classes, shared by live playback, offline rendering and visuals. */
import { Note } from 'tonal';
import type { AudioBusKind } from './AudioEngine';

export type BusKind = AudioBusKind;

export function noteToMidi(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return 60;
  return Note.midi(raw.trim()) ?? 60;
}

export function classifyBus(voice: string, midi?: number, hasChord = false): BusKind {
  const v = voice.toLowerCase();
  if (v === 'bd' || v === 'sbd' || v === 'rim' || v === 'sd' || v === 'cp' || v === 'hh' || v === 'oh' || v === 'crash' || v === 'cr') {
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
