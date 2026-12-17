import type { PatternSchedulerFactory } from './patternScheduler';

/**
 * The names a pattern language knows, so an editor can complete and explain only what the code can use.
 * Plain lists, not read off live objects: an editor needs them before any code runs.
 */
export interface PatternVocabulary {
  /** Names in scope on their own: `s`, `note`, `stack`, `sine`, `setcps`… */
  readonly functions: readonly string[];
  /** Names called on a pattern: `.gain`, `.lpf`, `.fast`… */
  readonly methods: readonly string[];
  /** Mini-notation symbol characters the runtime parses (`~`, `*`, `(`, `{`, `|`, `%`…). Omit to assume all documented symbols. */
  readonly miniNotation?: readonly string[];
}

/** What evaluating a snippet gives every caller: the tempo it sets, if it sets one. */
export interface PatternSnippet {
  /** Cycles per second set by the code (`setcps` / `setcpm`), if any. */
  readonly cps?: number;
}

/**
 * A pattern language as one unit: how it evaluates a snippet, the scheduler that plays it, and the names it
 * knows. Picking a language means picking one of these, so the engine, the visuals and the editor never
 * disagree about what the code means.
 */
export interface PatternRuntime<Snippet extends PatternSnippet = PatternSnippet> {
  /** Evaluate `code`. Throws if it does not evaluate. */
  evaluateSnippet(code: string): Snippet;
  /** `evaluateSnippet`, sharing one evaluation between callers of the same code (the engine and the visuals). */
  evaluateSnippetMemo(code: string): Snippet;
  /** Makes the scheduler an engine plays the language with. */
  readonly createScheduler: PatternSchedulerFactory;
  readonly vocabulary: PatternVocabulary;
}
