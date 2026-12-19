import { redo, undo } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { Compartment, EditorState, type Extension, Prec } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { type RefObject, useEffect, useRef } from 'react';
import { editorShortcut, isTypingTarget } from './shortcuts';

/** How each editor's extensions are made again, for `replaceEditorDoc`. */
const BUILDERS = new WeakMap<EditorView, () => Extension[]>();

/**
 * Put `text` in the editor as a new document, with an empty undo history: for loading another song, a starter or
 * a file, so that undo never brings back the text that was there before. The update listener is not told (the
 * caller knows what it loaded).
 */
export function replaceEditorDoc(view: EditorView, text: string): void {
  const build = BUILDERS.get(view);
  if (!build) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    return;
  }
  view.setState(EditorState.create({ doc: text, extensions: build() }));
}

/**
 * A CodeMirror editor for pattern code, mounted in `host` while `active`: JavaScript, the one-dark theme, the
 * size and background from the host's `--cm-font-size` and `--cm-bg`, Ctrl/Cmd+Enter for `onUpdate` and
 * Ctrl/Cmd+S for `onSave` (which also keeps the browser's own "Save page" dialog away), Ctrl/Cmd+Z to undo and
 * Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y to redo (the same on every platform), and long lines wrapped while `wrap`. The
 * shortcuts also work while the focus is elsewhere on the page (the stage, a button), but not in another text field. `extensions` returns the app's own (completion, extra theme, …): called when it mounts.
 *
 * `code`, when given, is kept in the editor: a change to it from outside (another song) replaces the text, with a
 * fresh undo history. Without it the editor starts from `initialCode` and the app changes the text through the
 * returned view (`replaceEditorDoc` to load another song).
 */
export function usePatternEditorView({
  host,
  active = true,
  code,
  initialCode = '',
  extensions,
  wrap = false,
  onChange,
  onFocusChange,
  onUpdate,
  onSave,
}: {
  host: RefObject<HTMLElement | null>;
  active?: boolean;
  code?: string;
  initialCode?: string;
  extensions?: () => Extension[];
  wrap?: boolean;
  onChange?: (code: string) => void;
  onFocusChange?: (focused: boolean) => void;
  onUpdate?: () => void;
  onSave?: () => void;
}): RefObject<EditorView | null> {
  const viewRef = useRef<EditorView | null>(null);
  const wrapping = useRef(new Compartment());
  const callbacks = useRef({ onChange, onFocusChange, onUpdate, onSave });
  callbacks.current = { onChange, onFocusChange, onUpdate, onSave };
  const start = useRef({ doc: code ?? initialCode, extensions, wrap });
  start.current = { doc: code ?? initialCode, extensions, wrap };
  const wrapNowRef = useRef(wrap);
  wrapNowRef.current = wrap;

  useEffect(() => {
    const parent = host.current;
    if (!active || !parent) return;
    const { doc, extensions: own } = start.current;
    const shortcuts = Prec.highest(
      keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            callbacks.current.onUpdate?.();
            return true;
          },
        },
        {
          key: 'Mod-s',
          run: () => {
            callbacks.current.onSave?.();
            return true;
          },
        },
        // The same keys on every platform: basicSetup binds redo to Shift-Mod-z only on macOS and Linux, and to
        // Mod-y only off Apple keyboards; here both redo everywhere (⌘Y too, which the browser otherwise takes for
        // its History). preventDefault: with nothing to undo or redo, the browser's own must not act on the
        // editor's DOM.
        { key: 'Mod-z', run: undo, preventDefault: true },
        { key: 'Mod-Shift-z', run: redo, preventDefault: true },
        { key: 'Mod-y', run: redo, preventDefault: true },
      ]),
    );
    const build = () => [
      shortcuts,
      basicSetup,
      javascript(),
      oneDark,
      baseTheme,
      wrapping.current.of(wrapNowRef.current ? EditorView.lineWrapping : []),
      ...(own?.() ?? []),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) callbacks.current.onChange?.(u.state.doc.toString());
        if (u.focusChanged) callbacks.current.onFocusChange?.(u.view.hasFocus);
      }),
    ];
    const view = new EditorView({ doc, parent, extensions: build() });
    BUILDERS.set(view, build);
    viewRef.current = view;

    // The same shortcuts while the focus is elsewhere on the page: Cmd/Ctrl+S would otherwise open the browser's
    // "Save page" dialog. Not in another text field, which has its own undo; the editor handles its own keys.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTypingTarget(e.target)) return;
      if (e.target instanceof Node && view.dom.contains(e.target)) return;
      const action = editorShortcut(e);
      if (!action) return;
      e.preventDefault();
      if (action === 'update') callbacks.current.onUpdate?.();
      else if (action === 'save') callbacks.current.onSave?.();
      else if (action === 'undo') undo(view);
      else redo(view);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      BUILDERS.delete(view);
      view.destroy();
      viewRef.current = null;
    };
  }, [active, host]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: wrapping.current.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [wrap]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || code === undefined) return;
    const current = view.state.doc.toString();
    // Another song: a new document, so undo does not bring back the last one
    if (current !== code) replaceEditorDoc(view, code);
  }, [code]);

  return viewRef;
}

/** Size and background from the host (16px on touch devices, so iOS doesn't zoom on focus), no focus outline. */
const baseTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: 'var(--cm-font-size, 13px)',
    backgroundColor: 'var(--cm-bg, transparent)',
    touchAction: 'manipulation',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    touchAction: 'manipulation',
  },
  '.cm-content': { touchAction: 'manipulation' },
  '&.cm-focused': { outline: 'none' },
});
