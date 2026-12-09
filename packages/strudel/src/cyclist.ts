/** Reading a running Strudel `Cyclist` and its haps into the engine-neutral events of @cymal/audio. */
import {
  audioEventFromValue,
  noteToMidi,
  type AudioNoteEvent,
  type AudioNoteFilter,
  type AudioScheduledEvent,
} from '@cymal/audio';
import type { Cyclist, StrudelHap } from '@strudel/core';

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
