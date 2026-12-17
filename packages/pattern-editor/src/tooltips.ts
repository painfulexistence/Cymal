import { syntaxTree } from '@codemirror/language';
import { StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state';
import { EditorView, hoverTooltip, showTooltip, tooltips, ViewPlugin, type Tooltip } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import { chainBank, globalNames, memberEntry } from './chains';
import { docsOf, type PatternDocs } from './docs';
import { ALTERNATE_LAYERS, MINI_LAYERS, POLYMETER_LAYERS, noteEntry, type DocEntry } from './musicDocs';

/**
 * Tooltips that explain the code under the pointer: functions (s, note, stack, sine…), methods
 * (.lpf, .room…), mini-notation symbols inside pattern strings (~ * <> [] , @ ! ? :), sound names inside
 * s("…") and note names inside note("…"); and the visual half of a snippet: sources (osc, fbm…), methods
 * (.kaleid, .out…), time, speed, stitch, m.* and v.*. A method's doc depends on its chain: `.scale` on
 * note(…) is Strudel's, on osc(…) the visual one.
 *
 * - Mouse: hover a word for a moment.
 * - Touch: press and hold a word (HOLD_MS). A plain tap never opens one, so tapping to place the cursor or
 *   scroll stays quiet; the next touch closes it.
 */

export interface DocHit {
  from: number;
  to: number;
  entry: DocEntry;
}

/** Where a pattern string is an argument, which decides how its words read. */
type StringRole = 'sound' | 'note' | 'bank' | 'struct' | 'other';

const ROLE_BY_CALLEE: Record<string, StringRole> = {
  s: 'sound',
  sound: 'sound',
  note: 'note',
  bank: 'bank',
  struct: 'struct',
};

function text(state: EditorState, node: { from: number; to: number }): string {
  return state.sliceDoc(node.from, node.to);
}

/** The name of the function or method a string is passed to: `s` for s("…") and for x.s("…"). */
export function calleeOf(state: EditorState, str: SyntaxNode): string | null {
  const args = str.parent;
  if (args?.name !== 'ArgList') return null;
  const call = args.parent;
  if (call?.name !== 'CallExpression') return null;
  const callee = call.firstChild;
  if (!callee) return null;
  if (callee.name === 'VariableName') return text(state, callee);
  if (callee.name === 'MemberExpression') {
    const prop = callee.lastChild;
    if (prop?.name === 'PropertyName') return text(state, prop);
  }
  return null;
}

const WORD = /[A-Za-z0-9_#.]/;

/** The doc entry for the code at `pos`, with the range it covers, or null. */
export function docAt(state: EditorState, pos: number, side: -1 | 1 = 1): DocHit | null {
  const node = syntaxTree(state).resolveInner(pos, side);
  if (node.name === 'PropertyName' && node.parent?.name === 'MemberExpression') {
    const entry = memberEntry(state, node.parent, text(state, node));
    return entry ? { from: node.from, to: node.to, entry } : null;
  }
  if (node.name === 'VariableName') {
    const entry = globalNames(state)[text(state, node)];
    return entry ? { from: node.from, to: node.to, entry } : null;
  }
  if (node.name === 'String') return inString(state, node, pos);
  return null;
}

function inString(state: EditorState, str: SyntaxNode, pos: number): DocHit | null {
  // inside the quotes only
  if (pos <= str.from || pos >= str.to - 1) return null;
  const s = text(state, str);
  const i = pos - str.from;
  const ch = s[i];
  const docs = docsOf(state);
  let role = ROLE_BY_CALLEE[calleeOf(state, str) ?? ''] ?? 'other';
  // a bank may name its own sounds
  const bankSounds = role === 'sound' ? docs.soundsInBank(chainBank(state, str)) : undefined;

  if (!WORD.test(ch) || ch === '.') {
    // a lone "." splits groups; one inside a number (0.25) is part of the number
    if (ch === '.' && (WORD.test(s[i - 1] ?? ' ') || WORD.test(s[i + 1] ?? ' '))) return word(docs, bankSounds, str, s, i, role);
    // "-" before a digit is a minus sign, not a rest
    if (ch === '-' && /\d/.test(s[i + 1] ?? '')) return null;
    const base = docs.miniNotation[ch];
    if (!base) return null;
    const layered = LAYERED[ch];
    const entry = layered && groupHasComma(s, i) ? layered : base;
    return { from: pos, to: pos + 1, entry };
  }
  return word(docs, bankSounds, str, s, i, role);
}

const OPEN = '[<{(';
const CLOSE = ']>})';

/** A bracket's tooltip when its group has commas: the parts play together. */
const LAYERED: Record<string, DocEntry> = {
  '[': MINI_LAYERS,
  ']': MINI_LAYERS,
  '<': ALTERNATE_LAYERS,
  '>': ALTERNATE_LAYERS,
  '{': POLYMETER_LAYERS,
  '}': POLYMETER_LAYERS,
};

/** Whether the group whose bracket is at s[i] has a comma at its own level ("[c3, e3]", not "[a [b, c]]"). */
function groupHasComma(s: string, i: number): boolean {
  const forward = OPEN.includes(s[i]!);
  let depth = 0;
  for (let j = forward ? i + 1 : i - 1; j > 0 && j < s.length - 1; j += forward ? 1 : -1) {
    const c = s[j]!;
    if ((forward ? OPEN : CLOSE).includes(c)) depth++;
    else if ((forward ? CLOSE : OPEN).includes(c)) {
      if (depth === 0) return false;
      depth--;
    } else if (c === ',' && depth === 0) return true;
  }
  return false;
}

function word(
  docs: PatternDocs,
  bankSounds: Record<string, DocEntry> | undefined,
  str: SyntaxNode,
  s: string,
  i: number,
  role: StringRole,
): DocHit | null {
  let a = i;
  let b = i + 1;
  while (a > 1 && WORD.test(s[a - 1])) a--;
  while (b < s.length - 1 && WORD.test(s[b])) b++;
  const w = s.slice(a, b);
  let entry: DocEntry | null = null;
  if (role === 'sound') entry = (bankSounds ?? docs.sounds)[w] ?? null;
  else if (role === 'bank') entry = docs.bankEntry(w);
  else if (role === 'note') entry = noteEntry(w);
  else if (role === 'struct' && (w === 'x' || w === 't' || w === 'true'))
    entry = { sig: w, text: 'A hit: the pattern plays on this step. Steps with ~ (or f / 0) rest.' };
  return entry ? { from: str.from + a, to: str.from + b, entry } : null;
}

export function renderDoc(entry: DocEntry): HTMLElement {
  const dom = document.createElement('div');
  dom.className = 'cm-pattern-doc';
  const sig = document.createElement('div');
  sig.className = 'cm-pattern-doc-sig';
  sig.textContent = entry.sig;
  const body = document.createElement('div');
  body.className = 'cm-pattern-doc-text';
  body.textContent = entry.text;
  dom.append(sig, body);
  if (entry.example) {
    const ex = document.createElement('div');
    ex.className = 'cm-pattern-doc-example';
    const label = document.createElement('span');
    label.className = 'cm-pattern-doc-label';
    label.textContent = 'Example: ';
    const code = document.createElement('code');
    code.textContent = entry.example;
    ex.append(label, code);
    dom.append(ex);
  }
  return dom;
}

function tooltipFor(hit: DocHit): Tooltip {
  return { pos: hit.from, end: hit.to, above: true, create: () => ({ dom: renderDoc(hit.entry) }) };
}

/**
 * How long a finger must stay on a word before its tooltip opens. Short on purpose: iOS starts its own
 * long-press text selection at about half a second, so the tooltip has to open well before that. A tap is
 * still under this, so tapping to place the cursor opens nothing.
 */
export const HOLD_MS = 180;
/** How far the finger may drift during the hold, in px. */
const HOLD_SLOP = 10;
/**
 * Whether the last pointer on the editor was a finger. After a tap, browsers make up mouse events for
 * compatibility, which would open hover tooltips on every tap; those aren't pointer events, so a real mouse
 * shows up as a `mouse` pointer and a finger as `touch`, and hovering counts only after a mouse.
 */
let lastPointerWasTouch = false;

const setHeld = StateEffect.define<Tooltip | null>();
const heldTooltip = StateField.define<Tooltip | null>({
  create: () => null,
  update(tip, tr) {
    for (const e of tr.effects) if (e.is(setHeld)) return e.value;
    return tr.docChanged ? null : tip;
  },
  provide: (f) => showTooltip.from(f),
});

const touchHold = ViewPlugin.define((view) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { id: number; x: number; y: number } | null = null;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    start = null;
  };
  // Pointer events, not touch events: they fire for fingers in every current browser (iOS Safari included),
  // and the browser sends pointercancel when it takes the gesture over for a scroll
  const isTouch = (e: PointerEvent) => e.pointerType === 'touch' || e.pointerType === 'pen';
  const onDown = (e: PointerEvent) => {
    lastPointerWasTouch = isTouch(e);
    if (!lastPointerWasTouch) return;
    cancel();
    if (view.state.field(heldTooltip)) view.dispatch({ effects: setHeld.of(null) });
    if (!e.isPrimary) return;
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    timer = setTimeout(() => {
      if (!start) return;
      const pos = view.posAtCoords(start);
      const hit = pos === null ? null : docAt(view.state, pos);
      cancel();
      if (hit) view.dispatch({ effects: setHeld.of(tooltipFor(hit)) });
    }, HOLD_MS);
  };
  const onMove = (e: PointerEvent) => {
    lastPointerWasTouch = isTouch(e);
    if (!lastPointerWasTouch) return;
    if (start?.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) > HOLD_SLOP) cancel();
  };
  const onUp = (e: PointerEvent) => {
    if (!isTouch(e)) return;
    cancel();
  };
  const dom = view.scrollDOM;
  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerup', onUp);
  dom.addEventListener('pointercancel', onUp);
  dom.addEventListener('scroll', cancel, { passive: true });
  return {
    destroy() {
      cancel();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      dom.removeEventListener('scroll', cancel);
    },
  };
});

