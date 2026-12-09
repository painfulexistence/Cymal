import type { CompiledFxLive, FxEvalContext, FxScenePosition } from '@cymal/fxlang';
import type { FxEffect } from './FxEffect';

/**
 * Drives an `FxEffect` from a compiled script, with or without `arrange(...)`.
 *
 * Call `update(songSeconds, ctx)` once per frame. For an arranged script it switches the effect to the
 * scene playing at `songSeconds` (resetting feedback history at each cut) and adds `sceneTime`,
 * `sceneProgress`, `sceneFade`, `sceneIndex` and `songTime` to the context its bindings read. A plain
 * script just has its bindings applied. Song time should come from the music clock (cycle position x
 * seconds per cycle), so a seek or loop lands on the right scene; pass `cycle` (seconds per cycle) in
 * `ctx` for durations written as `8 * cycle`.
 */
export class FxScenePlayer {
  private live: CompiledFxLive;
  private activeIndex = -1;
  private activeLoop = -1;

  constructor(
    private readonly effect: FxEffect,
    live: CompiledFxLive,
  ) {
    this.live = live;
    this.effect.setPassList(live.passList);
    this.activeIndex = live.arrangement ? 0 : -1;
    this.activeLoop = 0;
  }

  /** Swap in a newly compiled script (e.g. after an edit). */
  setLive(live: CompiledFxLive): void {
    this.live = live;
    this.activeIndex = -1;
    this.activeLoop = -1;
    if (!live.arrangement) this.effect.setPassList(live.passList);
  }

  get compiled(): CompiledFxLive {
    return this.live;
  }

  update(songSeconds: number, ctx: FxEvalContext): FxScenePosition | null {
    const arrangement = this.live.arrangement;
    if (!arrangement) {
      this.live.apply(this.effect.params, { ...ctx, songTime: songSeconds });
      return null;
    }
    const pos = arrangement.locate(songSeconds, ctx);
    const scene = arrangement.scenes[pos.index];
    if (pos.index !== this.activeIndex || pos.loop !== this.activeLoop) {
      this.effect.setPassList(scene.live.passList);
      this.effect.resetState();
      this.activeIndex = pos.index;
      this.activeLoop = pos.loop;
    }
    scene.live.apply(this.effect.params, {
      ...ctx,
      songTime: songSeconds,
      sceneIndex: pos.index,
      sceneTime: pos.sceneTime,
      sceneProgress: pos.sceneProgress,
      sceneFade: pos.sceneFade,
      sceneDuration: pos.sceneDuration,
    });
    return pos;
  }
}
