import { describe, expect, it } from 'vitest';
import { TUTORIAL_RECIPE } from '../tutorialRecipe';
import { recipeNaming } from './recipeNames';
import { RECIPE_NAMES_ZH_TW } from './tutorial.zh-TW';

const voiceIds = TUTORIAL_RECIPE.voices.map((v) => v.id);
const optionKeys = TUTORIAL_RECIPE.voices.flatMap((v) => v.options.map((o) => `${v.id}/${o.id}`));
const groups = [...new Set(TUTORIAL_RECIPE.voices.flatMap((v) => v.options.flatMap((o) => (o.group ? [o.group] : []))))];

const nonEmpty = (names: Record<string, string>, keys: string[]) => keys.filter((k) => !names[k]?.trim());

describe('RECIPE_NAMES_ZH_TW', () => {
  it('names every voice, option and group of the tutorial recipe', () => {
    expect(nonEmpty(RECIPE_NAMES_ZH_TW.voices, voiceIds)).toEqual([]);
    expect(nonEmpty(RECIPE_NAMES_ZH_TW.options, optionKeys)).toEqual([]);
    expect(nonEmpty(RECIPE_NAMES_ZH_TW.groups, groups)).toEqual([]);
  });

  it('names nothing the recipe does not have', () => {
    expect(Object.keys(RECIPE_NAMES_ZH_TW.voices).filter((k) => !voiceIds.includes(k))).toEqual([]);
    expect(Object.keys(RECIPE_NAMES_ZH_TW.options).filter((k) => !optionKeys.includes(k))).toEqual([]);
    expect(Object.keys(RECIPE_NAMES_ZH_TW.groups).filter((k) => !groups.includes(k))).toEqual([]);
  });
});

describe('recipeNaming', () => {
  it('gives the recipe’s English names when there are no translations', () => {
    const naming = recipeNaming(undefined);
    for (const voice of TUTORIAL_RECIPE.voices) {
      expect(naming.voice(voice)).toBe(voice.label);
      for (const option of voice.options) {
        expect(naming.option(voice, option)).toBe(option.label);
        if (option.group) expect(naming.group(option.group)).toBe(option.group);
      }
    }
  });

  it('gives a translation when there is one, else the English name', () => {
    const lead = TUTORIAL_RECIPE.voices[0]!;
    const naming = recipeNaming({ voices: { [lead.id]: 'X' } });
    expect(naming.voice(lead)).toBe('X');
    expect(naming.option(lead, lead.options[0]!)).toBe(lead.options[0]!.label);
  });
});
