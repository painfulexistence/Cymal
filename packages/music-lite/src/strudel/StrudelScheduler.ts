import type { IPatternScheduler, PatternSchedulerOptions, ScheduledNote } from '@cymal/audio';
import { Cyclist, type StrudelHap, type StrudelPattern } from '@strudel/core';
import { evaluatePatternMemo } from './PatternParser';

/** How often the Cyclist queries the pattern, in seconds. */
const QUERY_INTERVAL_SEC = 0.08;

const num = (x: { valueOf(): number } | number | undefined) => (typeof x === 'object' ? x.valueOf() : Number(x ?? 0));

function toNote(hap: StrudelHap, time: number, duration: number): ScheduledNote {
  // `params` is the hap's value as is: a bare value (`"c3"` with no `.note()` / `.s()`) stays a primitive.
  // Engines that hand params to Superdough reject it with `requireObjectParams`, as Strudel's own output does.
  return { time, duration, cycle: num(hap.whole?.begin), params: (hap.value ?? {}) as Record<string, unknown> };
}

/**
 * `IPatternScheduler` on Strudel's `Cyclist` and pattern evaluation.
 */
export class StrudelScheduler implements IPatternScheduler {
  private cyclist: Cyclist | null = null;
  private currentPattern: StrudelPattern | null = null;
  private running = false;
  private cpsValue = 0.5;
  private latencyValue: number;

  constructor(private readonly options: PatternSchedulerOptions) {
    this.latencyValue = options.latency;
  }

  /** The live cps: a pattern can change it while playing (`hap.value.cps`). */
  get cps(): number {
    return this.cyclist?.cps ?? this.cpsValue;
  }

  get latency(): number {
    return this.latencyValue;
  }

  /** The last evaluated pattern (Superdough prewarms its samples from it). */
  get pattern(): StrudelPattern | null {
    return this.currentPattern;
  }

  private ensureCyclist(): Cyclist {
    if (!this.cyclist) {
      this.cyclist = new Cyclist({
        getTime: this.options.getTime,
        interval: QUERY_INTERVAL_SEC,
        latency: this.latencyValue,
        onTrigger: (hap, _deadline, duration, _cps, targetTime) => this.options.onNote(toNote(hap, targetTime, duration)),
      });
      this.cyclist.setCps(this.cpsValue);
    }
    return this.cyclist;
  }

  async setCode(code: string): Promise<{ cps?: number }> {
    const evaluated = evaluatePatternMemo(code);
    this.currentPattern = evaluated.pattern;
    if (evaluated.cps) this.setCps(evaluated.cps);
    if (this.cyclist) await this.cyclist.setPattern(evaluated.pattern, false);
    return { cps: evaluated.cps };
  }

  setCps(cps: number): void {
    this.cpsValue = cps;
    this.cyclist?.setCps(cps);
  }

  setLatency(latency: number): void {
    if (latency === this.latencyValue) return;
    this.latencyValue = latency;
    // A Cyclist's latency is fixed at construction: the next start() makes a new one
    this.cyclist?.stop();
    this.cyclist = null;
    this.running = false;
  }

  async start(): Promise<void> {
    const cyclist = this.ensureCyclist();
    if (this.currentPattern && cyclist.pattern !== this.currentPattern) await cyclist.setPattern(this.currentPattern, false);
    await cyclist.start();
    this.running = true;
  }

  pause(): void {
    this.cyclist?.pause();
    this.running = false;
  }

  stop(): void {
    this.cyclist?.stop();
    this.running = false;
  }

  seek(cycle: number): void {
    const cyclist = this.cyclist;
    if (!cyclist) return;
    const c = Math.max(0, cycle);
    cyclist.lastBegin = c;
    cyclist.lastEnd = c;
    cyclist.num_cycles_at_cps_change = c;
    cyclist.num_ticks_since_cps_change = 0;
    // Running: re-anchor the clock now, so the cycle sounding `latency` from now is `c`
    if (this.running) cyclist.seconds_at_cps_change = this.options.getTime() - (cyclist.latency ?? 0.1);
  }

  /**
   * The exact cycle sounding at `time`. `Cyclist` re-anchors `(num_cycles_at_cps_change, seconds_at_cps_change)`
   * on every cps change, so this stays phase-locked while the tempo is dragged live.
   */
  cycleAt(time: number): number | undefined {
    const cyclist = this.cyclist;
    if (!this.running || !cyclist) return undefined;
    const cps = cyclist.cps;
    const baseSec = cyclist.seconds_at_cps_change;
    if (!cps || cps <= 0 || baseSec === undefined) return 0;
    const latency = cyclist.latency ?? 0.1;
    const baseCycles = cyclist.num_cycles_at_cps_change ?? 0;
    return Math.max(0, baseCycles + (time - baseSec - latency) * cps);
  }

  query(from: number, to: number): ScheduledNote[] | undefined {
    const cyclist = this.cyclist;
    if (!this.running || !cyclist || !(to > from)) return [];
    const pattern = cyclist.pattern;
    const cps = cyclist.cps;
    const baseSec = cyclist.seconds_at_cps_change;
    if (!pattern?.queryArc || !cps || cps <= 0 || baseSec === undefined) return undefined;

    const latency = cyclist.latency ?? 0.1;
    const baseCycles = cyclist.num_cycles_at_cps_change ?? 0;
    const fromCycle = Math.max(0, baseCycles + (from - baseSec - latency) * cps);
    const toCycle = fromCycle + (to - from) * cps;
    const notes: ScheduledNote[] = [];
    for (const hap of pattern.queryArc(fromCycle, toCycle, { _cps: cps, cyclist: 'lookahead' })) {
      if (!hap.hasOnset()) continue;
      const time = (num(hap.whole?.begin) - baseCycles) / cps + baseSec + latency;
      if (time < from - 0.005 || time > to + 0.005) continue;
      const duration = (typeof hap.duration === 'number' && hap.duration > 0 ? hap.duration : 0.25) / cps;
      notes.push({ time, duration, cycle: num(hap.whole?.begin), params: (hap.value ?? {}) as Record<string, unknown> });
    }
    notes.sort((a, b) => a.time - b.time);
    return notes;
  }
}

/**
 * Strudel's own check before Superdough (`hap.ensureObjectValue`): a bare value throws its hint. Thrown inside
 * `onNote`, the `Cyclist` logs it and skips the rest of that tick, as it always has.
 */
export function requireObjectParams(params: unknown): asserts params is Record<string, unknown> {
  if (typeof params !== 'object') {
    throw new Error(`expected hap.value to be an object, but got "${String(params)}". Hint: append .note() or .s() to the end`);
  }
}

/** The `PatternSchedulerFactory` for Strudel. */
export const createStrudelScheduler = (options: PatternSchedulerOptions): StrudelScheduler => new StrudelScheduler(options);
