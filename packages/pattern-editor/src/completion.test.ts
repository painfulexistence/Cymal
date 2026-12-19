import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { completionSource } from './completion';
import { BANKS, MUSIC_MORE_SOUNDS, MUSIC_SOUNDS } from './musicDocs';

/** Completion at the `|` in `code`. */
function complete(code: string, { touch = false, explicit = false } = {}) {
  const pos = code.indexOf('|');
  const doc = code.slice(0, pos) + code.slice(pos + 1);
  const state = EditorState.create({ doc, extensions: [javascript()] });
  ensureSyntaxTree(state, doc.length, 5000);
  const result = completionSource(touch)(new CompletionContext(state, pos, explicit)) as CompletionResult | null;
  return result && { typed: doc.slice(result.from, pos), labels: result.options.map((o) => o.label) };
}

describe('completionSource', () => {
  it('offers methods after a dot', () => {
    const r = complete('s("bd sd").l|');
    expect(r?.typed).toBe('l');
    expect(r?.labels).toContain('lpf');
    expect(r?.labels).toContain('room');
    expect(complete('note("c3")\n  .|')?.labels).toContain('scale');
  });

  it('offers only initImage and initVideo on a picture source (s0 to s3)', () => {
    expect(complete('s0.|')?.labels).toEqual(['initImage', 'initVideo']);
    expect(complete('s3.ini|')?.labels).toEqual(['initImage', 'initVideo']);
  });

  it('offers functions and the code’s own names for a word', () => {
    const r = complete('const drums = s("bd")\nstack(dr|)');
    expect(r?.typed).toBe('dr');
    expect(r?.labels).toContain('drums');
    expect(r?.labels).toContain('note');
    expect(r?.labels).not.toContain('function');
  });

  it('offers sounds, banks and scales inside their strings', () => {
    expect(complete('s("bd s|")')?.labels).toContain('sd');
    expect(complete('s("bd s|")')?.typed).toBe('s');
    expect(complete('note("c3").s("saw|")')?.labels).toContain('sawtooth');
    expect(complete('s("bd").bank("Rol|")')?.labels).toContain('RolandTR909');
    const scale = complete('n("0 2").scale("C:min|")');
    expect(scale?.typed).toBe('min');
    expect(scale?.labels).toContain('minor:pentatonic');
    expect(complete('n("0").scale("C4:|")')?.labels).toContain('dorian');
  });

  it('stays quiet where nothing fits', () => {
    expect(complete('s("bd:|")')).toBeNull(); // a sample number
    expect(complete('note("c|")')).toBeNull();
    expect(complete('n("0").scale("C|")')).toBeNull(); // no ":" yet
    expect(complete('s("bd").gain(0.|)')).toBeNull();
    expect(complete('// s("bd").l|')).toBeNull();
    expect(complete('s("bd")\n|')).toBeNull(); // nothing typed
  });

  it('on touch screens, opens only after a dot or inside a string', () => {
    expect(complete('stack(dr|)', { touch: true })).toBeNull();
    expect(complete('stack(dr|)', { touch: true, explicit: true })?.labels).toContain('stack');
    expect(complete('s("bd").l|', { touch: true })?.labels).toContain('lpf');
    expect(complete('s("bd s|")', { touch: true })?.labels).toContain('sd');
  });
});

describe('sound and bank lists', () => {
  it('have no duplicates', () => {
    const sounds = [...Object.keys(MUSIC_SOUNDS), ...MUSIC_MORE_SOUNDS];
    expect(new Set(sounds).size).toBe(sounds.length);
    expect(new Set(BANKS).size).toBe(BANKS.length);
  });

  it('leave out VCSL sounds that stay silent', () => {
    for (const name of MUSIC_MORE_SOUNDS) expect(name).not.toMatch(/^(psaltery|kalimba|ocarina|shaker|snare_|kawai|steinway)/);
  });
});
