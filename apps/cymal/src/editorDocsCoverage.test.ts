import { javascript } from '@codemirror/lang-javascript';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import {
  docAt,
  FX_GLOBALS,
  fxDocs,
  MINI,
  MUSIC_FIELDS,
  MUSIC_FUNCTIONS,
  MUSIC_METHODS,
  MUSIC_SOUNDS,
  VISUAL_FIELDS,
} from '@cymal/pattern-editor';
import { describe, expect, it, vi } from 'vitest';
import { VISUAL_PRESET_SCRIPTS } from './scenes/StagePostEffects';
import { STARTER_TRACKS } from './starterTracks';
import { TUTORIAL_RECIPE } from './tutorialRecipe';

// The scene module registers Pixi components with @pixi/react; only its script table is used here.
vi.mock('@pixi/react', () => ({ extend: () => {}, useTick: () => {} }));

/** Every name in the code Cymal ships has a doc in the editor (@cymal/pattern-editor). */

function stateOf(code: string): EditorState {
  const state = EditorState.create({ doc: code, extensions: [javascript()] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  // the finished parse reaches syntaxTree() through the next state (an editor keeps parsing in the background)
  return state.update({}).state;
}

describe('coverage of the visuals Cymal and the workshop ship', () => {
  const verses = import.meta.glob<{ audio: { code: string } }>('../../audiovisual-workshop/verses/*/song.json', {
    eager: true,
    import: 'default',
  });
  const snippets = [
    ...Object.entries(VISUAL_PRESET_SCRIPTS).map(([name, code]) => ({ name: `preset ${name}`, code })),
    ...Object.entries(verses).map(([path, song]) => ({ name: `verse ${path.split('/').at(-2)}`, code: song.audio.code })),
  ];
  /** Plain JavaScript the code uses, which has no doc of its own. */
  const JS = new Set(['Math', 'console', 'JSON', 'Number', 'Array', 'Object', 'String', 'min', 'max', 'abs', 'pow', 'sin', 'cos', 'floor']);
  const JS_METHODS = new Set(['slice', 'map', 'join', 'length', 'push', 'concat', 'toFixed']);

  it.each(snippets)('$name', ({ code }) => {
    const state = stateOf(code);
    const declared = new Set<string>();
    const tree = ensureSyntaxTree(state, state.doc.length, 5000)!;
    tree.iterate({
      enter: (n) => {
        if (n.name === 'VariableDefinition') declared.add(state.sliceDoc(n.from, n.to));
      },
    });
    const missing = new Set<string>();
    tree.iterate({
      enter: (n) => {
        const t = state.sliceDoc(n.from, n.to);
        if (n.name === 'VariableName') {
          const isCallee = n.node.parent?.name === 'CallExpression' && n.node.parent.firstChild?.from === n.from;
          if (!isCallee && !['time', 'speed', 'm', 'v', 'music', 'visual'].includes(t)) return;
          if (declared.has(t) || JS.has(t)) return;
          if (!docAt(state, n.from)) missing.add(t);
        }
        if (n.name === 'PropertyName' && n.node.parent?.name === 'MemberExpression') {
          const object = n.node.parent.firstChild;
          if (object?.name === 'VariableName' && JS.has(state.sliceDoc(object.from, object.to))) return;
          if (JS_METHODS.has(t)) return;
          if (!docAt(state, n.from)) missing.add(`.${t}`);
        }
      },
    });
    expect([...missing]).toEqual([]);
  });
});

/** Plain JavaScript used to build patterns; not Cymal's own API, so no tooltip is expected. */
const PLAIN_JS = new Set(['Array', 'join', 'split', 'slice', 'replace', 'fill', 'map']);

/** Every call, method, sound and mini-notation symbol in code Cymal ships has a tooltip. */
describe('coverage of the code Cymal writes', () => {
  const snippets = [
    ...TUTORIAL_RECIPE.voices.flatMap((v) => v.options.map((o) => ({ name: `${v.id}/${o.id}`, code: `stack(\n${o.code}\n)` }))),
    ...STARTER_TRACKS.map((t) => ({ name: `starter ${t.id}`, code: t.code })),
  ];

  it.each(snippets)('$name', ({ code }) => {
    const state = stateOf(code);
    const missing = new Set<string>();
    const tree = ensureSyntaxTree(state, state.doc.length, 5000)!;
    // names the snippet defines itself (consts, arrow parameters) need no tooltip
    const own = new Set<string>();
    tree.iterate({ enter: (n) => { if (n.name === 'VariableDefinition') own.add(state.sliceDoc(n.from, n.to)); } });
    const fx = fxDocs();
    tree.iterate({
      enter: (n) => {
        const t = state.sliceDoc(n.from, n.to);
        if (n.name === 'PropertyName' && !MUSIC_METHODS[t] && !fx.methods[t] && !MUSIC_FIELDS[t] && !VISUAL_FIELDS[t] && !PLAIN_JS.has(t))
          missing.add(`.${t}`);
        if (n.name === 'VariableName' && !own.has(t) && !MUSIC_FUNCTIONS[t] && !fx.sources[t] && !FX_GLOBALS[t] && !PLAIN_JS.has(t))
          missing.add(t);
        if (n.name === 'String') {
          for (let i = n.from + 1; i < n.to - 1; i++) {
            const ch = state.sliceDoc(i, i + 1);
            if (/[A-Za-z0-9_#.\s"'-]/.test(ch)) continue;
            if (!MINI[ch]) missing.add(`"${ch}"`);
          }
          const call = n.node.parent?.parent;
          const callee = call?.firstChild;
          const name = callee && state.sliceDoc(callee.lastChild?.name === 'PropertyName' ? callee.lastChild.from : callee.from, callee.to);
          if (name === 's' || name === 'sound') {
            for (const w of t.slice(1, -1).split(/[^A-Za-z0-9_]+/)) if (w && !/^\d+$/.test(w) && !MUSIC_SOUNDS[w]) missing.add(`sound ${w}`);
          }
        }
      },
    });
    expect([...missing]).toEqual([]);
  });
});