const mouseHover = hoverTooltip(
  (view, pos, side) => {
    if (lastPointerWasTouch) return null;
    const hit = docAt(view.state, pos, side);
    return hit ? tooltipFor(hit) : null;
  },
  { hoverTime: 350 },
);

const theme = EditorView.baseTheme({
  // A hover tooltip sits in a container; a held one is the tooltip itself. Style the doc either way.
  '.cm-tooltip-hover:has(> .cm-pattern-doc)': { border: 'none', backgroundColor: 'transparent' },
  '.cm-tooltip.cm-pattern-doc, .cm-tooltip .cm-pattern-doc': {
    border: '1px solid rgba(255, 255, 255, 0.14)',
    borderRadius: '6px',
    backgroundColor: 'rgba(20, 20, 28, 0.97)',
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)',
  },
  '.cm-pattern-doc': {
    maxWidth: 'min(340px, calc(100vw - 24px))',
    padding: '7px 10px',
    fontSize: '12.5px',
    lineHeight: 1.45,
    color: '#d7dae0',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  },
  '.cm-pattern-doc-text': { whiteSpace: 'pre-line' },
  '.cm-pattern-doc-sig': {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: '#e5c07b',
    marginBottom: '3px',
  },
  '.cm-pattern-doc-label': {
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '11px',
    color: '#8a90a0',
  },
  '.cm-pattern-doc-example code': { fontFamily: 'inherit' },
  '.cm-pattern-doc-example': {
    marginTop: '5px',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: '#98c379',
    opacity: 0.9,
  },
});

/** Pattern tooltips: hover with a mouse, press and hold on touch. */
/**
 * Tooltips live on document.body with fixed positioning, so one above the first lines of code isn't clipped
 * by the editor's frame; CodeMirror keeps the editor's theme classes on them and flips one below its word
 * when there is no room above.
 */
const unclipped = tooltips({
  parent: typeof document === 'undefined' ? undefined : document.body,
  position: 'fixed',
});

export const patternTooltips: Extension = [unclipped, heldTooltip, touchHold, mouseHover, theme];
