// The editor panel around the code: header, drawers, status, folding, progress line, phone sheet helpers, dialogs.
// React components; the editor's CodeMirror extensions are the package's main entry.
export { EditorPanel, PanelHeader, PHONE_BAR_H, type PanelStatus } from './EditorPanel';
export { ExportDrawer, drawerRowStyle, type ExportChoice } from './ExportDrawer';
export { BarProgressStrip, formatMs, ProgressStrip, PROGRESS_STRIP_H, seekCycleAt } from './ProgressStrip';
export { KnobIcon, SongTweaks, TweaksButton, type SongTweakValues } from './SongTweaks';
export { usePanelDrawers } from './usePanelDrawers';
export { VolumeBars } from './VolumeBars';
export { useAppDialog, type AppDialog } from './AppDialog';
export { OK_STATUS_MS, useTimedStatus } from './useTimedStatus';
export { replaceEditorDoc, usePatternEditorView } from './usePatternEditorView';
export { editorShortcut, hasModKey, isApplePlatform, isTypingTarget, shortcutLabel, shortcutLetter, type EditorShortcut } from './shortcuts';
export { useUiToggle } from './useUiToggle';
export { addPanelText, loadPanelText, PANEL_NS, PanelI18nProvider, usePanelText } from './i18n';
export { PANEL_EN, type PanelText, type PanelTextKey } from '../i18n/panel/en';
export { useIsMobile, useMediaQuery, useVisualViewport, type VisualViewportBox } from './useMobileLayout';
export { themeStyle, v as themeVar, type PanelTheme } from './theme';
export {
  activeColors,
  bareButtonStyle,
  busyStyle,
  CollapseButton,
  ExportIcon,
  ghostButtonStyle,
  ghostIconButtonStyle,
  Icon,
  iconBox,
  NewIcon,
  OpenIcon,
  PlayButton,
  primaryButtonStyle,
  SaveIcon,
  SaveIconButton,
  UnsavedMark,
  UpdateIcon,
} from './controls';
