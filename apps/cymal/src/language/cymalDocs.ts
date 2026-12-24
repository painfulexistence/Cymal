import type { PatternVocabulary } from '@cymal/audio';
import { resolveDocs, type DocEntry, type DocsText, type PatternDocs, type PatternDocsOptions } from '@cymal/pattern-editor';
import type { CymalLocale } from '../i18n';
import { CYMAL_SOUNDS } from '../sampleMaps';

/**
 * The names Cymal documents: the editor's tables narrowed to what Cymal supports. The editor and the language
 * reference (LANGUAGE-REFERENCE.md) both read them from here, so the reference says exactly what the tooltips say.
 * No React or Pixi here: the reference's generator runs without the app.
 */

/** The texts of Cymal's own names, in each of its languages. */
const BANK_TEXT = {
  '808': { en: 'Cymal built-in 808 drum kit (MIT).', 'zh-TW': 'Cymal 內建的 808 鼓組（MIT）。' },
} satisfies Record<string, Record<CymalLocale, string>>;

/** Docs for Cymal's own banks, in `locale` (English when Cymal has no texts in it). */
export function cymalBanks(locale: string = 'en'): Record<string, DocEntry> {
  const lng: CymalLocale = locale === 'zh-TW' ? 'zh-TW' : 'en';
  return Object.fromEntries(Object.entries(BANK_TEXT).map(([name, text]) => [name, { sig: name, text: text[lng] }]));
}

/** What the editor is given: only what the pattern runtime implements, and only the sounds Cymal loads. */
export function cymalDocsOptions(vocabulary: PatternVocabulary): PatternDocsOptions {
  return {
    vocabulary,
    // allowlist derived from Cymal's actual loaded sample maps + synths (no tidal-drum-machines / Dirt-Samples)
    sounds: CYMAL_SOUNDS,
    banks: [],
    extraDocs: (locale) => ({ banks: cymalBanks(locale) }),
  };
}

/** The docs Cymal's editor works from: in English, or in `locale` with its `text` (`loadDocsText`). */
export function cymalDocs(vocabulary: PatternVocabulary, locale?: string, text?: DocsText): PatternDocs {
  return resolveDocs({ ...cymalDocsOptions(vocabulary), locale, text });
}
