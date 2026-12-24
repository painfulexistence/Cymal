import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { themeStyle, v, type PanelTheme } from './theme';
import { usePanelText } from './i18n';

/**
 * The editor's own confirm and prompt dialogs, in place of the browser's window.confirm / window.prompt:
 * they look the same on every platform, and a browser can't offer to suppress them (after which the
 * native ones return false at once and Save or Open would silently do nothing). Rendered in a portal on the
 * page's body, so a panel's backdrop-filter can't confine the fixed overlay to the panel.
 */

interface ConfirmOptions {
  title?: string;
  message: string;
  /** Label of the confirming button. */
  confirm?: string;
  /** A red confirming button, for deleting or discarding. */
  danger?: boolean;
  /** Text to read before answering, kept as it is and scrolled when long: the code about to be opened. */
  detail?: string;
  /** Enter does not confirm: Cancel has the focus. For a question that should not be answered by habit. */
  cautious?: boolean;
}

interface PromptOptions {
  title?: string;
  message?: string;
  placeholder?: string;
  initial?: string;
  confirm?: string;
  /**
   * The text is there to be copied, not typed: the confirming button reads Copy, copies it (a tap is
   * what a browser wants before it lets a page copy), and reads Done once it has.
   */
  copy?: boolean;
}

/** Copies `input`'s text from inside a tap: the clipboard where the page may use it, else the old command. */
async function copyFrom(input: HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(input.value);
    return true;
  } catch {
    // no clipboard on an insecure page: the selection can still be copied
    input.focus();
    input.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

type Pending =
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (ok: boolean) => void }
  | { kind: 'prompt'; options: PromptOptions; resolve: (value: string | null) => void };

export interface AppDialog {
  /** Render this somewhere in the tree. */
  element: ReactNode;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Resolves to the trimmed text, or null if cancelled or left empty. */
  prompt: (options: PromptOptions) => Promise<string | null>;
}

export function useAppDialog(theme: PanelTheme): AppDialog {
  const [pending, setPending] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);

  const open = useCallback((next: Pending) => {
    // One at a time: a new request cancels the one still open
    const prev = pendingRef.current;
    if (prev) {
      if (prev.kind === 'confirm') prev.resolve(false);
      else prev.resolve(null);
    }
    pendingRef.current = next;
    setPending(next);
  }, []);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => open({ kind: 'confirm', options, resolve })),
    [open],
  );
  const prompt = useCallback(
    (options: PromptOptions) => new Promise<string | null>((resolve) => open({ kind: 'prompt', options, resolve })),
    [open],
  );

  const close = useCallback((result: boolean | string | null) => {
    const p = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    if (!p) return;
    if (p.kind === 'confirm') p.resolve(result === true);
    else p.resolve(typeof result === 'string' && result.trim() ? result.trim() : null);
  }, []);

  useEffect(() => () => close(null), [close]);

  const element = pending ? createPortal(<DialogView pending={pending} theme={theme} onClose={close} />, document.body) : null;
  return { element, confirm, prompt };
}

function DialogView({
  pending,
  theme,
  onClose,
}: {
  pending: Pending;
  theme: PanelTheme;
  onClose: (result: boolean | string | null) => void;
}) {
  const t = usePanelText();
  const [text, setText] = useState(pending.kind === 'prompt' ? (pending.options.initial ?? '') : '');
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const copies = pending.kind === 'prompt' && pending.options.copy === true;
  const [copied, setCopied] = useState<boolean | null>(null);
  const cancel = () => onClose(pending.kind === 'confirm' ? false : null);
  const accept = () => {
    if (copies && !copied && inputRef.current) void copyFrom(inputRef.current).then(setCopied);
    else onClose(pending.kind === 'confirm' ? true : text);
  };

  useEffect(() => {
    const cautious = pending.kind === 'confirm' && pending.options.cautious;
    (pending.kind === 'prompt' ? inputRef.current : cautious ? cancelRef.current : okRef.current)?.focus();
    // Capture phase, so Escape and Enter here don't also reach a dialog underneath (Open) or the editor
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        cancel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const o = pending.options;
  const danger = pending.kind === 'confirm' && pending.options.danger;
  const okLabel = copies ? (copied ? t('done') : t('copy')) : (o.confirm ?? (pending.kind === 'prompt' ? t('save') : t('ok')));

  return (
    <div
      role="presentation"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
      style={{
        ...themeStyle(theme),
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '18vh 12px 12px',
        background: 'rgba(0, 0, 0, 0.5)',
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={o.title ?? okLabel}
        onSubmit={(e) => {
          e.preventDefault();
          accept();
        }}
        style={{
          width: 'min(360px, 100%)',
          background: v('dialogBg'),
          border: `1px solid ${v('border')}`,
          borderRadius: 10,
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
          color: v('text'),
          fontSize: 13,
          padding: '14px 14px 12px',
        }}
      >
        {o.title && <div style={{ fontWeight: 600, marginBottom: 6 }}>{o.title}</div>}
        {o.message && <div style={{ color: v('muted'), lineHeight: 1.5, whiteSpace: 'pre-line' }}>{o.message}</div>}
        {pending.kind === 'confirm' && pending.options.detail && (
          <pre
            style={{
              margin: '10px 0 0',
              padding: '8px 10px',
              maxHeight: '34vh',
              overflow: 'auto',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: 6,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: 11,
              lineHeight: 1.45,
              whiteSpace: 'pre',
              userSelect: 'text',
            }}
          >
            {pending.options.detail}
          </pre>
        )}
        {pending.kind === 'prompt' && (
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={copies}
            placeholder={pending.options.placeholder}
            autoComplete="off"
            spellCheck={false}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              marginTop: 10,
              padding: '8px 10px',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              borderRadius: 6,
              color: v('text'),
              // 16px keeps iOS from zooming the page on focus
              fontFamily: 'inherit',
              fontSize: 16,
              outline: 'none',
            }}
          />
        )}
        {copies && copied !== null && (
          <div role="status" style={{ marginTop: 8, color: v('muted') }}>
            {copied ? t('copied') : t('copyFailed')}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button ref={cancelRef} type="button" onClick={cancel} style={btn}>
            {t('cancel')}
          </button>
          <button
            ref={okRef}
            type="submit"
            disabled={pending.kind === 'prompt' && !text.trim()}
            style={{
              ...btn,
              border: 'none',
              fontWeight: 700,
              background: danger ? v('danger') : v('primaryBg'),
              color: danger ? '#fff' : v('primaryFg'),
              opacity: pending.kind === 'prompt' && !text.trim() ? 0.45 : 1,
            }}
          >
            {okLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

const btn: React.CSSProperties = {
  padding: '7px 14px',
  minHeight: 32,
  background: 'rgba(255, 255, 255, 0.08)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: 6,
  color: v('text'),
  font: 'inherit',
  cursor: 'pointer',
};
