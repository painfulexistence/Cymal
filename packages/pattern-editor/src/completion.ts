import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { localCompletionSource } from '@codemirror/lang-javascript';
import { syntaxTree } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';
import type { EditorState } from '@codemirror/state';
import { chainBank, exprKind, fieldsOf, globalNames, methodsFor, type ChainKind } from './chains';
import { docsOf, type PatternDocs } from './docs';
import type { DocEntry } from './musicDocs';
import { calleeOf, renderDoc } from './tooltips';

/**
 * Completion for snippet code (Strudel music and fxlang visuals), replacing the generic JavaScript one
 * (keywords and snippets like `for`, `class`, which a pattern never needs):
 *
 * - after `.`: the methods of what the chain is: music methods (.lpf, .room, .bank…) after s(…) / note(…),
 *   visual ones (.kaleid, .blend, .out…) after osc(…) / fbm(…), both when it can't tell; after m. / v.,
 *   the music and scene fields
 * - a name on its own: music functions (s, note, stack, sine…), visual sources (osc, fbm…), time, speed,
 *   stitch, scene, m, v, and the names the code itself declares
 * - inside s("…") / .s("…"): sound names, or the sounds the chain's bank names (docs.ts, soundsInBank);
 *   inside .bank("…"): drum machines; inside .scale("root:…"): scales
 *
 * Each option shows its description (musicDocs / fxlangDocs) beside the list. Which music names are offered
 * comes from the editor's docs (docs.ts): the runtime's vocabulary, and the app's own names.
 *
 * On touch screens the list opens only after `.` or inside a sound / bank / scale string, never while a
 * plain word is typed: a list popping up over a phone keyboard at every letter gets in the way.
 */

/** Syntax nodes completion stays out of. */
const QUIET = new Set(['LineComment', 'BlockComment', 'Number', 'TemplateString', 'RegExp']);

/** The `(…)` part of a signature, shown after an option's name: `(hz)` for `.lpf(hz)`. */
function paramsOf(sig: string): string | undefined {
  const i = sig.indexOf('(');
  return i < 0 ? undefined : sig.slice(i);
}

function option(label: string, entry: DocEntry | undefined, type: string, boost = 0): Completion {
  return {
    label,
    type,
    boost,
    detail: entry && paramsOf(entry.sig),
    info: entry && (() => renderDoc(entry)),
  };
}

function optionsOf(entries: Record<string, DocEntry>, type: string): Completion[] {
  return Object.entries(entries).map(([name, e]) => option(name, e, type));
}

/** Options built from an editor's docs, once per docs. */
interface Options {
  methods: Map<ChainKind, Completion[]>;
  /** By a bank's sound docs, which an app may share between banks. */
  bankSounds: WeakMap<Record<string, DocEntry>, Completion[]>;
  globals?: Completion[];
  sounds?: Completion[];
  banks?: Completion[];
  scales?: Completion[];
}
const optionsByDocs = new WeakMap<PatternDocs, Options>();
function optionsFor(state: EditorState): { docs: PatternDocs; cached: Options } {
  const docs = docsOf(state);
  let cached = optionsByDocs.get(docs);
  if (!cached) optionsByDocs.set(docs, (cached = { methods: new Map(), bankSounds: new WeakMap() }));
  return { docs, cached };
}

function methodOptionsFor(state: EditorState, kind: ChainKind): Completion[] {
  const { cached } = optionsFor(state);
  if (!cached.methods.has(kind)) cached.methods.set(kind, optionsOf(methodsFor(state, kind), 'method'));
  return cached.methods.get(kind)!;
}

function globalOptionsFor(state: EditorState): Completion[] {
  const { docs, cached } = optionsFor(state);
  cached.globals ??= Object.entries(globalNames(state)).map(([name, e]) =>
    // music functions first; signals (sine, saw…), time and m / v are values, not calls
    option(name, e, e.sig.startsWith(`${name}(`) ? 'function' : 'variable', name in docs.functions ? 1 : 0),
  );
  return cached.globals;
}

/** The member expression whose `.` is at `dot`, if any. */
function memberAt(ctx: CompletionContext, dot: number): SyntaxNode | null {
  let n: SyntaxNode | null = syntaxTree(ctx.state).resolveInner(dot + 1, -1);
  for (let i = 0; n && i < 3; i++, n = n.parent) if (n.name === 'MemberExpression') return n;
  return null;
}
function soundOptionsFor(state: EditorState): Completion[] {
  const { docs, cached } = optionsFor(state);
  cached.sounds ??= [
    // the documented ones first
    ...Object.entries(docs.sounds).map(([name, e]) => option(name, e, 'constant', 1)),
    ...docs.moreSounds.filter((name) => !(name in docs.sounds)).map((name) => option(name, undefined, 'constant')),
  ];
  return cached.sounds;
}

function bankSoundOptionsFor(state: EditorState, sounds: Record<string, DocEntry>): Completion[] {
  const { cached } = optionsFor(state);
  let options = cached.bankSounds.get(sounds);
  if (!options) cached.bankSounds.set(sounds, (options = optionsOf(sounds, 'text')));
  return options;
}

