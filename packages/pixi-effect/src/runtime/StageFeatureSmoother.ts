/**
 * The audio features the smoother reads. Structurally a subset of `AudioFeatures` from
 * `@cymal/audio`, so any engine's `getFeatures()` result can be passed without pixi-effect
 * depending on the audio packages.
 */
export interface StageAudioFeatures {
  energy: number;
  bass: number;
  kick: number;
  snare: number;
  hat: number;
  melody: number;
  /** Beats per minute; 0 or missing falls back to 120. */
  bpm: number;
  /** Cycles per second; 0 or missing falls back to `bpm` at 4 beats a cycle. */
  cps?: number;
  /** Continuous cycle position (cycles since song start). */
  cycle: number;
  orbits: Record<string, { midi: number; env: number }>;
}

/**
 * The music values a stage visual script reads as `music.*` / `m.*` (flat keys here). `time` and the
 * scene values are added by `FxScenePlayer`.
 */
export interface StageVisualContext {
  [key: string]: number;
  bpm: number;
  cycle: number;
  energy: number;
  bass: number;
  kick: number;
  snare: number;
  hat: number;
  melody: number;
}

/**
 * Smooths raw audio features into the values visual scripts see. One instance per stage; the
 * live stage and offline renderers both drive it, so an offline render reacts exactly like the app.
 */
export class StageFeatureSmoother {
  private energy = 0;
  private bass = 0;
  private kick = 0;
  private snare = 0;
  private melody = 0;
  private hueDrift = 0;

  reset(): void {
    this.energy = this.bass = this.kick = this.snare = this.melody = this.hueDrift = 0;
  }

  /** Advance by `dt` seconds. Returns the music values and the song time in seconds (`m.seconds`, stitch()). */
  update(f: StageAudioFeatures, dt: number): { ctx: StageVisualContext; songSeconds: number } {
    this.hueDrift += dt * (0.35 + f.energy * 0.9);

    // Smooth melody value from the highest active pitched orbit plus the melody envelope.
    let leadMidi = 0;
    let bestScore = -1;
    for (const orbit of Object.values(f.orbits)) {
      if (orbit.midi > 0) {
        const score = orbit.midi * 0.02 + orbit.env;
        if (score > bestScore) {
          bestScore = score;
          leadMidi = orbit.midi;
        }
      }
    }
    const pitchNorm = leadMidi > 0 ? ((leadMidi - 48) % 24) / 24 : 0;
    const targetMelody = leadMidi > 0
      ? pitchNorm * 0.55 + f.melody * 0.25
      : f.melody * 0.35 + Math.sin(this.hueDrift * 0.4) * 0.08;
    this.melody += (targetMelody - this.melody) * (1 - Math.exp(-5.5 * dt));

    const follow = (cur: number, target: number | undefined, atkRate: number, relRate: number) => {
      const t = typeof target === 'number' && Number.isFinite(target) ? target : 0;
      const rate = t > cur ? atkRate : relRate;
      return cur + (t - cur) * (1 - Math.exp(-rate * dt));
    };
    this.energy = follow(this.energy, f.energy, 10, 3.5);
    this.bass = follow(this.bass, f.bass, 14, 4.0);
    this.kick = follow(this.kick, f.kick, 24, 5.5);
    this.snare = follow(this.snare, f.snare, 22, 5.0);

    // Song clock: cycle position x seconds per cycle.
    const bpm = f.bpm || 120;
    const cycle = f.cps && f.cps > 0 ? 1 / f.cps : 240 / bpm;
    return {
      songSeconds: f.cycle * cycle,
      ctx: {
        bpm,
        cycle,
        energy: this.energy,
        bass: this.bass,
        kick: this.kick,
        snare: this.snare,
        hat: f.hat,
        melody: this.melody,
      },
    };
  }
}
