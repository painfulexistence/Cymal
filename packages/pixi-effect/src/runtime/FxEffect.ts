import type { FxEffectOptions, FxEffectStats, FxPassList } from '@cymal/fxlang/types';
import { FxFilter } from './FxFilter';
import { FxParams } from './FxParams';

/**
 * Top-level handle for a composable Pixi v8 effect.
 *
 * Does not require a `Renderer` at construction time so it can be created safely inside
 * React `useMemo` before `<Application>` finishes initializing.
 */
export class FxEffect {
  readonly params: FxParams;
  readonly filter: FxFilter;

  constructor(passList: FxPassList, options: FxEffectOptions = {}) {
    this.params = new FxParams(passList);
    this.filter = new FxFilter(passList, this.params, options);
  }

  get time(): number {
    return this.filter.time;
  }

  set time(seconds: number) {
    this.filter.time = seconds;
  }

  get stats(): FxEffectStats {
    return this.filter.stats;
  }

  /** Hot-swap the effect's PassList, preserving matching parameter values and cached shaders. */
  setPassList(next: FxPassList): void {
    this.params.syncFromPassList(next);
    this.filter.setPassList(next);
  }

  /** Forget stateful history (feedback trails) without touching params or shaders. */
  resetState(): void {
    this.filter.resetState();
  }

  destroy(): void {
    this.filter.destroy();
  }
}
