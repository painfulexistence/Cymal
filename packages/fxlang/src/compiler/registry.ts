import { BUILTIN_PRIMITIVES } from '../primitives';
import type { FxDomain, FxPrimitiveDef } from '../types';

export type FxDomainKey = FxDomain | 'source';

export function getPrimitiveInputDomainKey(def: FxPrimitiveDef): FxDomainKey {
  if (def.inputDomain !== undefined) {
    return def.inputDomain === null ? 'source' : def.inputDomain;
  }
  return def.category === 'source' ? 'source' : 'V4Field2D';
}

export function getPrimitiveOutputDomain(def: FxPrimitiveDef): FxDomain {
  return def.outputDomain ?? 'V4Field2D';
}

/**
 * Registry of named `FxPrimitiveDef` definitions used by the compiler and fluent `fx` builder.
 * Supports per-domain split registration (e.g. `union` on `Sdf2D` vs `union` on `Sdf3D`)
 * while preserving backwards-compatible single-argument `get(name)` lookups.
 */
export class FxPrimitiveRegistry {
  private readonly defs = new Map<string, Map<FxDomainKey, FxPrimitiveDef>>();
  private seed: (() => readonly FxPrimitiveDef[]) | undefined;

  /**
   * @param seed Definitions loaded on the registry's first use (read or write) rather than at
   * construction, so creating a registry at module scope stays free of side effects.
   */
  constructor(seed?: () => readonly FxPrimitiveDef[]) {
    this.seed = seed;
  }

  /** Runs before every access, so an explicit `register()` always lands on top of the seed. */
  private ensureSeeded(): void {
    const seed = this.seed;
    if (!seed) return;
    this.seed = undefined;
    for (const def of seed()) this.register(def);
  }

  register(def: FxPrimitiveDef): this {
    this.ensureSeeded();
    const key = getPrimitiveInputDomainKey(def);
    let byDomain = this.defs.get(def.name);
    if (!byDomain) {
      byDomain = new Map();
      this.defs.set(def.name, byDomain);
    }
    byDomain.set(key, def);
    return this;
  }

  registerAll(defs: readonly FxPrimitiveDef[]): this {
    for (const def of defs) this.register(def);
    return this;
  }

  get(name: string, inputDomain?: FxDomain | null): FxPrimitiveDef | undefined {
    this.ensureSeeded();
    const byDomain = this.defs.get(name);
    if (!byDomain) return undefined;
    if (inputDomain !== undefined) {
      const key: FxDomainKey = inputDomain === null ? 'source' : inputDomain;
      return byDomain.get(key);
    }
    return byDomain.get('V4Field2D') ?? byDomain.get('source') ?? byDomain.values().next().value;
  }

  listByName(name: string): FxPrimitiveDef[] {
    this.ensureSeeded();
    const byDomain = this.defs.get(name);
    return byDomain ? [...byDomain.values()] : [];
  }

  has(name: string, inputDomain?: FxDomain | null): boolean {
    return this.get(name, inputDomain) !== undefined;
  }

  list(): FxPrimitiveDef[] {
    this.ensureSeeded();
    const out: FxPrimitiveDef[] = [];
    for (const byDomain of this.defs.values()) {
      for (const def of byDomain.values()) out.push(def);
    }
    return out;
  }

  /** Empties the registry, including a seed that has not loaded yet. */
  clear(): void {
    this.seed = undefined;
    this.defs.clear();
  }
}

/**
 * Default global primitive registry. It holds the built-in primitives, loaded on first use, so it
 * resolves them from any entry point (`@cymal/fxlang`, `@cymal/fxlang/compiler`) without a
 * registration import that a bundler could tree-shake away.
 */
export const FxRegistry = /* @__PURE__ */ new FxPrimitiveRegistry(() => BUILTIN_PRIMITIVES);
