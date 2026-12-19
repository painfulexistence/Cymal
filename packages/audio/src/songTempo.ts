/**
 * A song's tempo. The code is the only source: `setcps` / `setcpm` set how fast cycles run, and the way
 * the call is written, `setcps(bpm / 60 / beats)` or `setcpm(bpm / beats)`, says how many beats a cycle
 * has. Running the code keeps only the cycle speed, so the beats are read from the text; written any
 * other way, or not at all, a cycle is 4 beats. A code that sets no tempo plays at 120 BPM.
 */

/** Beats in a cycle when the code does not say. */
export const DEFAULT_BEATS_PER_CYCLE = 4;
/** The tempo of a code that sets none: Strudel's own 0.5 cycles per second. */
export const DEFAULT_BPM = 120;

export interface SongTempo {
  /** Beats per minute. */
  bpm: number;
  beatsPerCycle: number;
  /** Cycles per second. */
  cps: number;
}

const NUM = '(\\d+(?:\\.\\d+)?)';
const CPS_CALL = new RegExp(`\\bsetcps\\(\\s*${NUM}\\s*/\\s*60\\s*/\\s*${NUM}\\s*\\)`, 'g');
const CPM_CALL = new RegExp(`\\bsetcpm\\(\\s*${NUM}\\s*/\\s*${NUM}\\s*\\)`, 'g');
const ANY_CALL = /\bsetcp[sm]\(/g;

const withoutComments = (code: string) => code.replace(/\/\/.*$/gm, '');

/**
 * The tempo as the code writes it, without running it: the last `setcps(bpm / 60 / beats)` or
 * `setcpm(bpm / beats)` with plain numbers. Null when the last tempo call is written another way, or
 * the code has none.
 */
export function declaredTempo(code: string): SongTempo | null {
  const text = withoutComments(code);
  let lastCall = -1;
  for (const m of text.matchAll(ANY_CALL)) lastCall = m.index;
  if (lastCall < 0) return null;
  for (const re of [CPS_CALL, CPM_CALL]) {
    for (const m of text.matchAll(re)) {
      if (m.index !== lastCall) continue;
      const bpm = Number(m[1]);
      const beats = Number(m[2]);
      if (!(bpm > 0) || !(beats > 0)) return null;
      return { bpm, beatsPerCycle: beats, cps: cpsOfBpm(bpm, beats) };
    }
  }
  return null;
}

/** Beats in one cycle of this code: what its tempo call declares, else 4. */
export function beatsPerCycle(code: string): number {
  return declaredTempo(code)?.beatsPerCycle ?? DEFAULT_BEATS_PER_CYCLE;
}

export function bpmOfCps(cps: number, beats = DEFAULT_BEATS_PER_CYCLE): number {
  return cps * 60 * beats;
}

export function cpsOfBpm(bpm: number, beats = DEFAULT_BEATS_PER_CYCLE): number {
  return bpm / 60 / beats;
}
