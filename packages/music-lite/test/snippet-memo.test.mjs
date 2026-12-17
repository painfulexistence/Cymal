// The engine and the app's visual evaluate the same code; they must share one evaluation.
import { expect, test } from 'vitest';
import { evaluatePatternMemo, evaluateSnippetMemo } from '../src/strudel/index.ts';

test('the same code is evaluated once and shared by the music and the visual', () => {
  const code = 'note("c3 e3").s("sine")';
  const snippet = evaluateSnippetMemo(code);
  expect(evaluateSnippetMemo(code)).toBe(snippet);
  expect(evaluatePatternMemo(code).pattern).toBe(snippet.pattern);
});

test('new code is evaluated again', () => {
  const a = evaluateSnippetMemo('note("c3").s("sine")');
  const b = evaluateSnippetMemo('note("d3").s("sine")');
  expect(b.pattern).not.toBe(a.pattern);
});

test('a failure is cached: the same error is thrown again', () => {
  const code = '42';
  const caught = (fn) => {
    try {
      fn();
    } catch (error) {
      return error;
    }
    return null;
  };
  const first = caught(() => evaluateSnippetMemo(code));
  expect(first?.message).toMatch(/Strudel Pattern/);
  expect(caught(() => evaluatePatternMemo(code))).toBe(first);
});
