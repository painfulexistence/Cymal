import { Compartment, type Extension } from '@codemirror/state';
import { ViewPlugin } from '@codemirror/view';
import type { i18n as I18n } from 'i18next';
import { patternDocs, resolveDocs, type PatternDocsOptions } from '../docs';
import { docsLocaleOf, EN_DOCS_TEXT, loadDocsText, type DocsLocale, type DocsText } from './docsText';

/** The i18next namespace the docs' texts are kept in, once loaded. */
export const PATTERN_DOCS_NS = 'patternDocs';

/** The language of `i18n` the docs have: its language, else the first of its fallbacks they have, else English. */
function localeOf(i18n: I18n): DocsLocale {
  return docsLocaleOf(i18n.languages?.length ? i18n.languages : [i18n.language]);
}

/** The docs' texts in `locale`, from `i18n` when it has them; loaded into it otherwise. */
export async function docsTextFor(i18n: I18n, locale: DocsLocale): Promise<DocsText> {
  if (locale === 'en') return EN_DOCS_TEXT;
  const have = i18n.getResourceBundle(locale, PATTERN_DOCS_NS) as DocsText | undefined;
  if (have) return have;
  const text = await loadDocsText(locale);
  i18n.addResourceBundle(locale, PATTERN_DOCS_NS, text, true, true);
  return text;
}

/**
 * The editor's docs in `i18n`'s language, following it when it changes. Until a language other than English has
 * loaded, the docs are in English; then the tooltips and completion switch without the editor being made again.
 */
export function localizedDocs(i18n: I18n, options: PatternDocsOptions): Extension {
  const compartment = new Compartment();
  const docsIn = (locale: string, text: DocsText) => patternDocs.of(resolveDocs({ ...options, locale, text }));
  const start = localeOf(i18n);
  const loaded = start === 'en' ? EN_DOCS_TEXT : (i18n.getResourceBundle(start, PATTERN_DOCS_NS) as DocsText | undefined);
  return [
    compartment.of(loaded ? docsIn(start, loaded) : docsIn('en', EN_DOCS_TEXT)),
    ViewPlugin.define((view) => {
      let shown: DocsLocale = loaded ? start : 'en';
      let gone = false;
      const follow = async () => {
        const locale = localeOf(i18n);
        if (locale === shown) return;
        const text = await docsTextFor(i18n, locale);
        // the view closed, or the language changed again while this one loaded
        if (gone || localeOf(i18n) !== locale) return;
        shown = locale;
        view.dispatch({ effects: compartment.reconfigure(docsIn(locale, text)) });
      };
      i18n.on('languageChanged', follow);
      void follow();
      return {
        destroy() {
          gone = true;
          i18n.off('languageChanged', follow);
        },
      };
    }),
  ];
}
