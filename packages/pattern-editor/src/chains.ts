import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { fxDocs } from './fxlangDocs';
import { fill } from './i18n/templates';
import { docsOf } from './docs';
import { MUSIC_FUNCTIONS, type DocEntry } from './musicDocs';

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
  // every documented function, implemented or not: this only tells what a chain is
  if (MUSIC_FUNCTIONS[name] || docsOf(state).functions[name] || MUSIC_ROOTS.has(name)) return 'music';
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

/** Fields of m.* / music.*, v.* / visual.* and the picture sources s0..s3, when `object` is one of those names. */
export function fieldsOf(state: EditorState, object: SyntaxNode | null): Record<string, DocEntry> | null {
  if (object?.name !== 'VariableName') return null;
  const name = text(state, object);
  const { fields } = docsOf(state);
  if (name === 'm' || name === 'music') return fields.music;
  if (name === 'v' || name === 'visual') return fields.visual;
  if (/^s[0-3]$/.test(name)) return fields.source;
  return null;
}

/** Both docs of a name that is a method in music and in visuals, for a chain of unknown kind. */
function both(template: string, music: DocEntry, visual: DocEntry): DocEntry {
  return { sig: `${music.sig}  /  ${visual.sig}`, text: fill(template, { music: music.text, visual: visual.text }) };
}

/** The methods a chain of this kind has, by name. */
export function methodsFor(state: EditorState, kind: ChainKind): Record<string, DocEntry> {
  const docs = docsOf(state);
  const music = docs.methods;
  const fx = docs.fx.methods;
  if (kind === 'music') return music;
  if (kind === 'visual') return fx;
  const all: Record<string, DocEntry> = { ...music, ...fx };
  for (const name of Object.keys(music)) if (fx[name]) all[name] = both(docs.text.templates.both, music[name], fx[name]);
  return all;
}

/** The doc of `.name` read on `member`'s object. */
export function memberEntry(state: EditorState, member: SyntaxNode, name: string): DocEntry | null {
  const object = objectOf(member);
  const fields = fieldsOf(state, object);
  if (fields) return fields[name] ?? null;
  return methodsFor(state, exprKind(state, object))[name] ?? null;
}

/** Names used on their own: music functions, visual sources and the visual globals (time, speed, stitch…). */
export function globalNames(state: EditorState): Record<string, DocEntry> {
  const docs = docsOf(state);
  return { ...docs.fx.sources, ...docs.globals, ...docs.functions };
}

/** The first string argument of a call, unquoted, if it is a plain string. */
function stringArg(state: EditorState, call: SyntaxNode): string | null {
  const arg = call.getChild('ArgList')?.getChild('String');
  return arg ? text(state, arg).slice(1, -1) : null;
}

/**
 * The bank the chain holding `str` plays on: the argument of its `.bank("…")`, before or after the call `str` is
 * passed to (`note(…).s("…").bank("x")`), or `null` without one.
 */
export function chainBank(state: EditorState, str: SyntaxNode): string | null {
  // up from the call str is passed to, to the end of its chain
  let top = str.parent?.parent ?? null;
  if (top?.name !== 'CallExpression') return null;
  for (let up = top.parent; up && (up.name === 'MemberExpression' || up.name === 'CallExpression'); up = up.parent) {
    // still the chain only while it is the callee's object, not inside an argument
    if (up.firstChild?.from !== top.from) break;
    top = up;
  }
  // then down its spine
  for (let n: SyntaxNode | null = top; n; ) {
    if (n.name === 'CallExpression') {
      const callee: SyntaxNode | null = n.firstChild;
      if (callee?.name === 'MemberExpression' && callee.lastChild && text(state, callee.lastChild) === 'bank') {
        return stringArg(state, n);
      }
      n = callee;
    } else if (n.name === 'MemberExpression') n = n.firstChild;
    else break;
  }
  return null;
}
