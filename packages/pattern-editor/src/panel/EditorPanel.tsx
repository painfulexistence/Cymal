import type { CSSProperties, ReactNode } from 'react';
import { themeStyle, v, type PanelTheme } from './theme';

export interface PanelStatus {
  text: string;
  /** `ok`: done; `info`: in progress; `error`: failed. */
  tone: 'ok' | 'info' | 'error';
}

/**
 * The editor panel's frame: a header, an optional drawer, the body (the code), a status line and a footer.
 *
 * Folded, only the header shows, and the drawer and status line open on its other side: a folded panel sits at the
 * bottom of the screen, so they grow upward and the header stays put. Unfolded, the drawer opens under the header,
 * over the code, and the status line is under the code. The body stays mounted while folded (the editor keeps its
 * state). Where the panel sits (a side panel, a bar at the bottom, a phone's sheet) is the app's: `style`.
 */
export function EditorPanel({
  theme,
  folded = false,
  header,
  drawer,
  status,
  footer,
  children,
  style,
}: {
  theme: PanelTheme;
  folded?: boolean;
  header: ReactNode;
  drawer?: ReactNode;
  status?: PanelStatus | null;
  /** Under the status line, unfolded only (e.g. a call to action). */
  footer?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const statusLine = status?.text ? <StatusLine status={status} above={folded} /> : null;
  const drawerBox = drawer ? <div style={{ flexShrink: 0, borderBottom: `1px solid ${v('divider')}` }}>{drawer}</div> : null;
  return (
    <div
      style={{
        ...themeStyle(theme),
        display: 'flex',
        flexDirection: 'column',
        background: v('panelBg'),
        color: v('text'),
        overflow: 'hidden',
        ...style,
      }}
    >
      {folded && statusLine}
      {folded && drawerBox}
      {header}
      {!folded && drawerBox}
      <div style={{ flex: 1, minHeight: 0, display: folded ? 'none' : 'flex', flexDirection: 'column' }}>{children}</div>
      {!folded && statusLine}
      {!folded && footer}
    </div>
  );
}

/**
 * The header: `left` (play, the title; it shrinks first) and `right` (the actions), and under them an optional
 * progress line. `compact`: a phone's fixed-height bar.
 */
export function PanelHeader({
  left,
  right,
  progress,
  compact = false,
  style,
}: {
  left: ReactNode;
  right: ReactNode;
  progress?: ReactNode;
  compact?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div style={{ flexShrink: 0, background: v('headerBg'), borderBottom: `1px solid ${v('divider')}`, ...style }}>
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          height: compact ? PHONE_BAR_H : undefined,
          boxSizing: 'border-box',
          padding: compact ? '0 10px 0 12px' : '8px 12px',
          fontSize: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 auto' }}>{left}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 6 : 8, flexShrink: 0 }}>{right}</div>
      </div>
      {progress}
    </div>
  );
}

/** A phone header's height. */
export const PHONE_BAR_H = 48;

function StatusLine({ status, above }: { status: PanelStatus; above: boolean }) {
  const colors = {
    ok: [v('ok'), v('okBg')],
    info: [v('info'), v('infoBg')],
    error: [v('error'), v('errorBg')],
  }[status.tone];
  return (
    <div
      title={status.text}
      style={{
        padding: '6px 12px',
        flexShrink: 0,
        fontSize: 11,
        // Against what it follows: below the code, or above the header when folded
        [above ? 'borderBottom' : 'borderTop']: `1px solid ${v('divider')}`,
        color: colors[0],
        background: colors[1],
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      {status.text}
    </div>
  );
}
