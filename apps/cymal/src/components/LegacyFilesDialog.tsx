import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { LegacyFile } from '../songFiles';

interface LegacyFilesDialogProps {
  files: readonly LegacyFile[];
  /** Saves one as a `.json` file; resolves true once it is saved. Called from the click (a picker needs it). */
  onSave: (file: LegacyFile) => Promise<boolean>;
  /** Close, and ask again next visit. */
  onLater: () => void;
  /** Remove them from this browser (after the user confirms). */
  onRemove: () => void;
}

/** A day, as `locale` writes it (in English, as the browser does). */
function when(t: number, locale: string): string {
  if (!t) return '';
  const d = new Date(t);
  const now = new Date();
  return d.toLocaleDateString(locale === 'en' ? [] : locale, {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

/**
 * Shown once per visit while songs saved in the browser by an earlier Cymal are still there: Cymal now
 * saves songs as files, and the browser can clear its own storage, so each one can be saved as a file.
 * Nothing is removed until the user chooses to.
 */
export function LegacyFilesDialog({ files, onSave, onLater, onRemove }: LegacyFilesDialogProps) {
  const { t, i18n } = useTranslation();
  const [saved, setSaved] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onLater();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onLater]);

  const save = async (file: LegacyFile) => {
    if (await onSave(file)) setSaved((prev) => new Set(prev).add(file.id));
  };

  return (
    <div
      role="presentation"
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
        aria-label={t('legacy.ariaLabel')}
        style={{
          width: 'min(400px, 100%)',
          maxHeight: '76vh',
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
        <div style={{ padding: '12px 14px 10px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>{t('legacy.title')}</div>
          <div style={{ color: '#9aa0ac', lineHeight: 1.5 }}>
            <Trans t={t} i18nKey="legacy.body" components={{ code: <code /> }} />
          </div>
        </div>
        <div style={{ overflowY: 'auto', flex: '1 1 auto' }}>
          {files.map((f) => (
            <div
              key={f.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 12px',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
              }}
            >
              <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {f.name}
                {f.recovered && <span style={{ color: '#9aa0ac', fontSize: 11 }}>{t('legacy.withUnsaved')}</span>}
              </span>
              <span style={{ color: '#8a90a0', fontSize: 11, whiteSpace: 'nowrap' }}>{when(f.updatedAt, i18n.language)}</span>
              <button type="button" onClick={() => void save(f)} style={saved.has(f.id) ? doneBtn : rowBtn}>
                {saved.has(f.id) ? t('legacy.saved') : t('legacy.saveJson')}
              </button>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, padding: '10px 12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <button type="button" onClick={onRemove} style={{ ...footBtn, color: '#f8a4ab' }}>
            {t('legacy.remove')}
          </button>
          <button type="button" onClick={onLater} style={{ ...footBtn, marginLeft: 'auto' }}>
            {t('legacy.later')}
          </button>
        </div>
      </div>
    </div>
  );
}

const footBtn: React.CSSProperties = {
  padding: '7px 12px',
  background: 'rgba(255, 255, 255, 0.08)',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: 6,
  color: '#f4f4f6',
  font: 'inherit',
  cursor: 'pointer',
};

const rowBtn: React.CSSProperties = { ...footBtn, padding: '4px 10px', fontSize: 12, whiteSpace: 'nowrap' };

const doneBtn: React.CSSProperties = { ...rowBtn, color: '#CCFF00', borderColor: 'rgba(204, 255, 0, 0.4)' };
