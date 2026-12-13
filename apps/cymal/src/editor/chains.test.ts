import { CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { javascript } from '@codemirror/lang-javascript';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { FxRegistry } from '@cymal/pixi-effect';
import { describe, expect, it, vi } from 'vitest';
import { VISUAL_PRESET_SCRIPTS } from '../scenes/StagePostEffects';

// The scene module registers Pixi components with @pixi/react; only its script table is used here.
vi.mock('@pixi/react', () => ({ extend: () => {}, useTick: () => {} }));
import { FX_TEXT, fxDocs } from './fxlangDocs';
import { completionSource } from './completion';
import { docAt } from './tooltips';

function stateOf(code: string): EditorState {
  const state = EditorState.create({ doc: code, extensions: [javascript()] });
  ensureSyntaxTree(state, state.doc.length, 5000);
  // the finished parse reaches syntaxTree() through the next state (an editor keeps parsing in the background)
  return state.update({}).state;
}

/** The signature of the doc under `needle` (at its `offset`-th character), or null. */
function sigAt(code: string, needle: string, offset = 0): string | null {
  const at = code.indexOf(needle);
  if (at < 0) throw new Error(`no "${needle}" in ${code}`);
  return docAt(stateOf(code), at + offset)?.entry.sig ?? null;
}

/** Completion labels at the `|` in `code`. */
function labels(code: string): string[] {
  const pos = code.indexOf('|');
  const doc = code.slice(0, pos) + code.slice(pos + 1);
  const result = completionSource(false)(new CompletionContext(stateOf(doc), pos, false)) as CompletionResult | null;
  return result?.options.map((o) => o.label) ?? [];
}

describe('visual names in tooltips', () => {
  it('reads a method by what its chain starts at', () => {
    expect(sigAt('note("0 2").scale("C:minor")', 'scale')).toBe('.scale("root:mode")');
    expect(sigAt('osc(10).scale(1.2).out()', 'scale')).toMatch(/^\.scale\(amount/);
    expect(sigAt('osc(10).kaleid(4).out()', 'kaleid')).toMatch(/^\.kaleid\(sides/);
    expect(sigAt('osc(10).out()', 'out')).toBe('.out()');
  });

  it('follows a name the code declares', () => {
    expect(sigAt('const bg = osc(10)\nbg.scale(2).out()', 'scale(2')).toMatch(/^\.scale\(amount/);
    expect(sigAt('const mel = note("0")\nmel.scale("C:major")', 'scale(')).toBe('.scale("root:mode")');
  });

  it('gives both docs when the chain could be either', () => {
    expect(sigAt('const f = (p) => p.scale(2)', 'scale')).toMatch(/^\.scale\("root:mode"\)  \/  \.scale\(amount/);
  });

  it('explains sources, time, speed, stitch, m.* and v.*', () => {
    expect(sigAt('fbm(4).out()', 'fbm')).toMatch(/^fbm\(octaves/);
    expect(sigAt('osc(() => 10 + m.kick * 4).out()', 'kick')).toBe('m.kick');
    expect(sigAt('osc(() => time * 2).out()', 'time')).toBe('time');
    expect(sigAt('speed = () => 0.7 + m.energy', 'speed')).toMatch(/^speed = /);
    expect(sigAt('speed = () => 0.7 + m.energy', 'energy')).toBe('m.energy');
    expect(sigAt('stitch(scene(8, osc(() => 4 + v.progress * 8)))', 'progress')).toBe('v.progress');
    expect(sigAt('stitch(scene(8, osc(4)))', 'stitch')).toMatch(/^stitch\(/);
    expect(sigAt('osc(() => m.nope).out()', 'nope')).toBeNull();
  });
});

describe('visual names in completion', () => {
  it('offers the methods of the chain', () => {
    expect(labels('osc(10).ka|')).toContain('kaleid');
    expect(labels('osc(10).|')).toContain('out');
    expect(labels('osc(10).|')).not.toContain('lpf');
    expect(labels('s("bd").|')).toContain('lpf');
    expect(labels('s("bd").|')).not.toContain('kaleid');
    expect(labels('const p = x\np.|')).toEqual(expect.arrayContaining(['lpf', 'kaleid']));
  });

  it('offers music and scene fields after m. and v.', () => {
    expect(labels('osc(() => m.|).out()')).toEqual(expect.arrayContaining(['kick', 'bass', 'energy', 'cycle']));
    expect(labels('osc(() => v.p|)')).toEqual(['progress', 'elapsed', 'duration']);
  });

  it('offers visual sources and globals for a word', () => {
    expect(labels('os|')).toContain('osc');
    expect(labels('st|')).toEqual(expect.arrayContaining(['stack', 'stitch']));
    expect(labels('ti|')).toContain('time');
  });
});

describe('fxlang docs', () => {
  it('has a text for every visual primitive', () => {
    const names = new Set(FxRegistry.list().map((d) => d.name));
    expect([...names].filter((n) => !FX_TEXT[n])).toEqual([]);
    expect(Object.keys(FX_TEXT).filter((n) => !names.has(n))).toEqual([]);
  });

  it('splits sources from methods', () => {
    const { sources, methods } = fxDocs();
    expect(sources.osc).toBeDefined();
    expect(methods.kaleid).toBeDefined();
    expect(methods.out).toBeDefined();
    expect(sources.kaleid).toBeUndefined();
  });
});

describe('coverage of the visuals Cymal and the workshop ship', () => {
  const verses = import.meta.glob<{ audio: { code: string } }>('../../../audiovisual-workshop/verses/*/song.json', {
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
