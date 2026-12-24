/**
 * Tutorial mode's words, in English: the cards' own words, and the names of the voices, their options and the
 * genres they are grouped by. The recipe (`tutorialRecipe.ts`) keeps the English names; these are looked up by
 * id when shown.
 */
export const TUTORIAL_EN = {
  /** The cards' group, for screen readers. */
  tutorial: 'Tutorial',
  /** A row's left end: the voice's previous option. */
  previous: 'Previous {{voice}}',
  /** A row's right end: the voice's next option. */
  next: 'Next {{voice}}',
  /** An option's tooltip: the genre it fits. */
  fits: 'Fits: {{genre}}',
} as const;
