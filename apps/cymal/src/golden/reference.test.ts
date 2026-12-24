// The language reference (LANGUAGE-REFERENCE.md, and LANGUAGE-REFERENCE.zh-TW.md from the docs in Traditional Chinese) against the
// editor's docs: every name the editor documents is grouped, the committed files are what the generator writes,
// and every example runs. In the browser, because the
// vocabulary is read off Strudel, which doesn't load in Node. If the docs changed on purpose, write the file again
// with `pnpm --filter @cymal/playground reference` and review their diff.
import { evaluateSnippet, strudelRuntime } from '@cymal/music-lite';
import { loadDocsText } from '@cymal/pattern-editor';
import { compileFxLive } from '@cymal/pixi-effect';
import { bass, drums } from 'virtual:cymal-sounds';
import { describe, expect, test } from 'vitest';
import { cymalDocs } from '../language/cymalDocs';
import { CYMAL_LOCALES } from '../i18n';
import { buildReference, renderReference, type RefEntry } from '../language/reference';
import { REFERENCE_TEXT } from '../language/referenceText';

const reference = buildReference(cymalDocs(strudelRuntime.vocabulary), { drums, bass });

describe('the language reference', () => {
  test('groups every documented name, and only documented names', () => {
    expect(reference.ungrouped, 'documented but in no group of language/sections.ts').toEqual([]);
    expect(reference.unknown, 'in a group of language/sections.ts but not documented').toEqual([]);
  });

  test.each(CYMAL_LOCALES.map((l) => [REFERENCE_TEXT[l].file, l] as const))('%s is what the generator writes', async (file, locale) => {
    const docs = cymalDocs(strudelRuntime.vocabulary, locale, await loadDocsText(locale));
    await expect(renderReference(buildReference(docs, { drums, bass }))).toMatchFileSnapshot(`../../${file}`);
  });
});

/** An example as a whole snippet: a method on a pattern, a mini-notation string in `s(…)`, a tempo with a beat. */
function asSnippet(example: string): string {
  // names the examples use without defining them
  const given = 'const verse = s("bd"), chorus = s("sd");\n';
  if (example.startsWith('.')) return `${given}note("c3")${example}`;
  if (example.startsWith('"')) return `${given}s(${example})`;
  if (/^(setcps|setcpm|speed)\b/.test(example)) return `${given}${example}\ns("bd")`;
  return given + example;
}

const examples: RefEntry[] = reference.sections.flatMap((s) => s.groups.flatMap((g) => g.entries)).filter((e) => e.example);

describe('every example in the reference runs', () => {
  test.each(examples.map((e) => [e.sig, e] as const))('%s', (_sig, entry) => {
    const { pattern, visual } = evaluateSnippet(asSnippet(entry.example!));
    // a pattern that can be queried, and a visual that compiles
    expect(typeof pattern.queryArc).toBe('function');
    expect(() => pattern.queryArc!(0, 1)).not.toThrow();
    if (visual) expect(() => compileFxLive(visual.chain)).not.toThrow();
  });
});
