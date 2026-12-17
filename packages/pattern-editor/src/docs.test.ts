import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { completionSource } from './completion';
import { patternDocs, resolveDocs, type PatternDocsOptions } from './docs';
import { MUSIC_FUNCTIONS, MUSIC_METHODS } from './musicDocs';
import { docAt } from './tooltips';

/** An editor state with these docs, and `code` with its `|` taken out; `at` is where the `|` was. */
function setup(code: string, options?: PatternDocsOptions) {
  const at = code.indexOf('|');
  const doc = at < 0 ? code : code.slice(0, at) + code.slice(at + 1);
  const extensions = [javascript(), ...(options ? [patternDocs.of(resolveDocs(options))] : [])];
  const state = EditorState.create({ doc, extensions });
  ensureSyntaxTree(state, doc.length, 5000);
  return { state: state.update({}).state, at };
}

function labels(code: string, options?: PatternDocsOptions): string[] {
  const { state, at } = setup(code, options);
  const result = completionSource(false)(new CompletionContext(state, at, true)) as CompletionResult | null;
  return result?.options.map((o) => o.label) ?? [];
}

function sigAt(code: string, needle: string, options?: PatternDocsOptions): string | null {
  const { state } = setup(code, options);
  return docAt(state, code.indexOf(needle))?.entry.sig ?? null;
}

const SMALL: PatternDocsOptions = {
  vocabulary: { functions: ['s', 'note', 'stack'], methods: ['gain', 'lpf'] },
};

describe('the editor docs', () => {
  it('keeps every documented name by default', () => {
    expect(labels('s("bd").|')).toEqual(expect.arrayContaining(Object.keys(MUSIC_METHODS)));
    expect(labels('|')).toEqual(expect.arrayContaining(Object.keys(MUSIC_FUNCTIONS)));
  });

  it('offers only what the vocabulary implements', () => {
    const methods = labels('s("bd").|', SMALL);
    expect(methods).toContain('gain');
    expect(methods).toContain('lpf');
    expect(methods).not.toContain('jux');
    const globals = labels('|', SMALL);
    expect(globals).toContain('stack');
    expect(globals).not.toContain('cat');
  });

  it('explains only what the vocabulary implements', () => {
    expect(sigAt('s("bd").gain(0.5)', 'gain', SMALL)).not.toBeNull();
    expect(sigAt('s("bd").jux(rev)', 'jux', SMALL)).toBeNull();
    // still a music chain: its methods are music's, not the visuals'
    expect(sigAt('cat(s("bd")).lpf(800)', 'lpf', SMALL)).toMatch(/lpf/);
  });

  it('explains only mini-notation symbols the vocabulary parses', () => {
    const restricted: PatternDocsOptions = {
      vocabulary: { functions: ['s'], methods: [], miniNotation: ['~', '*', '[', ']', ','] },
    };
    // supported symbols (including layered brackets) stay
    expect(sigAt('s("bd*4")', '*', restricted)).toBe('x*n');
    expect(sigAt('s("[bd, sd]")', '[', restricted)).toBe('[a, b]');
    // unsupported symbols are hidden (both plain and layered forms)
    expect(sigAt('s("bd(3,8)")', '(3', restricted)).toBeNull();
    expect(sigAt('s("{bd sd, hh hh hh}")', '{', restricted)).toBeNull();
    expect(sigAt('s("{bd sd}%4")', '%', restricted)).toBeNull();
    // omitted miniNotation keeps every documented symbol
    expect(sigAt('s("bd(3,8)")', '(3', SMALL)).toBe('x(k,n)');
    expect(sigAt('s("{bd sd, hh hh hh}")', '{', SMALL)).toBe('{a b, c d e}');
  });

  it("adds the app's own names, and lists its banks first with their docs", () => {
    const options: PatternDocsOptions = {
      ...SMALL,
      extraDocs: {
        methods: { wobble: { sig: '.wobble(depth)', text: 'Wobbles.' } },
        banks: { house: { sig: 'house', text: 'The house kit.' } },
      },
    };
    expect(labels('s("bd").|', options)).toContain('wobble');
    expect(sigAt('s("bd").wobble(2)', 'wobble', options)).toBe('.wobble(depth)');
    const { state, at } = setup('s("bd").bank("|")', options);
    const banks = (completionSource(false)(new CompletionContext(state, at, true)) as CompletionResult).options;
    expect(banks[0]).toMatchObject({ label: 'house' });
    expect(banks[0].info).toBeTypeOf('function');
    expect(banks.find((b) => b.label === 'RolandTR909')?.info).toBeUndefined();
    expect(sigAt('s("bd").bank("house")', 'house', options)).toBe('house');
  });

  describe('a bank that names its own sounds', () => {
    const KIT = { kick: { sig: 'kick', text: 'The kit\'s kick.' }, knock: { sig: 'knock', text: 'The kit\'s knock.' } };
    const options: PatternDocsOptions = { soundsInBank: (bank) => (bank === 'kit' ? KIT : undefined) };

    it('offers and explains those sounds instead, wherever the .bank() is in the chain', () => {
      expect(labels('note("c4").s("k|").bank("kit")', options)).toEqual(['kick', 'knock']);
      expect(labels('note("c4").bank("kit").s("k|")', options)).toEqual(['kick', 'knock']);
      expect(sigAt('note("c4").s("knock kick").bank("kit")', 'kick', options)).toBe('kick');
      // a sound name means nothing there
      expect(sigAt('note("c4").s("piano").bank("kit")', 'piano', options)).toBeNull();
    });

    it('leaves other chains alone, the chain around an argument included', () => {
      expect(labels('s("pia|").bank("RolandTR909")', options)).toContain('piano');
      expect(labels('s("pia|")', options)).toContain('piano');
      expect(labels('stack(s("pia|")).bank("kit")', options)).toContain('piano');
      expect(sigAt('note("c4").s("piano")', 'piano', options)).not.toBeNull();
    });
  });
});
