/** Note onsets of a pattern, read straight from Strudel's query: the lyrics tooling and the pattern worker use it. */
import { noteToMidi, type AudioNoteEvent, type AudioNoteFilter } from '@cymal/audio';
import type { StrudelHap } from '@strudel/core';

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
