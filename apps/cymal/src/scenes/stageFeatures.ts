import type { AudioFeatures } from '@cymal/music-lite';

/** What a stage visual script's `() =>` bindings read, besides the scene values FxScenePlayer adds. */
export interface StageVisualContext {
  [key: string]: number;
  time: number;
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
 * live stage and render-lab both drive it, so an offline render reacts exactly like the app.
 */
export class StageFeatureSmoother {
  private energy = 0;
  private bass = 0;
  private kick = 0;
  private snare = 0;
  private melody = 0;
  private hueDrift = 0;
  /** Generator time: runs faster with the music's energy, so scenes surge on loud passages. */
  private generatorTime = 0;

  reset(): void {
    this.energy = this.bass = this.kick = this.snare = this.melody = this.hueDrift = this.generatorTime = 0;
  }

  /** Advance by `dt` seconds. Returns the binding context and the song time in seconds (for arrange()). */
  update(f: AudioFeatures, dt: number): { ctx: StageVisualContext; songSeconds: number } {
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
    this.generatorTime += dt * (0.7 + this.energy * 1.1 + this.kick * 0.65);

    // Song clock: cycle position x seconds per cycle (bpm = cps * 240).
    const bpm = f.bpm || 120;
    const cycle = 240 / bpm;
    return {
      songSeconds: f.cycle * cycle,
      ctx: {
        time: this.generatorTime,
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
