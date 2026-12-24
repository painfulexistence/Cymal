import { describe, expect, it } from 'vitest';
import { cymalLocaleOf, resolveLocale } from './i18n';

describe("Cymal's language", () => {
  it('maps language tags to the ones Cymal has', () => {
    expect(cymalLocaleOf('zh-TW')).toBe('zh-TW');
    expect(cymalLocaleOf('zh-tw')).toBe('zh-TW');
    expect(cymalLocaleOf('zh-HK')).toBe('zh-TW');
    expect(cymalLocaleOf('zh-MO')).toBe('zh-TW');
    expect(cymalLocaleOf('zh-Hant-TW')).toBe('zh-TW');
    expect(cymalLocaleOf('en-GB')).toBe('en');
    // Simplified Chinese and others: not yet
    expect(cymalLocaleOf('zh-CN')).toBeNull();
    expect(cymalLocaleOf('zh-Hans')).toBeNull();
    expect(cymalLocaleOf('ja')).toBeNull();
    expect(cymalLocaleOf('')).toBeNull();
  });

  it('takes ?lang= first, then the saved choice, then the browser', () => {
    const languages = ['zh-Hant-TW', 'en'];
    expect(resolveLocale({ search: '?lang=en', saved: 'zh-TW', languages })).toEqual({ locale: 'en', fromQuery: true });
    expect(resolveLocale({ search: '?lang=zh-TW', languages: ['en'] })).toEqual({ locale: 'zh-TW', fromQuery: true });
    expect(resolveLocale({ search: '', saved: 'en', languages })).toEqual({ locale: 'en', fromQuery: false });
    expect(resolveLocale({ search: '', languages })).toEqual({ locale: 'zh-TW', fromQuery: false });
  });

  it('skips what it does not know, and falls back to English', () => {
    expect(resolveLocale({ search: '?lang=fr', saved: 'xx', languages: ['ja', 'zh-HK'] })).toEqual({ locale: 'zh-TW', fromQuery: false });
    expect(resolveLocale({ search: '?v=abc', languages: ['ja', 'zh-CN'] })).toEqual({ locale: 'en', fromQuery: false });
    expect(resolveLocale({})).toEqual({ locale: 'en', fromQuery: false });
  });
});
