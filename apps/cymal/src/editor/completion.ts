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
import { exprKind, fieldsOf, globalNames, methodsFor, type ChainKind } from './chains';
import { BANKS, MUSIC_FUNCTIONS, MUSIC_MORE_SOUNDS, SCALES, MUSIC_SOUNDS, type DocEntry } from './musicDocs';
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
 * - inside s("…") / .s("…"): sound names; inside .bank("…"): drum machines; inside .scale("root:…"): scales
 *
 * Each option shows its description (musicDocs / fxlangDocs) beside the list.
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

const methodOptions = new Map<ChainKind, Completion[]>();
function methodOptionsFor(kind: ChainKind): Completion[] {
  if (!methodOptions.has(kind)) methodOptions.set(kind, optionsOf(methodsFor(kind), 'method'));
  return methodOptions.get(kind)!;
}

let globalOptions: Completion[] | null = null;
function globalOptionsOnce(): Completion[] {
  globalOptions ??= Object.entries(globalNames()).map(([name, e]) =>
    // music functions first; signals (sine, saw…), time and m / v are values, not calls
    option(name, e, e.sig.startsWith(`${name}(`) ? 'function' : 'variable', name in MUSIC_FUNCTIONS ? 1 : 0),
  );
  return globalOptions;
}

/** The member expression whose `.` is at `dot`, if any. */
function memberAt(ctx: CompletionContext, dot: number): SyntaxNode | null {
  let n: SyntaxNode | null = syntaxTree(ctx.state).resolveInner(dot + 1, -1);
  for (let i = 0; n && i < 3; i++, n = n.parent) if (n.name === 'MemberExpression') return n;
  return null;
}
const SOUND_OPTIONS = [
  // the documented ones first
  ...Object.entries(MUSIC_SOUNDS).map(([name, e]) => option(name, e, 'constant', 1)),
  ...MUSIC_MORE_SOUNDS.filter((name) => !(name in MUSIC_SOUNDS)).map((name) => option(name, undefined, 'constant')),
];
const BANK_OPTIONS = BANKS.map((name) => ({
  label: name,
  type: 'constant',
  // the two the tutorial uses
  boost: name === 'RolandTR909' || name === 'RolandTR808' ? 1 : 0,
}));
const SCALE_OPTIONS = Object.entries(SCALES).map(([name, text]) =>
  option(name, { sig: `.scale("C:${name}")`, text }, 'constant'),
);

const WORD_IN_STRING = /[\w#]*$/;

/** Completion inside the string argument of s, sound, bank or scale. */
function inString(ctx: CompletionContext, str: { from: number; to: number }, callee: string): CompletionResult | null {
  // inside the quotes only
  if (ctx.pos <= str.from || ctx.pos > str.to - 1) return null;
  const before = ctx.state.sliceDoc(str.from + 1, ctx.pos);
  const word = WORD_IN_STRING.exec(before)![0];
  const from = ctx.pos - word.length;

  if (callee === 's' || callee === 'sound') {
    // a sample number after ":" (bd:3) is not a sound name
    if (before[from - str.from - 2] === ':') return null;
    return { from, options: SOUND_OPTIONS, validFor: /^\w*$/ };
  }
  if (callee === 'bank') return { from, options: BANK_OPTIONS, validFor: /^\w*$/ };
  if (callee === 'scale') {
    // the scale name comes after the root: "C:" or "C4:", and may itself contain ":" (minor:pentatonic)
    const m = /(?:^|[\s<[,])[A-Ga-g][#sb]?-?\d*:([\w:]*)$/.exec(before);
    if (!m) return null;
    return { from: ctx.pos - m[1].length, options: SCALE_OPTIONS, validFor: /^[\w:]*$/ };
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
      const options = fields ? optionsOf(fields, 'property') : methodOptionsFor(exprKind(ctx.state, object));
      return { from: dot.from + 1, options, validFor: /^\w*$/ };
    }

    // a name on its own
    const word = ctx.matchBefore(/[A-Za-z_$][\w$]*$/);
    if (!ctx.explicit && (touch || !word)) return null;
    const local = localCompletionSource(ctx);
    return {
      from: word ? word.from : ctx.pos,
      options: [...globalOptionsOnce(), ...(local?.options ?? [])],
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
