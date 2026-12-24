import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import i18next from 'i18next';
import { describe, expect, it } from 'vitest';
import { completionSource } from '../completion';
import { docsOf, patternDocs, resolveDocs } from '../docs';
import { docAt } from '../tooltips';
import { docsLocaleOf, EN_DOCS_TEXT, loadDocsText, type DocsText } from './docsText';
import { docsTextFor, localizedDocs, PATTERN_DOCS_NS } from './editorDocs';
import { ZH_TW_DOCS_TEXT } from './zh-TW';

function setup(code: string, text: DocsText, locale = 'zh-TW') {
  const at = code.indexOf('|');
  const doc = at < 0 ? code : code.slice(0, at) + code.slice(at + 1);
  const state = EditorState.create({ doc, extensions: [javascript(), patternDocs.of(resolveDocs({ locale, text }))] });
  ensureSyntaxTree(state, doc.length, 5000);
  return { state: state.update({}).state, at };
}

const textAt = (code: string, needle: string, text = ZH_TW_DOCS_TEXT) => {
  const { state } = setup(code, text);
  return docAt(state, code.indexOf(needle))?.entry.text ?? null;
};

/** Every string in a DocsText, by its path. */
function flat(text: object, path = ''): Record<string, string> {
  return Object.fromEntries(
    Object.entries(text).flatMap(([k, v]) => (typeof v === 'string' ? [[path + k, v]] : Object.entries(flat(v, `${path}${k}.`)))),
  );
}

describe('the zh-TW docs', () => {
  const en = flat(EN_DOCS_TEXT);
  const zh = flat(ZH_TW_DOCS_TEXT);

  it('have a text for every English one, and no others', () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    expect(Object.entries(zh).filter(([, v]) => !v.trim())).toEqual([]);
  });

  it('fill in the same names as the English templates', () => {
    const slots = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(EN_DOCS_TEXT.templates) as (keyof DocsText['templates'])[])
      expect(slots(ZH_TW_DOCS_TEXT.templates[key]), key).toEqual(slots(EN_DOCS_TEXT.templates[key]));
  });

  it('keep the code in backticks as it is', () => {
    const code = (s: string) => [...s.matchAll(/`[^`]+`/g)].map((m) => m[0]).sort();
    expect(Object.keys(en).filter((k) => code(zh[k]!).join() !== code(en[k]!).join())).toEqual([]);
  });

  it('load on their own', async () => {
    expect(await loadDocsText('zh-TW')).toBe(ZH_TW_DOCS_TEXT);
    expect(await loadDocsText('en')).toBe(EN_DOCS_TEXT);
    expect(await loadDocsText('fr')).toBe(EN_DOCS_TEXT);
  });
});

describe('the editor in zh-TW', () => {
  it('explains functions, methods, mini-notation and sounds in it', () => {
    expect(textAt('note("c3").lpf(800)', 'lpf')).toBe(ZH_TW_DOCS_TEXT.musicMethods.lpf);
    expect(textAt('stack(s("bd"))', 'stack')).toBe(ZH_TW_DOCS_TEXT.musicFunctions.stack);
    expect(textAt('s("bd ~ sd")', '~')).toBe(ZH_TW_DOCS_TEXT.mini['~']);
    expect(textAt('s("bd sd")', 'sd')).toBe(ZH_TW_DOCS_TEXT.musicSounds.sd);
    expect(textAt('note("[c3, e3]")', '[')).toBe(ZH_TW_DOCS_TEXT.miniLayers.brackets);
  });

  it('explains visuals, the visual globals and the music fields in it', () => {
    expect(textAt('osc(10).kaleid(4).out()', 'osc')).toBe(ZH_TW_DOCS_TEXT.fxText.osc);
    expect(textAt('osc(10).kaleid(4).out()', 'kaleid')).toBe(ZH_TW_DOCS_TEXT.fxText.kaleid);
    expect(textAt('osc(10).out()', 'out')).toBe(ZH_TW_DOCS_TEXT.out);
    expect(textAt('osc(() => m.energy).out()', 'energy')).toBe(ZH_TW_DOCS_TEXT.musicFields.energy);
    expect(textAt('speed = 2', 'speed')).toBe(ZH_TW_DOCS_TEXT.fxGlobals.speed);
  });

  it('fills in its own sentences: notes, MIDI numbers, struct hits', () => {
    expect(textAt('note("c4")', 'c4')).toBe('音符 C4：MIDI 60。八度數字越大音越高，4 大約在中央 C 附近。');
    expect(textAt('note("60")', '60')).toBe('MIDI 音符 60：C4。60 是中央 C。');
    expect(textAt('s("bd").struct("x ~")', 'x')).toBe(ZH_TW_DOCS_TEXT.templates.hit);
  });

  it('completes scales with their zh-TW texts', () => {
    const { state, at } = setup('n("0 2").scale("C:mi|")', ZH_TW_DOCS_TEXT);
    const result = completionSource(false)(new CompletionContext(state, at, true)) as CompletionResult | null;
    const minor = result?.options.find((o) => o.label === 'minor');
    expect(minor?.detail ?? minor?.info).toBeTruthy();
    expect(docsOf(state).scales.minor).toBe(ZH_TW_DOCS_TEXT.scales.minor);
  });

  it('keeps names, signatures and examples in code', () => {
    const zh = resolveDocs({ locale: 'zh-TW', text: ZH_TW_DOCS_TEXT });
    const en = resolveDocs();
    expect(zh.methods.lpf!.sig).toBe(en.methods.lpf!.sig);
    expect(zh.methods.lpf!.example).toBe(en.methods.lpf!.example);
    expect(Object.keys(zh.fx.sources)).toEqual(Object.keys(en.fx.sources));
  });
});

describe('following an i18next instance', () => {
  it('picks the first of its languages the docs have', () => {
    expect(docsLocaleOf(['zh-TW', 'en'])).toBe('zh-TW');
    expect(docsLocaleOf(['fr', 'en'])).toBe('en');
    expect(docsLocaleOf([])).toBe('en');
  });

  it('starts in its language when the texts are loaded, and in English until then', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'zh-TW', fallbackLng: 'en', resources: {} });
    const before = EditorState.create({ extensions: localizedDocs(i18n, {}) });
    expect(docsOf(before).locale).toBe('en');
    // loading keeps them in the instance, for the next editor
    expect(await docsTextFor(i18n, 'zh-TW')).toBe(ZH_TW_DOCS_TEXT);
    expect(i18n.hasResourceBundle('zh-TW', PATTERN_DOCS_NS)).toBe(true);
    const after = EditorState.create({ extensions: localizedDocs(i18n, {}) });
    expect(docsOf(after).locale).toBe('zh-TW');
    expect(docsOf(after).methods.lpf!.text).toBe(ZH_TW_DOCS_TEXT.musicMethods.lpf);
  });

  it("gives an app's own docs in the language", () => {
    const docs = resolveDocs({
      locale: 'zh-TW',
      text: ZH_TW_DOCS_TEXT,
      extraDocs: (locale) => ({ banks: { '808': { sig: '808', text: locale === 'zh-TW' ? '內建 808 鼓組。' : 'Built-in 808 kit.' } } }),
    });
    expect(docs.bankEntry('808')?.text).toBe('內建 808 鼓組。');
  });
});
