// The editor's tooltips follow Cymal's language: switching it reloads the docs in place, without a new editor.
import { javascript } from '@codemirror/lang-javascript';
import { EditorView } from '@codemirror/view';
import { strudelRuntime } from '@cymal/music-lite';
import { patternDocs, patternEditor } from '@cymal/pattern-editor';
import i18next from 'i18next';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cymalDocsOptions } from '../language/cymalDocs';

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((v) => v.destroy()));

describe("the editor's docs", () => {
  test('switch language with the i18n instance', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'en', fallbackLng: 'en', resources: {} });
    const view = new EditorView({
      doc: 's("bd").bank("808").lpf(800)',
      extensions: [javascript(), patternEditor({ ...cymalDocsOptions(strudelRuntime.vocabulary), i18n })],
      parent: document.body,
    });
    views.push(view);
    const docs = () => view.state.facet(patternDocs);
    expect(docs().locale).toBe('en');
    const english = docs().methods.lpf!.text;

    await i18n.changeLanguage('zh-TW');
    await vi.waitFor(() => expect(docs().locale).toBe('zh-TW'));
    expect(docs().methods.lpf!.text).not.toBe(english);
    // Cymal's own bank is translated too
    expect(docs().bankEntry('808')?.text).toContain('內建');

    await i18n.changeLanguage('en');
    await vi.waitFor(() => expect(docs().locale).toBe('en'));
    expect(docs().methods.lpf!.text).toBe(english);
  });
});
