import i18next from 'i18next';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PANEL_EN } from '../i18n/panel/en';
import { PANEL_ZH_TW } from '../i18n/panel/zh-TW';
import { PlayButton, UnsavedMark } from './controls';
import { addPanelText, PANEL_NS, PanelI18nProvider } from './i18n';
import { VolumeBars } from './VolumeBars';

const slots = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe("the panel's words", () => {
  it('are in English without an i18next instance', () => {
    expect(renderToStaticMarkup(<PlayButton playing={false} onClick={() => {}} />)).toContain('aria-label="Play"');
    expect(renderToStaticMarkup(<UnsavedMark />)).toContain('● unsaved');
  });

  it("are in the instance's language once loaded", async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'zh-TW', fallbackLng: 'en', resources: {} });
    // not loaded yet: English
    const before = renderToStaticMarkup(
      <PanelI18nProvider i18n={i18n}>
        <PlayButton playing onClick={() => {}} />
      </PanelI18nProvider>,
    );
    expect(before).toContain('aria-label="Pause"');
    await addPanelText(i18n, 'zh-TW');
    expect(i18n.hasResourceBundle('zh-TW', PANEL_NS)).toBe(true);
    const html = renderToStaticMarkup(
      <PanelI18nProvider i18n={i18n}>
        <PlayButton playing onClick={() => {}} />
        <VolumeBars value={0.5} onChange={() => {}} />
      </PanelI18nProvider>,
    );
    expect(html).toContain(`aria-label="${PANEL_ZH_TW.pause}"`);
    expect(html).toContain('音量 50%');
  });

  it('fill in the same names in zh-TW as in English', () => {
    for (const key of Object.keys(PANEL_EN) as (keyof typeof PANEL_EN)[]) {
      expect(slots(PANEL_ZH_TW[key]), key).toEqual(slots(PANEL_EN[key]));
      expect(PANEL_ZH_TW[key].trim(), key).not.toBe('');
    }
  });
});
