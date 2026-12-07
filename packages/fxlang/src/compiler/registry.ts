import type { FxPrimitiveDef } from '../types';

/**
 * Registry of named `FxPrimitiveDef` definitions used by the compiler and fluent `fx` builder.
 */
export class FxPrimitiveRegistry {
  private readonly defs = new Map<string, FxPrimitiveDef>();

  register(def: FxPrimitiveDef): this {
    this.defs.set(def.name, def);
    return this;
  }

  registerAll(defs: readonly FxPrimitiveDef[]): this {
    for (const def of defs) this.register(def);
    return this;
  }

  get(name: string): FxPrimitiveDef | undefined {
    return this.defs.get(name);
  }

  has(name: string): boolean {
    return this.defs.has(name);
  }

  list(): FxPrimitiveDef[] {
    return [...this.defs.values()];
  }

  clear(): void {
    this.defs.clear();
  }
}

/** Default global primitive registry. */
export const FxRegistry = new FxPrimitiveRegistry();
