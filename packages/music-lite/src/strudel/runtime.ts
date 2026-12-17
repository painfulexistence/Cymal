import type { PatternRuntime } from '@cymal/audio';
import { evaluateSnippet, evaluateSnippetMemo, strudelVocabulary, type EvaluatedSnippet } from './PatternParser';
import { createStrudelScheduler } from './StrudelScheduler';

/** Strudel as a pattern runtime: its evaluator, `StrudelScheduler`, and the names it knows. */
export const strudelRuntime: PatternRuntime<EvaluatedSnippet> = {
  evaluateSnippet,
  evaluateSnippetMemo,
  createScheduler: createStrudelScheduler,
  // Read on first use: listing the methods sets Strudel up, which importing this module must not do
  get vocabulary() {
    return strudelVocabulary();
  },
};
