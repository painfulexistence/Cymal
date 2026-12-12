/**
 * Tutorial mode (the first visit): a song is built from voices named by their role (lead,
 * arp, chords, pad, bass, drums, decor), each with interchangeable options. The song code is
 * generated from the picks, so it always matches them; it is only edited by hand once the tutorial
 * is over.
 */

export interface RecipeOption {
  id: string;
  label: string;
  /** One or more `stack()` entries, indented two spaces, with no trailing comma. */
  code: string;
  /** The genre the option fits (options are grouped by it). */
  group?: string;
  /** Tempo of that genre, used when this option's voice sets the tempo. */
  bpm?: number;
}

export interface RecipeVoice {
  id: string;
  label: string;
  options: RecipeOption[];
}

export interface Recipe {
  /** The voice whose picked option's `bpm` sets the tempo. */
  bpmVoice?: string;
  defaultBpm: number;
  voices: RecipeVoice[];
}

/** Voice id → option id. */
export type RecipePicks = Record<string, string>;

export interface ComposedRecipe {
  code: string;
  /** Where each voice's code is in `code`. */
  ranges: Record<string, { from: number; to: number }>;
}

export function pickedOption(voice: RecipeVoice, picks: Partial<RecipePicks>): RecipeOption {
  return voice.options.find((o) => o.id === picks[voice.id]) ?? voice.options[0]!;
}

/** Picks with every voice set to a valid option (the first one when missing or unknown). */
export function normalizePicks(recipe: Recipe, picks: Partial<RecipePicks> = {}): RecipePicks {
  return Object.fromEntries(recipe.voices.map((v) => [v.id, pickedOption(v, picks).id]));
}

export function recipeBpm(recipe: Recipe, picks: Partial<RecipePicks>): number {
  const voice = recipe.voices.find((v) => v.id === recipe.bpmVoice);
  return (voice && pickedOption(voice, picks).bpm) || recipe.defaultBpm;
}

/** Song code for the given picks (the first option of a voice when not given). */
export function composeRecipe(recipe: Recipe, picks: Partial<RecipePicks> = {}): ComposedRecipe {
  let code = `setcps(${recipeBpm(recipe, picks)}/60/4)\n\nstack(\n`;
  const ranges: ComposedRecipe['ranges'] = {};
  recipe.voices.forEach((voice, i) => {
    if (i > 0) code += ',\n\n';
    const block = pickedOption(voice, picks).code;
    ranges[voice.id] = { from: code.length, to: code.length + block.length };
    code += block;
  });
  code += '\n)';
  return { code, ranges };
}
