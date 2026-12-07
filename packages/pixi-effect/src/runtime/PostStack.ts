import type { Container, Filter } from 'pixi.js';
import type { FxEffect } from './FxEffect';

export interface PostStackEntry {
  id: string;
  effect: FxEffect;
  enabled: boolean;
}

/**
 * Lightweight filter-chain manager for any Pixi `Container`.
 * Automatically sets `container.filters = null` when zero effects are enabled so idle effects
 * incur zero GPU passes or draw calls.
 */
export class PostStack {
  private readonly entries: PostStackEntry[] = [];
  private target: Container | null = null;
  private lastAttached: Filter[] = [];

  attach(container: Container | null): void {
    if (this.target && this.target !== container) {
      this.target.filters = null;
    }
    this.target = container;
    this.sync();
  }

  add(id: string, effect: FxEffect, enabled = true): this {
    const existing = this.entries.find((e) => e.id === id);
    if (existing) {
      existing.effect = effect;
      existing.enabled = enabled;
    } else {
      this.entries.push({ id, effect, enabled });
    }
    this.sync();
    return this;
  }

  setEnabled(id: string, enabled: boolean): void {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry || entry.enabled === enabled) return;
    entry.enabled = enabled;
    this.sync();
  }

  isEnabled(id: string): boolean {
    return this.entries.find((e) => e.id === id)?.enabled ?? false;
  }

  get(id: string): FxEffect | undefined {
    return this.entries.find((e) => e.id === id)?.effect;
  }

  sync(): void {
    if (!this.target) return;
    const next: Filter[] = [];
    for (let i = 0; i < this.entries.length; i++) {
      if (this.entries[i].enabled) next.push(this.entries[i].effect.filter);
    }
    const same =
      next.length === this.lastAttached.length && next.every((f, idx) => f === this.lastAttached[idx]);
    if (same) return;
    this.lastAttached = next;
    this.target.filters = next.length > 0 ? next : null;
  }

  destroy(destroyEffects = true): void {
    if (this.target) {
      this.target.filters = null;
      this.target = null;
    }
    if (destroyEffects) {
      for (const e of this.entries) e.effect.destroy();
    }
    this.entries.length = 0;
    this.lastAttached = [];
  }
}
