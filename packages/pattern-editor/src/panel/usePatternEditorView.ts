import { javascript } from '@codemirror/lang-javascript';
import { Compartment, type Extension, Prec } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { type RefObject, useEffect, useRef } from 'react';

/**
 * A CodeMirror editor for pattern code, mounted in `host` while `active`: JavaScript, the one-dark theme, the
 * size and background from the host's `--cm-font-size` and `--cm-bg`, Ctrl/Cmd+Enter for `onUpdate` and
 * Ctrl/Cmd+S for `onSave` (which also keeps the browser's own "Save page" dialog away), and long lines wrapped
 * while `wrap`. `extensions` returns the app's own (completion, extra theme, …): called when it mounts.
 *
 * `code`, when given, is kept in the editor: a change to it from outside (another song) replaces the text. Without
 * it the editor starts from `initialCode` and the app changes the text through the returned view.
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

  useEffect(() => {
    const parent = host.current;
    if (!active || !parent) return;
    const { doc, extensions: own, wrap: wrapNow } = start.current;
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
      ]),
    );
    const view = new EditorView({
      doc,
      parent,
      extensions: [
        shortcuts,
        basicSetup,
        javascript(),
        oneDark,
        baseTheme,
        wrapping.current.of(wrapNow ? EditorView.lineWrapping : []),
        ...(own?.() ?? []),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) callbacks.current.onChange?.(u.state.doc.toString());
          if (u.focusChanged) callbacks.current.onFocusChange?.(u.view.hasFocus);
        }),
      ],
    });
    viewRef.current = view;
    return () => {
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
    if (current !== code) view.dispatch({ changes: { from: 0, to: current.length, insert: code } });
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
