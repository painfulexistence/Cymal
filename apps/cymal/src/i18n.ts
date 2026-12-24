import { addPanelText } from '@cymal/pattern-editor/panel';
import { docsTextFor } from '@cymal/pattern-editor';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { CYMAL_EN } from './locales/en';
import { RECIPE_NAMES_NS } from './locales/recipeNames';
import { TUTORIAL_EN } from './locales/tutorial.en';

/**
 * Cymal's language: the playground's words (namespaces `cymal` and `tutorial`), the editor panel's (`panel`) and
 * the editor's docs (`patternDocs`). English is built in; another language loads before the app first renders
 * (`loadLocale`). The order, as in #276: `?lang=` in the address (remembered), then the saved choice, then the browser's languages.
 */

export const CYMAL_LOCALES = ['en', 'zh-TW'] as const;
export type CymalLocale = (typeof CYMAL_LOCALES)[number];

/** Where the chosen language is remembered. */
export const LOCALE_KEY = 'cymal:locale';

/** A language tag as one Cymal has: zh-TW for Traditional Chinese (zh-HK, zh-MO, zh-Hant…), else English. */
export function cymalLocaleOf(tag: string | null | undefined): CymalLocale | null {
  if (!tag) return null;
  const t = tag.toLowerCase();
  if (t === 'en' || t.startsWith('en-')) return 'en';
  if (t === 'zh-tw' || t === 'zh-hk' || t === 'zh-mo' || t.startsWith('zh-hant')) return 'zh-TW';
  return null;
}

export interface LocaleSources {
  /** The address's query, e.g. `?lang=zh-TW`. */
  search?: string;
  /** The saved choice. */
  saved?: string | null;
  /** The browser's languages, most wanted first. */
  languages?: readonly string[];
}

/** The language to start in, and whether `?lang=` chose it (then it is to be remembered). */
export function resolveLocale({ search = '', saved, languages = [] }: LocaleSources): { locale: CymalLocale; fromQuery: boolean } {
  const asked = cymalLocaleOf(new URLSearchParams(search).get('lang'));
  if (asked) return { locale: asked, fromQuery: true };
  const kept = cymalLocaleOf(saved);
  if (kept) return { locale: kept, fromQuery: false };
  for (const lng of languages) {
    const found = cymalLocaleOf(lng);
    if (found) return { locale: found, fromQuery: false };
  }
  return { locale: 'en', fromQuery: false };
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function startLocale(): CymalLocale {
  if (typeof window === 'undefined') return 'en';
  const { locale, fromQuery } = resolveLocale({
    search: window.location.search,
    saved: storage()?.getItem(LOCALE_KEY),
    languages: navigator.languages?.length ? navigator.languages : [navigator.language],
  });
  if (fromQuery) storage()?.setItem(LOCALE_KEY, locale);
  return locale;
}

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'cymal';
    resources: { cymal: typeof CYMAL_EN; tutorial: typeof TUTORIAL_EN };
  }
}

/** Cymal's i18next instance, also the one `useTranslation` uses. */
export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  lng: startLocale(),
  fallbackLng: 'en',
  supportedLngs: [...CYMAL_LOCALES],
  ns: ['cymal', 'tutorial'],
  defaultNS: 'cymal',
  resources: { en: { cymal: CYMAL_EN, tutorial: TUTORIAL_EN } },
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
  initAsync: false,
});

/** Loads everything Cymal shows in `locale` into `i18n`: its own words, the panel's and the editor's docs. */
export async function loadLocale(locale: CymalLocale): Promise<void> {
  if (locale === 'en') return;
  const [{ CYMAL_ZH_TW }, { TUTORIAL_ZH_TW, RECIPE_NAMES_ZH_TW }] = await Promise.all([
    import('./locales/zh-TW'),
    import('./locales/tutorial.zh-TW'),
    addPanelText(i18n, locale),
    docsTextFor(i18n, locale),
  ]);
  i18n.addResourceBundle(locale, 'cymal', CYMAL_ZH_TW, true, true);
  i18n.addResourceBundle(locale, 'tutorial', TUTORIAL_ZH_TW, true, true);
  i18n.addResourceBundle(locale, RECIPE_NAMES_NS, RECIPE_NAMES_ZH_TW, true, true);
}

/** Switches Cymal to `locale` once its words have loaded, and remembers the choice. */
export async function setLocale(locale: CymalLocale): Promise<void> {
  await loadLocale(locale);
  storage()?.setItem(LOCALE_KEY, locale);
  await i18n.changeLanguage(locale);
}

const showLang = (lng: string) => {
  if (typeof document !== 'undefined') document.documentElement.lang = lng;
};
showLang(i18n.language);
i18n.on('languageChanged', showLang);
