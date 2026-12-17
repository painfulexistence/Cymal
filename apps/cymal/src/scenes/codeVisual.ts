// The code's own visual, kept out of StagePostEffects: evaluating a snippet needs the Strudel runtime,
// which doesn't load in Node, and tests that only want the preset table import StagePostEffects.
import { compileFxLive, type CompiledFxLive } from '@cymal/pixi-effect';
import { evaluateSnippetMemo } from '@cymal/music-lite';

/** The visual the code draws (its `.out()` chain, else its last top-level chain), compiled; `live` is null when it has none. */
export interface CodeVisual {
  readonly live: CompiledFxLive | null;
  readonly error: string | null;
}

export const NO_CODE_VISUAL: CodeVisual = { live: null, error: null };

/** Compile the visual half of the editor's code (music and visuals run as one snippet). */
export function compileCodeVisual(code: string): CodeVisual {
  if (!code.trim()) return NO_CODE_VISUAL;
  try {
    const { visual } = evaluateSnippetMemo(code);
    if (!visual) return NO_CODE_VISUAL;
    const compiled = compileFxLive(visual.chain);
    return { live: visual.speed ? { ...compiled, speed: visual.speed } : compiled, error: null };
  } catch (err) {
    // The music path reports evaluation errors; this one is about the visual.
    return { live: null, error: err instanceof Error ? err.message : String(err) };
  }
}
