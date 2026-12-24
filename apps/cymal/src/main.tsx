import { PanelI18nProvider } from '@cymal/pattern-editor/panel';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { i18n, loadLocale, type CymalLocale } from './i18n';

// A language other than English loads before the first render, so nothing shows in English first
void loadLocale(i18n.language as CymalLocale)
  .catch((error) => console.warn('[cymal] could not load the language; staying in English', error))
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <PanelI18nProvider i18n={i18n}>
          <App />
        </PanelI18nProvider>
      </StrictMode>,
    );
  });
