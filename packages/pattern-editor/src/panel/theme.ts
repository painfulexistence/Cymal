import type { CSSProperties } from 'react';

/**
 * An app's colours for the editor panel. The panel's parts read them as CSS variables (`--ep-…`), which
 * `themeStyle` sets on the panel's root, so the structure is shared and each app keeps its look.
 */
export interface PanelTheme {
  /** Text, and muted text (titles, inactive options). */
  text: string;
  muted: string;
  /** The panel, its header, and its drawers' backgrounds. */
  panelBg: string;
  headerBg: string;
  drawerBg: string;
  /** The panel's outline, and the lines between its parts. */
  border: string;
  divider: string;
  /** Active controls: an open drawer's button, the picked option. */
  accent: string;
  /** The main action (Update, Confirm). */
  primaryBg: string;
  primaryFg: string;
  /** Play, and play while playing (which then shows Pause). */
  playBg: string;
  playFg: string;
  playingBg: string;
  playingFg: string;
  /** `50%` for a round play button. */
  playRadius: string;
  /** Unsaved changes. */
  dirty: string;
  /** Status lines: done, in progress, failed (text and background). */
  ok: string;
  okBg: string;
  info: string;
  infoBg: string;
  error: string;
  errorBg: string;
  /** The progress line: its track and the played part. */
  progressTrack: string;
  progressFill: string;
  /** Dialogs. */
  dialogBg: string;
  danger: string;
}

const VARS: Record<keyof PanelTheme, string> = {
  text: '--ep-text',
  muted: '--ep-muted',
  panelBg: '--ep-panel-bg',
  headerBg: '--ep-header-bg',
  drawerBg: '--ep-drawer-bg',
  border: '--ep-border',
  divider: '--ep-divider',
  accent: '--ep-accent',
  primaryBg: '--ep-primary-bg',
  primaryFg: '--ep-primary-fg',
  playBg: '--ep-play-bg',
  playFg: '--ep-play-fg',
  playingBg: '--ep-playing-bg',
  playingFg: '--ep-playing-fg',
  playRadius: '--ep-play-radius',
  dirty: '--ep-dirty',
  ok: '--ep-ok',
  okBg: '--ep-ok-bg',
  info: '--ep-info',
  infoBg: '--ep-info-bg',
  error: '--ep-error',
  errorBg: '--ep-error-bg',
  progressTrack: '--ep-progress-track',
  progressFill: '--ep-progress-fill',
  dialogBg: '--ep-dialog-bg',
  danger: '--ep-danger',
};

/** The theme as CSS variables, for the style of an element that contains panel parts. */
export function themeStyle(theme: PanelTheme): CSSProperties {
  return Object.fromEntries(Object.entries(VARS).map(([key, name]) => [name, theme[key as keyof PanelTheme]]));
}

/** A theme colour, for inline styles: `v('accent')` is `var(--ep-accent)`. */
export function v(key: keyof PanelTheme): string {
  return `var(${VARS[key]})`;
}
