import { RangeSetBuilder, StateField, type EditorState, type Extension } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view';

/**
 * A script can carry an image as a `data:` URL (`s0.initImage('data:image/png;base64,...')`), which is
 * one line of tens of thousands of characters. This shows its base64 part as a short chip with the
 * image's size. Only the display changes: the document, copy and save keep the whole text, and the
 * chip is stepped over and deleted as one piece.
 */

/** Shorter base64 parts than this stay as they are. */
const MIN_LENGTH = 256;
const DATA_URL = /data:[a-z]+\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)/gi;

export interface DataUrlHit {
  /** The base64 part: what the chip replaces. */
  from: number;
  to: number;
  label: string;
}

function sizeLabel(base64Length: number): string {
  const bytes = (base64Length * 3) / 4;
  if (bytes < 1024 * 1024) return `… ${(bytes / 1024).toFixed(1)} KB`;
  return `… ${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function findDataUrls(text: string): DataUrlHit[] {
  const hits: DataUrlHit[] = [];
  for (const m of text.matchAll(DATA_URL)) {
    if (m[1].length < MIN_LENGTH) continue;
    const to = m.index + m[0].length;
    hits.push({ from: to - m[1].length, to, label: sizeLabel(m[1].length) });
  }
  return hits;
}

class ChipWidget extends WidgetType {
  constructor(readonly label: string) {
    super();
  }

  eq(other: ChipWidget): boolean {
    return other.label === this.label;
  }

  toDOM(): HTMLElement {
    const chip = document.createElement('span');
    chip.className = 'cm-dataUrlChip';
    chip.textContent = this.label;
    chip.title = 'A file as base64 text; the whole text is still here, and is what gets copied and saved';
    return chip;
  }
}

function build(state: EditorState): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  // cheap test first: most documents hold no data: URL at all
  const text = state.doc.toString();
  if (text.includes(';base64,')) {
    for (const hit of findDataUrls(text)) {
      builder.add(hit.from, hit.to, Decoration.replace({ widget: new ChipWidget(hit.label) }));
    }
  }
  return builder.finish();
}

const field = StateField.define<DecorationSet>({
  create: build,
  update: (folds, tr) => (tr.docChanged ? build(tr.state) : folds),
  provide: (f) => [EditorView.decorations.from(f), EditorView.atomicRanges.of((view) => view.state.field(f))],
});

/** The folds in `state` (for tests and tools). */
export function foldedDataUrls(state: EditorState): DecorationSet {
  return state.field(field);
}

export const dataUrlFolding: Extension = [
  field,
  EditorView.baseTheme({
    '.cm-dataUrlChip': {
      padding: '0 0.4em',
      borderRadius: '0.6em',
      fontSize: '0.85em',
      opacity: '0.7',
      border: '1px solid currentColor',
    },
  }),
];
