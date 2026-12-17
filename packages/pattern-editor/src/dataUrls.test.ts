import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { dataUrlFolding, findDataUrls, foldedDataUrls } from './dataUrls';

const payload = 'iVBORw0KGgo'.repeat(400); // 4400 characters
const code = `s0.initImage('data:image/png;base64,${payload}')\nsrc(s0).ascii().out()`;

describe('folding of long data: URLs', () => {
  it('finds the base64 part, leaving the data:image/png;base64, prefix readable', () => {
    const [hit, ...rest] = findDataUrls(code);
    expect(rest).toEqual([]);
    expect(code.slice(hit.from, hit.to)).toBe(payload);
    expect(code.slice(hit.from - 22, hit.from)).toBe('data:image/png;base64,');
    expect(hit.label).toBe('… 3.2 KB');
  });

  it('leaves short ones alone', () => {
    expect(findDataUrls("s0.initImage('data:image/png;base64,iVBORw0KGgo=')")).toEqual([]);
    expect(findDataUrls('osc(10).out()')).toEqual([]);
  });

  it('hides the base64 part in the editor and follows edits', () => {
    let state = EditorState.create({ doc: code, extensions: [dataUrlFolding] });
    const ranges = (s: EditorState) => {
      const out: [number, number][] = [];
      foldedDataUrls(s).between(0, s.doc.length, (from, to) => void out.push([from, to]));
      return out;
    };
    const start = code.indexOf(payload);
    expect(ranges(state)).toEqual([[start, start + payload.length]]);
    // typing before it moves the fold; the text itself is untouched
    state = state.update({ changes: { from: 0, insert: '// cat\n' } }).state;
    expect(ranges(state)).toEqual([[start + 7, start + 7 + payload.length]]);
    expect(state.doc.toString()).toContain(payload);
    // removing the image removes the fold
    state = state.update({ changes: { from: 0, to: state.doc.line(2).to, insert: '' } }).state;
    expect(ranges(state)).toEqual([]);
  });
});
