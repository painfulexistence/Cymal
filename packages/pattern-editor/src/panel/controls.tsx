import type { CSSProperties, ReactNode } from 'react';
import { v } from './theme';
import { usePanelText } from './i18n';

/** The main action (Update). */
export const primaryButtonStyle: CSSProperties = {
  background: v('primaryBg'),
  color: v('primaryFg'),
  border: 'none',
  borderRadius: 6,
  padding: '5px 10px',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

export const ghostButtonStyle: CSSProperties = {
  background: 'rgba(255, 255, 255, 0.08)',
  color: v('text'),
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: 6,
  padding: '4px 10px',
  fontSize: 12,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

/** A ghost button whose drawer is open. */
export const activeColors: CSSProperties = { color: v('accent'), borderColor: v('accent') };

/** Phones: square icon buttons. */
export const iconBox: CSSProperties = {
  width: 30,
  height: 30,
  padding: 0,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
};
export const ghostIconButtonStyle: CSSProperties = { ...ghostButtonStyle, ...iconBox };

/** A small control with no background or border, half a button wide (e.g. the song's tweaks). */
export const bareButtonStyle: CSSProperties = {
  width: 15,
  padding: 0,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
};

/** Dimmed and waiting while `busy`. */
export function busyStyle(style: CSSProperties, busy: boolean): CSSProperties {
  return busy ? { ...style, opacity: 0.45, cursor: 'wait' } : style;
}

/** Play or pause. `disabled`: with the reason as its title (an export is running, say). */
export function PlayButton({ playing, onClick, size = 32, disabled }: { playing: boolean; onClick: () => void; size?: number; disabled?: string | false }) {
  const t = usePanelText();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!!disabled}
      aria-label={playing ? t('pause') : t('play')}
      title={disabled || (playing ? t('pause') : t('play'))}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        borderRadius: v('playRadius'),
        border: 'none',
        background: playing ? v('playingBg') : v('playBg'),
        color: playing ? v('playingFg') : v('playFg'),
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        {playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M7 4.5v15l13-7.5z" />}
      </svg>
    </button>
  );
}

/** Folds the panel (double chevrons pointing where it goes) or unfolds it. */
export function CollapseButton({ folded, onClick, title }: { folded: boolean; onClick: () => void; title?: string }) {
  const t = usePanelText();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={folded ? t('expandEditor') : t('collapseEditor')}
      title={title ?? (folded ? t('expandEditor') : t('collapseEditor'))}
      style={ghostIconButtonStyle}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {folded ? <path d="M17 11l-5-5-5 5M17 18l-5-5-5 5" /> : <path d="M7 6l5 5 5-5M7 13l5 5 5-5" />}
      </svg>
    </button>
  );
}

/** Save as an icon, with a dot while there are unsaved changes. */
export function SaveIconButton({ dirty, onClick, onMouseDown }: { dirty: boolean; onClick: () => void; onMouseDown?: (e: React.MouseEvent) => void }) {
  const t = usePanelText();
  return (
    <button
      type="button"
      onMouseDown={onMouseDown}
      onClick={onClick}
      aria-label={dirty ? t('saveUnsaved') : t('save')}
      title={t('save')}
      style={{ ...ghostIconButtonStyle, position: 'relative' }}
    >
      <SaveIcon />
      {dirty && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: -3,
            right: -3,
            width: 8,
            height: 8,
            borderRadius: '50%',
            background: v('dirty'),
            boxShadow: `0 0 0 2px ${v('headerBg')}`,
          }}
        />
      )}
    </button>
  );
}

/** "● unsaved", next to the title on desktops. `compact`: the dot alone, where the header has no room for the word. */
export function UnsavedMark({ compact = false }: { compact?: boolean }) {
  const t = usePanelText();
  return (
    <span role="status" aria-label={t('unsavedChanges')} title={t('unsavedChanges')} style={{ color: v('dirty'), fontSize: 11, whiteSpace: 'nowrap' }}>
      {compact ? '●' : t('unsaved')}
    </span>
  );
}

const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

/** An outline icon in the panel's style, for an app's own buttons. */
export function Icon({ children, size = 16, strokeWidth = 2 }: { children: ReactNode; size?: number; strokeWidth?: number }) {
  return (
    <svg {...ICON_PROPS} width={size} height={size} strokeWidth={strokeWidth}>
      {children}
    </svg>
  );
}

export function SaveIcon() {
  return (
    <Icon>
      <path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" />
    </Icon>
  );
}

export function UpdateIcon() {
  return (
    <Icon strokeWidth={2.4}>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4v5h-5" />
    </Icon>
  );
}

export function OpenIcon() {
  return (
    <Icon>
      <path d="M3 7.5V18a1 1 0 0 0 1 1h14.5l2.5-8H7l-2.5 8" />
      <path d="M3 7.5V6a1 1 0 0 1 1-1h5l2 2h7a1 1 0 0 1 1 1v3" />
    </Icon>
  );
}

/** A page with a plus. */
export function NewIcon() {
  return (
    <Icon>
      <path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" />
      <path d="M14 3v5h5M12 11v6M9 14h6" />
    </Icon>
  );
}

/** An arrow out of a tray. */
export function ExportIcon() {
  return (
    <Icon>
      <path d="M12 15V4M8 8l4-4 4 4" />
      <path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />
    </Icon>
  );
}
