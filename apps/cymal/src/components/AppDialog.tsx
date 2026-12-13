import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Cymal's own confirm and prompt dialogs, in place of the browser's window.confirm / window.prompt:
 * they look the same on every platform, and a browser can't offer to suppress them (after which the
 * native ones return false at once and Save or Open would silently do nothing).
 */

interface ConfirmOptions {
  title?: string;
  message: string;
  /** Label of the confirming button. */
  confirm?: string;
  /** A red confirming button, for deleting or discarding. */
  danger?: boolean;
}

interface PromptOptions {
  title?: string;
  message?: string;
  placeholder?: string;
  initial?: string;
  confirm?: string;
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

export function useAppDialog(): AppDialog {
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

  return { element: pending ? <DialogView pending={pending} onClose={close} /> : null, confirm, prompt };
}

function DialogView({ pending, onClose }: { pending: Pending; onClose: (result: boolean | string | null) => void }) {
  const [text, setText] = useState(pending.kind === 'prompt' ? (pending.options.initial ?? '') : '');
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancel = () => onClose(pending.kind === 'confirm' ? false : null);
  const accept = () => onClose(pending.kind === 'confirm' ? true : text);

  useEffect(() => {
    (pending.kind === 'prompt' ? inputRef.current : okRef.current)?.focus();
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
  const okLabel = o.confirm ?? (pending.kind === 'prompt' ? 'Save' : 'OK');

  return (
    <div
      role="presentation"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
      style={{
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
          background: 'rgba(18, 18, 26, 0.98)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: 10,
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
          color: '#f4f4f6',
          fontSize: 13,
          padding: '14px 14px 12px',
        }}
      >
        {o.title && <div style={{ fontWeight: 600, marginBottom: 6 }}>{o.title}</div>}
        {o.message && <div style={{ color: '#c4c7d0', lineHeight: 1.5, whiteSpace: 'pre-line' }}>{o.message}</div>}
        {pending.kind === 'prompt' && (
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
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
              color: '#f4f4f6',
              // 16px keeps iOS from zooming the page on focus
              fontFamily: 'inherit',
              fontSize: 16,
              outline: 'none',
            }}
          />
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button type="button" onClick={cancel} style={btn}>
            Cancel
          </button>
          <button
            ref={okRef}
            type="submit"
            disabled={pending.kind === 'prompt' && !text.trim()}
            style={{
              ...btn,
              border: 'none',
              fontWeight: 700,
              background: danger ? '#f04f5a' : '#CCFF00',
              color: danger ? '#fff' : '#050507',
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
  color: '#f4f4f6',
  font: 'inherit',
  cursor: 'pointer',
};
