import type { CompiledFxLive, FxEvalContext, FxScenePosition } from '@cymal/fxlang';
import type { FxEffect } from './FxEffect';

/** What the host passes each frame: the music values (flat keys) and any host globals. `time` is the player's. */
export type SceneInput = Readonly<Record<string, number>>;

/**
 * Drives an `FxEffect` from a compiled script, with or without `stitch(...)`, and owns its clock.
 *
 * Time works like Hydra's: each frame `time += dt * speed`, where `speed` is the script's
 * `speed = ...` line (1 if it has none). `time` feeds the effect's shader time (`fx_time`, which the
 * primitives' speed parameters multiply) and the scripts' `time` name.
 *
 * Per frame, call `step(dt, songSeconds, ctx)`: it advances the clock, then applies the frame. An
 * offline renderer that skips frames (rendering from the middle of a song) calls `advance()` for the
 * skipped frames so `time` lands where a full playback would, and `step()` for the drawn ones.
 *
 * For a stitched script it switches the effect to the scene playing at `songSeconds` (resetting
 * feedback history at each cut) and adds the scene's position (`v.progress`, `v.elapsed`,
 * `v.duration`, plus the fade envelopes) and `songTime` (`m.seconds`) to the context its bindings read. Song time should come from the music
 * clock (cycle position x seconds per cycle), so a seek or loop lands on the right scene; pass `cycle`
 * (seconds per cycle) in `ctx` for durations written as `8 * m.cycle`.
 */
export class FxScenePlayer {
  private live: CompiledFxLive;
  private activeIndex = -1;
  private activeLoop = -1;
  private clock = 0;

  constructor(
    private readonly effect: FxEffect,
    live: CompiledFxLive,
  ) {
    this.live = live;
    this.effect.setPassList(live.passList);
    this.activeIndex = live.arrangement ? 0 : -1;
    this.activeLoop = 0;
  }

  /** Swap in a newly compiled script (e.g. after an edit). `time` keeps running, as in Hydra. */
  setLive(live: CompiledFxLive): void {
    this.live = live;
    this.activeIndex = -1;
    this.activeLoop = -1;
    if (!live.arrangement) this.effect.setPassList(live.passList);
  }

  get compiled(): CompiledFxLive {
    return this.live;
  }

  /** The script clock (`time`), in seconds scaled by `speed`. */
  get time(): number {
    return this.clock;
  }

  /** Restart the clock at 0 (e.g. when playback restarts from the top). */
  resetTime(): void {
    this.clock = 0;
  }

  /** Advance the clock by `dt` seconds at the script's `speed`, without touching the effect. */
  advance(dt: number, songSeconds: number, ctx: SceneInput): void {
    const speed = this.live.speed;
    if (!speed) {
      this.clock += dt;
      return;
    }
    const full = this.context(songSeconds, ctx).ctx;
    const rate = speed(full);
    this.clock += dt * (Number.isFinite(rate) ? rate : 0);
  }

  /** `advance(dt, ...)` then `update(...)`: one live frame. */
  step(dt: number, songSeconds: number, ctx: SceneInput): FxScenePosition | null {
    this.advance(dt, songSeconds, ctx);
    return this.update(songSeconds, ctx);
  }

  /** Apply the frame at `songSeconds` with the current clock (no advance). */
  update(songSeconds: number, ctx: SceneInput): FxScenePosition | null {
    this.effect.time = this.clock;
    const { ctx: full, pos } = this.context(songSeconds, ctx);
    const arrangement = this.live.arrangement;
    if (!arrangement || !pos) {
      this.live.apply(this.effect.params, full);
      return null;
    }
    const scene = arrangement.scenes[pos.index];
    if (pos.index !== this.activeIndex || pos.loop !== this.activeLoop) {
      this.effect.setPassList(scene.live.passList);
      this.effect.resetState();
      this.activeIndex = pos.index;
      this.activeLoop = pos.loop;
    }
    scene.live.apply(this.effect.params, full);
    return pos;
  }

  private context(
    songSeconds: number,
    ctx: SceneInput,
  ): { ctx: FxEvalContext; pos: FxScenePosition | null } {
    const base = { ...ctx, time: this.clock, songTime: songSeconds };
    const arrangement = this.live.arrangement;
    if (!arrangement) return { ctx: base, pos: null };
    const pos = arrangement.locate(songSeconds, base);
    return {
      ctx: {
        ...base,
        sceneTime: pos.sceneTime,
        sceneProgress: pos.sceneProgress,
        sceneDuration: pos.sceneDuration,
        sceneFadeIn: pos.sceneFadeIn,
        sceneFadeOut: pos.sceneFadeOut,
      },
      pos,
    };
  }
}
