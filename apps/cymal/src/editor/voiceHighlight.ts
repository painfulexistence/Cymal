import { RangeSetBuilder, StateEffect, StateField, type EditorState } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';

/**
 * Line highlights for the remix cards: a short flash on the lines a card just rewrote, and a
 * steady tint on a voice's lines while its card row is hovered.
 */

type Kind = 'flash' | 'hover';
const setHighlight = StateEffect.define<{ kind: Kind; range: { from: number; to: number } | null }>();

const lineClass: Record<Kind, Decoration> = {
  flash: Decoration.line({ class: 'cm-voice-flash' }),
  hover: Decoration.line({ class: 'cm-voice-hover' }),
};

interface Ranges {
  flash: { from: number; to: number } | null;
  hover: { from: number; to: number } | null;
}

function decorate(state: EditorState, ranges: Ranges): DecorationSet {
  const lines = new Map<number, Kind>();
  for (const kind of ['hover', 'flash'] as const) {
    const range = ranges[kind];
    if (!range) continue;
    const from = Math.min(range.from, state.doc.length);
    const to = Math.min(range.to, state.doc.length);
    for (let n = state.doc.lineAt(from).number; n <= state.doc.lineAt(to).number; n++) lines.set(n, kind);
  }
  const builder = new RangeSetBuilder<Decoration>();
  for (const n of [...lines.keys()].sort((a, b) => a - b)) {
    const line = state.doc.line(n);
    builder.add(line.from, line.from, lineClass[lines.get(n)!]);
  }
  return builder.finish();
}

const voiceHighlightField = StateField.define<{ ranges: Ranges; deco: DecorationSet }>({
  create: () => ({ ranges: { flash: null, hover: null }, deco: Decoration.none }),
  update(value, tr) {
    let ranges = value.ranges;
    if (tr.docChanged) {
      // Ranges follow edits; a hand edit ends the flash
      const map = (r: Ranges[Kind]) => r && { from: tr.changes.mapPos(r.from, 1), to: tr.changes.mapPos(r.to, -1) };
      ranges = { flash: map(ranges.flash), hover: map(ranges.hover) };
    }
    let changed = tr.docChanged;
    for (const e of tr.effects) {
      if (e.is(setHighlight)) {
        ranges = { ...ranges, [e.value.kind]: e.value.range };
        changed = true;
      }
    }
    return changed ? { ranges, deco: decorate(tr.state, ranges) } : value;
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

const theme = EditorView.baseTheme({
  '.cm-voice-hover': { backgroundColor: 'rgba(204, 255, 0, 0.07)' },
  '.cm-voice-flash': { animation: 'cm-voice-flash 1.4s ease-out' },
  '@keyframes cm-voice-flash': {
    from: { backgroundColor: 'rgba(204, 255, 0, 0.32)' },
    to: { backgroundColor: 'rgba(204, 255, 0, 0)' },
  },
});

export const voiceHighlight = [voiceHighlightField, theme];

let flashTimer: ReturnType<typeof setTimeout> | undefined;

/** Flash the lines in `range` and scroll them into view. */
export function flashRange(view: EditorView, range: { from: number; to: number }): void {
  view.dispatch({
    effects: [
      setHighlight.of({ kind: 'flash', range }),
      EditorView.scrollIntoView(range.from, { y: 'nearest', yMargin: 24 }),
    ],
  });
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => view.dispatch({ effects: setHighlight.of({ kind: 'flash', range: null }) }), 1500);
}

/** Tint the lines in `range` (null clears it). */
export function hoverRange(view: EditorView, range: { from: number; to: number } | null): void {
  view.dispatch({ effects: setHighlight.of({ kind: 'hover', range }) });
}
