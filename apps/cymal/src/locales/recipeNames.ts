import { useTranslation } from 'react-i18next';
import type { RecipeOption, RecipeVoice } from '../recipes';

/**
 * The names in tutorial mode's recipe (voices, options, the genres they are grouped by) in another language. The
 * recipe keeps the English names; a translation is looked up by id here, and the English name shown when there is
 * none. Every name having one is checked by `recipeNames.test.ts`, as the recipe's ids aren't types.
 */
export interface RecipeNames {
  /** By voice id: `lead`. */
  voices: Record<string, string>;
  /** By voice id and option id: `lead/lofi-rhodes`. */
  options: Record<string, string>;
  /** By the English genre name: `Lo-fi Hip Hop`. */
  groups: Record<string, string>;
}

/** The i18next namespace the names are kept in. */
export const RECIPE_NAMES_NS = 'recipeNames';

export interface RecipeNaming {
  voice(voice: RecipeVoice): string;
  option(voice: RecipeVoice, option: RecipeOption): string;
  group(group: string): string;
}

/** Names in `names`, else the recipe's own English ones. */
export function recipeNaming(names: Partial<RecipeNames> | undefined): RecipeNaming {
  return {
    voice: (voice) => names?.voices?.[voice.id] ?? voice.label,
    option: (voice, option) => names?.options?.[`${voice.id}/${option.id}`] ?? option.label,
    group: (group) => names?.groups?.[group] ?? group,
  };
}

/** The recipe's names in Cymal's language, following it. */
export function useRecipeNames(): RecipeNaming {
  const { i18n } = useTranslation();
  return recipeNaming(i18n.getResourceBundle(i18n.language, RECIPE_NAMES_NS) as RecipeNames | undefined);
}
