// Imports the compiler subpath only, never the package root: the default registry has to resolve the
// built-ins without a registration import that a bundler could drop (issue #79).
import { describe, expect, it } from 'vitest';
import { compileFx, compileFxSource, fx, FxPrimitiveRegistry, FxRegistry } from '../src/compiler';
import type { FxPrimitiveDef } from '../src/types';

describe('default FxRegistry', () => {
  it('compiles built-in primitives through @cymal/fxlang/compiler alone', () => {
    expect(compileFxSource('src().out()').passList.passes.length).toBeGreaterThan(0);
    expect(compileFx(fx.osc(13, 0, 1).kaleid()).passes.length).toBeGreaterThan(0);
    expect(FxRegistry.has('src')).toBe(true);
  });

  it('leaves a registry built without a seed empty', () => {
    const registry = new FxPrimitiveRegistry();
    expect(registry.list()).toEqual([]);
    expect(() => compileFxSource('src().out()', { registry })).toThrow(/Unknown effect primitive "src"/);
  });

  it('keeps a definition registered before the seed has loaded', () => {
    const builtin: FxPrimitiveDef = { ...FxRegistry.get('src')!, glsl: 'builtin' };
    const override: FxPrimitiveDef = { ...builtin, glsl: 'override' };
    const registry = new FxPrimitiveRegistry(() => [builtin]);
    registry.register(override);
    expect(registry.get('src')).toBe(override);
  });

  it('stays empty when cleared before the seed has loaded', () => {
    const registry = new FxPrimitiveRegistry(() => [FxRegistry.get('src')!]);
    registry.clear();
    expect(registry.list()).toEqual([]);
  });
});
