import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { FX_GLOBALS, fxDocs, MUSIC_FIELDS, VISUAL_FIELDS } from './fxlangDocs';
import { MUSIC_FUNCTIONS, MUSIC_METHODS, type DocEntry } from './musicDocs';

/**
 * Names in a snippet, where music (Strudel) and visuals (fxlang) share one program: which doc a name
 * gets depends on what it is called on. `.scale` on note(…) picks notes of a scale; on osc(…) it zooms.
 */

/** What a method chain is: music (it starts at s(…), note(…)…), a visual (osc(…), stitch(…)…), or unknown. */
export type ChainKind = 'music' | 'visual' | 'unknown';

/** Music functions a chain can start at, beyond the documented ones. */
const MUSIC_ROOTS = new Set(['arrange', 'fastcat', 'slowcat', 'chord', 'pure', 'mini', 'sequence']);

function text(state: EditorState, node: { from: number; to: number }): string {
  return state.sliceDoc(node.from, node.to);
}

/** The initializer of `const name = …` (or let / var) in the code, if there is one. */
function declarationOf(state: EditorState, name: string): SyntaxNode | null {
  let found: SyntaxNode | null = null;
  syntaxTree(state).iterate({
    enter(ref) {
      if (found) return false;
      if (ref.name !== 'VariableDefinition' || text(state, ref) !== name) return undefined;
      // VariableDefinition, "=", initializer
      const eq = ref.node.nextSibling;
      if (eq?.name === 'Equals') found = eq.nextSibling;
      return false;
    },
  });
  return found;
}

/** What an expression is, from the name its chain starts at. */
export function exprKind(state: EditorState, expr: SyntaxNode | null, depth = 0): ChainKind {
  let n = expr;
  while (n && (n.name === 'CallExpression' || n.name === 'MemberExpression' || n.name === 'ParenthesizedExpression')) {
    n = n.name === 'ParenthesizedExpression' ? (n.firstChild?.nextSibling ?? null) : n.firstChild;
  }
  if (!n) return 'unknown';
  if (n.name === 'String' || n.name === 'TemplateString') return 'music';
  if (n.name !== 'VariableName') return 'unknown';
  const name = text(state, n);
  if (MUSIC_FUNCTIONS[name] || MUSIC_ROOTS.has(name)) return 'music';
  if (fxDocs().sources[name] || name === 'stitch' || name === 'scene') return 'visual';
  // a name the code declares: follow it (a few steps, in case of cycles)
  if (depth < 4) {
    const init = declarationOf(state, name);
    if (init) return exprKind(state, init, depth + 1);
  }
  return 'unknown';
}

/** The object a member expression is read on: `osc(10)` in `osc(10).kaleid`. */
export function objectOf(member: SyntaxNode): SyntaxNode | null {
  return member.firstChild;
}

/** Fields of m.* / music.* and v.* / visual.*, when `object` is one of those names. */
export function fieldsOf(state: EditorState, object: SyntaxNode | null): Record<string, DocEntry> | null {
  if (object?.name !== 'VariableName') return null;
  const name = text(state, object);
  if (name === 'm' || name === 'music') return MUSIC_FIELDS;
  if (name === 'v' || name === 'visual') return VISUAL_FIELDS;
  return null;
}

/** Both docs of a name that is a method in music and in visuals, for a chain of unknown kind. */
function both(music: DocEntry, visual: DocEntry): DocEntry {
  return { sig: `${music.sig}  /  ${visual.sig}`, text: `On music: ${music.text}\nOn a visual: ${visual.text}` };
}

/** The methods a chain of this kind has, by name. */
export function methodsFor(kind: ChainKind): Record<string, DocEntry> {
  const fx = fxDocs().methods;
  if (kind === 'music') return MUSIC_METHODS;
  if (kind === 'visual') return fx;
  const all: Record<string, DocEntry> = { ...MUSIC_METHODS, ...fx };
  for (const name of Object.keys(MUSIC_METHODS)) if (fx[name]) all[name] = both(MUSIC_METHODS[name], fx[name]);
  return all;
}

/** The doc of `.name` read on `member`'s object. */
export function memberEntry(state: EditorState, member: SyntaxNode, name: string): DocEntry | null {
  const object = objectOf(member);
  const fields = fieldsOf(state, object);
  if (fields) return fields[name] ?? null;
  return methodsFor(exprKind(state, object))[name] ?? null;
}

/** Names used on their own: music functions, visual sources and the visual globals (time, speed, stitch…). */
export function globalNames(): Record<string, DocEntry> {
  return { ...fxDocs().sources, ...FX_GLOBALS, ...MUSIC_FUNCTIONS };
}
