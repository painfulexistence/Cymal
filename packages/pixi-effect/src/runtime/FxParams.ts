import type { UniformData, UniformGroup } from 'pixi.js';
import type { FxPassList, FxParamSlot, FxParamType, FxParamValue } from '@cymal/fxlang/types';

function paramLength(type: FxParamType): number {
  if (type === 'f32') return 1;
  if (type === 'vec2') return 2;
  return 4;
}

function cloneValue(type: FxParamType, value: FxParamValue): number | Float32Array {
  if (type === 'f32') {
    return typeof value === 'number' ? value : Number(value[0] ?? 0);
  }
  const len = paramLength(type);
  const arr = new Float32Array(len);
  if (typeof value === 'number') {
    arr.fill(value);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Number(value[i] ?? 0);
  }
  return arr;
}

/**
 * Parameter store for `FxEffect`.
 * Keeps live values across `setPassList()` hot-swaps and writes directly into Pixi `UniformGroup`s
 * with zero per-frame allocations.
 */
export class FxParams {
  private readonly types = new Map<string, FxParamType>();
  private readonly values = new Map<string, number | Float32Array>();

  constructor(passList: FxPassList) {
    this.syncFromPassList(passList);
  }

  /** Reconcile parameter slots on hot-swap: keep current values for matching names, init new ones to defaults. */
  syncFromPassList(passList: FxPassList): void {
    const nextNames = new Set<string>();
    for (const pass of passList.passes) {
      for (const slot of pass.resources.params) {
        nextNames.add(slot.name);
        const prevType = this.types.get(slot.name);
        // Compiler auto-generated literal/dynamic slots (`p_0_1`, `p_dyn_0_0`, and a multipass primitive's
        // `p_mp0_ink`) belong to a specific compiled graph and must reset to the new PassList's defaults on
        // hot-swap; named `fxParam()` uniforms are preserved.
        const isAutoSlot = /^p_(?:(?:dyn_)?\d+_\d+|mp\d+_\w+)$/.test(slot.name);
        if (isAutoSlot || prevType !== slot.type || !this.values.has(slot.name)) {
          this.types.set(slot.name, slot.type);
          this.values.set(slot.name, cloneValue(slot.type, slot.default));
        }
      }
    }
    for (const key of this.types.keys()) {
      if (!nextNames.has(key)) {
        this.types.delete(key);
        this.values.delete(key);
      }
    }
  }

  has(name: string): boolean {
    return this.values.has(name);
  }

  keys(): string[] {
    return [...this.values.keys()];
  }

  get(name: string): number | readonly number[] | undefined {
    const v = this.values.get(name);
    if (v === undefined) return undefined;
    return typeof v === 'number' ? v : Array.from(v);
  }

  set(name: string, value: FxParamValue): void {
    const type = this.types.get(name);
    if (!type) return;
    if (type === 'f32') {
      this.values.set(name, typeof value === 'number' ? value : Number(value[0] ?? 0));
      return;
    }
    const existing = this.values.get(name);
    const arr = existing instanceof Float32Array ? existing : new Float32Array(paramLength(type));
    if (typeof value === 'number') {
      arr.fill(value);
    } else {
      for (let i = 0; i < arr.length; i++) arr[i] = Number(value[i] ?? 0);
    }
    this.values.set(name, arr);
  }

  /** Build initial Pixi `UniformGroup` entries for a pass's parameter slots. */
  createUniformDefs(slots: readonly FxParamSlot[]): Record<string, UniformData> {
    const defs: Record<string, UniformData> = {};
    for (const slot of slots) {
      const live = this.values.get(slot.name);
      if (slot.type === 'f32') {
        defs[slot.name] = {
          value: typeof live === 'number' ? live : Number(Array.isArray(slot.default) ? slot.default[0] : slot.default),
          type: 'f32',
        };
      } else {
        const len = paramLength(slot.type);
        const buf = new Float32Array(len);
        if (live instanceof Float32Array) buf.set(live);
        else if (typeof slot.default === 'number') buf.fill(slot.default);
        else for (let i = 0; i < len; i++) buf[i] = Number(slot.default[i] ?? 0);
        defs[slot.name] = {
          value: buf,
          type: slot.type === 'vec2' ? 'vec2<f32>' : 'vec4<f32>',
        };
      }
    }
    return defs;
  }

  /** Copy current values into a pass's `UniformGroup` without allocating. */
  writeToUniformGroup(slots: readonly FxParamSlot[], group: UniformGroup): void {
    const u = group.uniforms;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const live = this.values.get(slot.name);
      if (live === undefined) continue;
      if (typeof live === 'number') {
        u[slot.name] = live;
      } else {
        const dst = u[slot.name] as Float32Array;
        dst.set(live);
      }
    }
  }
}
