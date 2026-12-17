import { javascript } from '@codemirror/lang-javascript';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { noteEntry } from './musicDocs';
import { docAt } from './tooltips';

function stateOf(code: string): EditorState {
  const state = EditorState.create({ doc: code, extensions: [javascript()] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  return state;
}

/** The doc under the first occurrence of `needle` in `code` (at its `offset`-th character). */
function lookup(code: string, needle: string, offset = 0) {
  const at = code.indexOf(needle);
  if (at < 0) throw new Error(`no "${needle}" in ${code}`);
  const hit = docAt(stateOf(code), at + offset);
  return hit && { sig: hit.entry.sig, text: code.slice(hit.from, hit.to) };
}

describe('docAt', () => {
  const code = 'stack(\n  s("bd [~ sd]*2, hh*8").bank("RolandTR909").gain(0.8),\n  note("<c3 eb3>").s("sawtooth").lpf(sine.range(400, 2000).slow(4))\n)';

  it('explains functions and methods', () => {
    expect(lookup(code, 'stack')).toEqual({ sig: 'stack(a, b, …)', text: 'stack' });
    expect(lookup(code, 'lpf', 1)).toEqual({ sig: '.lpf(hz)', text: 'lpf' });
    expect(lookup(code, 'sine', 2)?.sig).toBe('sine');
    expect(lookup(code, 'range')?.sig).toBe('.range(min, max)');
  });

  it('explains mini-notation symbols inside pattern strings', () => {
    expect(lookup(code, '~')?.sig).toBe('~');
    expect(lookup(code, '[')?.sig).toBe('[a b]');
    expect(lookup(code, '*2')?.sig).toBe('x*n');
    expect(lookup(code, ', hh')?.sig).toBe('a, b');
    expect(lookup(code, '<c3')?.sig).toBe('<a b c>');
  });

  it('tells a sequence group from layered brackets', () => {
    const c = 'note("[1 2 3 4] [1, 2,3,4] [a [b, c]] [bd(3,8) sd]")';
    expect(lookup(c, '[1 2')?.sig).toBe('[a b]');
    expect(lookup(c, '4] ', 1)?.sig).toBe('[a b]');
    expect(lookup(c, '[1, 2')?.sig).toBe('[a, b]');
    expect(lookup(c, ',4]', 2)?.sig).toBe('[a, b]');
    // the comma belongs to the inner group, not the outer one
    expect(lookup(c, '[a [')?.sig).toBe('[a b]');
    expect(lookup(c, '[b,')?.sig).toBe('[a, b]');
    // a comma inside (3,8) doesn't make the group layered
    expect(lookup(c, '[bd(')?.sig).toBe('[a b]');
  });

  it('tells alternation and polymeter groups with and without commas', () => {
    const c = 'note("<c3 f3> <c3 f3, e3 a3> <a [b, c]> {bd sd hh}%4 {bd sd, hh hh hh}")';
    expect(lookup(c, '<c3 f3>')?.sig).toBe('<a b c>');
    expect(lookup(c, 'f3>', 2)?.sig).toBe('<a b c>');
    expect(lookup(c, '<c3 f3,')?.sig).toBe('<a b, c d>');
    expect(lookup(c, 'a3>', 2)?.sig).toBe('<a b, c d>');
    expect(lookup(c, '<a [')?.sig).toBe('<a b c>');
    expect(lookup(c, '{bd sd hh')?.sig).toBe('{a b c}%n');
    expect(lookup(c, '{bd sd,')?.sig).toBe('{a b, c d e}');
  });

  it('reads words by where the string goes: sounds, notes, drum machines', () => {
    expect(lookup(code, 'sd]', 1)).toMatchObject({ sig: 'sd', text: 'sd' });
    expect(lookup(code, 'sawtooth', 3)).toMatchObject({ sig: 'sawtooth', text: 'sawtooth' });
    expect(lookup(code, 'eb3', 1)?.text).toBe('eb3');
    expect(lookup(code, 'RolandTR909', 4)?.sig).toBe('RolandTR909');
  });

  it('has nothing to say about other code', () => {
    expect(lookup('const x = foo(1)', 'foo')).toBeNull();
    expect(lookup('s("bd").gain("0.25 -1")', '.25')).toBeNull(); // the dot of a number is not a group separator
    expect(lookup('s("bd").gain("0.25 -1")', '-1')).toBeNull(); // a minus sign is not a rest
    expect(lookup('s("bd")', '"bd')).toBeNull(); // the quote itself
  });
});

describe('noteEntry', () => {
  it('names the pitch and its MIDI number', () => {
    expect(noteEntry('c4')?.text).toMatch(/C4: MIDI 60/);
    expect(noteEntry('eb3')?.text).toMatch(/E♭3: MIDI 51/);
    expect(noteEntry('f#2')?.text).toMatch(/F♯2: MIDI 42/);
    expect(noteEntry('60')?.text).toMatch(/C4/);
    expect(noteEntry('banana')).toBeNull();
  });
});
