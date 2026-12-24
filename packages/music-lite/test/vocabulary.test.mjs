import { describe, expect, it } from 'vitest';
import { evaluateSnippet, strudelRuntime } from '../src/index.ts';

// The vocabulary is read off the evaluator's scope and Strudel's pattern prototype; these check it matches what
// code can use, so an editor offering it never offers code that fails.
describe('strudelRuntime.vocabulary', () => {
  const { functions, methods } = strudelRuntime.vocabulary;

  it.each(functions)('%s is in a snippet’s scope', (name) => {
    expect(() => evaluateSnippet(`if (typeof ${name} === 'undefined') throw new Error('missing'); s("bd")`)).not.toThrow();
  });

  it('lists the methods code calls, the ones setup registers and Strudel’s getter operators included', () => {
    for (const name of ['s', 'gain', 'lpf', 'room', 'fast', 'jux', 'every', 'voicing', 'scale', 'octave', 'transpose', 'add', 'mul']) {
      expect(methods).toContain(name);
    }
  });

  it('lists no method a pattern lacks', () => {
    const { pattern } = evaluateSnippet('s("bd")');
    expect(methods.filter((name) => pattern[name] === undefined)).toEqual([]);
  });
});