function bankOptionsFor(state: EditorState): Completion[] {
  const { docs, cached } = optionsFor(state);
  cached.banks ??= docs.banks.map((name) => {
    const entry = docs.bankDocs[name];
    return {
      label: name,
      type: 'constant',
      // the two the tutorial uses
      boost: name === 'RolandTR909' || name === 'RolandTR808' ? 1 : 0,
      info: entry ? () => renderDoc(entry) : undefined,
    };
  });
  return cached.banks;
}
function scaleOptionsFor(state: EditorState): Completion[] {
  const { docs, cached } = optionsFor(state);
  cached.scales ??= Object.entries(docs.scales).map(([name, text]) => option(name, { sig: `.scale("C:${name}")`, text }, 'constant'));
  return cached.scales;
}

const WORD_IN_STRING = /[\w#]*$/;

/** Completion inside the string argument of s, sound, bank or scale. */
function inString(ctx: CompletionContext, str: SyntaxNode, callee: string): CompletionResult | null {
  // inside the quotes only
  if (ctx.pos <= str.from || ctx.pos > str.to - 1) return null;
  const before = ctx.state.sliceDoc(str.from + 1, ctx.pos);
  const word = WORD_IN_STRING.exec(before)![0];
  const from = ctx.pos - word.length;

  if (callee === 's' || callee === 'sound') {
    // a sample number after ":" (bd:3) is not a sound name
    if (before[from - str.from - 2] === ':') return null;
    // on some banks the strings hold other words than sound names
    const bankSounds = docsOf(ctx.state).soundsInBank(chainBank(ctx.state, str));
    if (bankSounds) return { from, options: bankSoundOptionsFor(ctx.state, bankSounds), validFor: /^\w*$/ };
    return { from, options: soundOptionsFor(ctx.state), validFor: /^\w*$/ };
  }
  if (callee === 'bank') return { from, options: bankOptionsFor(ctx.state), validFor: /^\w*$/ };
  if (callee === 'scale') {
    // the scale name comes after the root: "C:" or "C4:", and may itself contain ":" (minor:pentatonic)
    const m = /(?:^|[\s<[,])[A-Ga-g][#sb]?-?\d*:([\w:]*)$/.exec(before);
    if (!m) return null;
    return { from: ctx.pos - m[1].length, options: scaleOptionsFor(ctx.state), validFor: /^[\w:]*$/ };
  }
  return null;
}

export function completionSource(touch: boolean): CompletionSource {
  return (ctx) => {
    const node = syntaxTree(ctx.state).resolveInner(ctx.pos, -1);
    if (QUIET.has(node.name)) return null;

    if (node.name === 'String') {
      const callee = calleeOf(ctx.state, node);
      return callee ? inString(ctx, node, callee) : null;
    }

    // after a dot: a method
    const dot = ctx.matchBefore(/\.\w*$/);
    // (the dot of a number, 0.5, is part of a Number node and stays quiet above)
    if (dot) {
      const member = memberAt(ctx, dot.from);
      const object = member?.firstChild ?? null;
      const fields = fieldsOf(ctx.state, object);
      const options = fields ? optionsOf(fields, 'property') : methodOptionsFor(ctx.state, exprKind(ctx.state, object));
      return { from: dot.from + 1, options, validFor: /^\w*$/ };
    }

    // a name on its own
    const word = ctx.matchBefore(/[A-Za-z_$][\w$]*$/);
    if (!ctx.explicit && (touch || !word)) return null;
    const local = localCompletionSource(ctx);
    return {
      from: word ? word.from : ctx.pos,
      options: [...globalOptionsFor(ctx.state), ...(local?.options ?? [])],
      validFor: /^[\w$]*$/,
    };
  };
}

const theme = EditorView.baseTheme({
  // the doc inside (renderDoc) draws its own box, as in the tooltips
  '.cm-tooltip.cm-completionInfo': { padding: '0', border: 'none', backgroundColor: 'transparent' },
  '.cm-tooltip-autocomplete .cm-completionDetail': { fontStyle: 'normal', opacity: 0.6, marginLeft: '0.6em' },
  // rows big enough for a fingertip
  '.cm-tooltip.cm-tooltip-autocomplete.cm-pattern-ac-touch > ul': { maxHeight: '40vh' },
  '.cm-tooltip.cm-tooltip-autocomplete.cm-pattern-ac-touch > ul > li': { padding: '7px 10px', fontSize: '15px' },
});

/**
 * Pattern completion. `touch`: the editor runs on a touch screen, so the list opens only after `.` or
 * inside a sound / bank / scale string (or on Ctrl-Space), and above the cursor, clear of the keyboard.
 */
export function patternCompletion({ touch = false }: { touch?: boolean } = {}): Extension {
  return [
    autocompletion({
      override: [completionSource(touch)],
      aboveCursor: touch,
      icons: false,
      tooltipClass: () => (touch ? 'cm-pattern-ac-touch' : ''),
    }),
    theme,
  ];
}
