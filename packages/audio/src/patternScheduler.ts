/**
 * The seam between a pattern language and the engine that sounds its notes. A scheduler evaluates code,
 * keeps time and hands notes over; it knows nothing about voices. `StrudelScheduler` (music-lite)
 * implements it on Strudel's `Cyclist`.
 */

/** A note as the pattern wrote it: when, how long, where in the cycle, and everything attached to it. */
export interface ScheduledNote {
  /** Onset, in seconds on the scheduler's clock (the `AudioContext`'s `currentTime`). */
  time: number;
  /** Duration in seconds. */
  duration: number;
  /** Cycle position of the onset. */
  cycle: number;
  /**
   * Everything the pattern attached to the note (`s`, `note`, `n`, `gain`, `lpf`, `room`, `pan`, `bank`, …).
   * `audioEventFromValue` reads the common ones.
   */
  params: Record<string, unknown>;
}

export interface PatternSchedulerOptions {
  /** The clock notes are scheduled on: the `AudioContext`'s `currentTime`. */
  getTime(): number;
  /** Seconds ahead of the clock at which a note is handed over. */
  latency: number;
  /** Called once per note onset, about `latency` before `note.time`. */
  onNote(note: ScheduledNote): void;
}

export interface IPatternScheduler {
  /** Cycles per second. */
  readonly cps: number;
  /** Seconds ahead of the clock at which notes are handed over. */
  readonly latency: number;
  /**
   * Evaluate `code` and play it from now on, also while running. Throws if the code does not evaluate.
   * Resolves with the cps the code sets, if it sets one.
   */
  setCode(code: string): Promise<{ cps?: number }>;
  setCps(cps: number): void;
  /** Hand notes over `latency` seconds ahead from the next `start()` on. */
  setLatency(latency: number): void;
  start(): Promise<void>;
  /** Stop handing notes over, keeping the position. */
  pause(): void;
  /** Stop handing notes over. */
  stop(): void;
  /** Move to `cycle`: right away while running, else from the next `start()`. */
  seek(cycle: number): void;
  /** The cycle sounding at `time` on the clock, or `undefined` while not running. */
  cycleAt(time: number): number | undefined;
  /**
   * Notes with onsets between `from` and `to` on the clock, without playing them (visuals look ahead
   * with this). `[]` while not running; `undefined` when the scheduler cannot tell yet.
   */
  query(from: number, to: number): ScheduledNote[] | undefined;
}

/** Makes a scheduler for an engine: the engine gives the clock and receives the notes. */
export type PatternSchedulerFactory = (options: PatternSchedulerOptions) => IPatternScheduler;
