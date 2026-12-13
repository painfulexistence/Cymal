import { useEffect, useRef, useState } from 'react';
import { deleteFile, listFiles, type SavedFile } from '../savedFiles';

interface OpenFileDialogProps {
  /** The file in the editor, marked in the list. */
  currentFileId: string | null;
  onOpen: (file: SavedFile) => void;
  /** A file from the computer: its name (without extension) and text. */
  onImport: (name: string, code: string) => void;
  /** Called after a file is deleted, with its id. */
  onDeleted: (id: string) => void;
  onClose: () => void;
  /** Cymal's confirm dialog (see AppDialog). */
  confirm: (options: { title?: string; message: string; confirm?: string; danger?: boolean }) => Promise<boolean>;
  /** Offer "From your computer…" (desktop only: on a phone the files live in the browser). */
  allowImport?: boolean;
}

function when(t: number): string {
  if (!t) return '';
  const d = new Date(t);
  const now = new Date();
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
      });
}

/**
 * Open: the files saved in this browser, newest first, and a way to load a file from the computer
 * (the counterpart of Export's code download).
 */
export function OpenFileDialog({
  currentFileId,
  onOpen,
  onImport,
  onDeleted,
  onClose,
  allowImport = true,
  confirm,
}: OpenFileDialogProps) {
  const [files, setFiles] = useState(() => listFiles());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const remove = async (file: SavedFile) => {
    const ok = await confirm({
      title: 'Delete this file?',
      message: `“${file.name}” will be removed from this browser. This can't be undone.`,
      confirm: 'Delete',
      danger: true,
    });
    if (!ok) return;
    deleteFile(file.id);
    setFiles(listFiles());
    onDeleted(file.id);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const code = await file.text();
    onImport(file.name.replace(/\.[^.]+$/, '') || 'Imported', code);
  };

  return (
    <div
      role="presentation"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '12vh 12px 12px',
        background: 'rgba(0, 0, 0, 0.45)',
      }}
    >
      <div
        role="dialog"
        aria-label="Open a file"
        style={{
          width: 'min(380px, 100%)',
          maxHeight: '70vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'rgba(18, 18, 26, 0.98)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: 10,
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
          color: '#f4f4f6',
          fontSize: 13,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '10px 12px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <span style={{ fontWeight: 600 }}>Open</span>
          <button type="button" onClick={onClose} aria-label="Close" style={{ ...iconBtn, marginLeft: 'auto' }}>
            ✕
          </button>
        </div>
        <div style={{ overflowY: 'auto', flex: '1 1 auto' }}>
          {files.length === 0 ? (
            <div
              style={{
                padding: '18px 14px',
                color: '#9aa0ac',
                lineHeight: 1.5,
              }}
            >
              No saved files yet. Save turns what's in the editor into a file in this browser.
            </div>
          ) : (
            files.map((f) => (
              <div
                key={f.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  borderBottom: '1px solid rgba(255,255,255,0.05)',
                  background: f.id === currentFileId ? 'rgba(204, 255, 0, 0.07)' : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpen(f)}
                  style={{
                    flex: '1 1 auto',
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 8,
                    padding: '11px 12px',
                    background: 'transparent',
                    border: 'none',
                    color: 'inherit',
                    font: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {f.name}
                  </span>
                  {f.id === currentFileId && <span style={{ color: '#CCFF00', fontSize: 11 }}>open</span>}
                  <span
                    style={{
                      marginLeft: 'auto',
                      color: '#8a90a0',
                      fontSize: 11,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {when(f.updatedAt)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void remove(f)}
                  aria-label={`Delete ${f.name}`}
                  title="Delete"
                  style={{ ...iconBtn, marginRight: 6 }}
                >
                  <TrashIcon />
                </button>
              </div>
            ))
          )}
        </div>
        {allowImport && (
          <div
            style={{
              padding: '10px 12px',
              borderTop: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              style={{
                width: '100%',
                padding: '7px 10px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                borderRadius: 6,
                color: '#f4f4f6',
                font: 'inherit',
                cursor: 'pointer',
              }}
            >
              From your computer…
            </button>
            <input
              ref={inputRef}
              type="file"
              accept=".js,.mjs,.txt,.strudel,text/javascript,text/plain"
              hidden
              onChange={(e) => void importFile(e.target.files?.[0])}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const iconBtn: React.CSSProperties = {
  width: 30,
  height: 30,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 0,
  background: 'transparent',
  border: 'none',
  borderRadius: 6,
  color: '#9aa0ac',
  cursor: 'pointer',
};

function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}
