import type { i18n as I18n } from 'i18next';
import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { docsLocaleOf } from '../i18n/docsText';
import { PANEL_EN, type PanelText, type PanelTextKey } from '../i18n/panel/en';
import { fill } from '../i18n/templates';

/**
 * The panel's own words in the app's language. An app gives its i18next instance with `PanelI18nProvider` and
 * loads the words with `loadPanelText`; without one, the panel speaks English.
 */

/** The i18next namespace the panel's words are kept in. */
export const PANEL_NS = 'panel';

const PanelI18nContext = createContext<I18n | null>(null);

/** Gives the panel the app's i18next instance. */
export function PanelI18nProvider({ i18n, children }: { i18n: I18n; children: ReactNode }) {
  return <PanelI18nContext.Provider value={i18n}>{children}</PanelI18nContext.Provider>;
}

/** The panel's words in `locale` (English is built in; the others load on their own). */
export async function loadPanelText(locale: string): Promise<PanelText> {
  if (locale === 'zh-TW') return (await import('../i18n/panel/zh-TW')).PANEL_ZH_TW;
  return PANEL_EN;
}

/** Loads the panel's words in `locale` into `i18n`, so the panel can show them. */
export async function addPanelText(i18n: I18n, locale: string): Promise<void> {
  if (i18n.hasResourceBundle(locale, PANEL_NS)) return;
  i18n.addResourceBundle(locale, PANEL_NS, await loadPanelText(locale), true, true);
}

const noop = () => () => {};

/** The panel's words, following the instance's language. `t(key, values)` fills in `{{name}}`. */
export function usePanelText(): (key: PanelTextKey, values?: Record<string, string | number>) => string {
  const i18n = useContext(PanelI18nContext);
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!i18n) return () => {};
      i18n.on('languageChanged', onChange);
      i18n.store.on('added', onChange);
      return () => {
        i18n.off('languageChanged', onChange);
        i18n.store.off('added', onChange);
      };
    },
    [i18n],
  );
  const localeOf = (i: I18n) => docsLocaleOf(i.languages?.length ? i.languages : [i.language]);
  // the language, and whether its words have loaded
  const lng = useSyncExternalStore(
    i18n ? subscribe : noop,
    () => (i18n ? `${localeOf(i18n)}:${i18n.hasResourceBundle(localeOf(i18n), PANEL_NS)}` : 'en'),
    () => 'en',
  );
  return useCallback(
    (key, values = {}) => {
      const words = i18n ? (i18n.getResourceBundle(localeOf(i18n), PANEL_NS) as PanelText | undefined) : undefined;
      return fill(words?.[key] ?? PANEL_EN[key], values);
    },
    // lng: a new function when the language changes, so callers render again
    [i18n, lng], // eslint-disable-line react-hooks/exhaustive-deps
  );
}
