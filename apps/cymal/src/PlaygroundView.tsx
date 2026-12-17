import { Compartment, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  createAudioEngine,
  queryOfflineHaps,
  renderPatternToPcm,
  renderPatternToWav,
  ReplayEngine,
  strudelRuntime,
  type IAudioEngine,
} from '@cymal/music-lite';
import { Application, useApplication } from '@pixi/react';
import type { Application as PixiApp } from 'pixi.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CompactSelect } from './components/CompactSelect';
import {
  clearRecovery,
  createFile,
  listFiles,
  loadFile,
  loadRecovery,
  updateFile,
  writeRecovery,
  type RecoveryCopy,
  type SavedFile,
} from './savedFiles';
import { getSharedAudioContext } from './audioContext';
import { CymalLogo } from './components/CymalLogo';
import { TutorialCards } from './components/TutorialCards';
import { TrackPicker } from './components/TrackPicker';
import { OpenFileDialog } from './components/OpenFileDialog';
import { flashRange, hoverRange, voiceHighlight } from './editor/voiceHighlight';
import { patternEditor } from '@cymal/pattern-editor';
import {
  activeColors,
  busyStyle,
  CollapseButton,
  EditorPanel,
  ExportDrawer,
  ExportIcon,
  ghostButtonStyle,
  ghostIconButtonStyle,
  iconBox,
  OpenIcon,
  PanelHeader,
  PHONE_BAR_H,
  PlayButton,
  BarProgressStrip,
  PROGRESS_STRIP_H,
  TweaksButton,
  usePanelDrawers,
  usePatternEditorView,
  useUiToggle,
  SongTweaks,
  primaryButtonStyle,
  SaveIconButton,
  UnsavedMark,
  UpdateIcon,
  useAppDialog,
  useIsMobile,
  useMediaQuery,
  useTimedStatus,
  useVisualViewport,
  VolumeBars,
  type SongTweakValues,
  type PanelTheme,
} from '@cymal/pattern-editor/panel';
import type { CompiledFxLive } from '@cymal/pixi-effect';
import { compileCodeVisual } from './scenes/codeVisual';
import { StagePostEffects } from './scenes/StagePostEffects';
import { golfOverlay } from './scenes/golfOverlay';
import { VisualPlaygroundCodeOverlay, VisualPlaygroundScene } from './scenes/VisualPlaygroundScene';
import { composeRecipe, normalizePicks, recipeBpm, type RecipePicks } from './recipes';
import { CYMAL_SAMPLE_MAPS, CYMAL_SOUNDS } from './sampleMaps';
import { TUTORIAL_DEFAULT_PICKS, TUTORIAL_RECIPE } from './tutorialRecipe';
import { STARTER_TRACKS } from './starterTracks';
import { isTutorialDone, markTutorialDone, resetTutorial, takeHudHintIntro } from './tutorial';
import { VISUAL_PRESETS, type VisualPresetId } from './types';
import { renderVideo, VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from './videoExport';

function ExportAppBridge({ onReady }: { onReady: (app: PixiApp) => void }) {
  const { app, isInitialised } = useApplication();
  useEffect(() => {
    if (isInitialised && app?.renderer) onReady(app);
  }, [app, isInitialised, onReady]);
  return null;
}

/** Keeps the Pixi canvas sized to its host element (the plugin only listens to window resize). */
function StageResizeBridge({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const { app, isInitialised } = useApplication();
  useEffect(() => {
    const el = target.current;
    if (!isInitialised || !app?.renderer || !el) return;
    const ro = new ResizeObserver(() => app.resize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [app, isInitialised, target]);
  return null;
}

/** Mobile top bar / sheet header height, excluding safe-area insets. */
const MOBILE_BAR_H = 48;
/** Phones: the sheet's height, the same in the tutorial and in code mode (the tutorial's rows share it). */
const MOBILE_SHEET_DEFAULT_H = '50dvh';

/** Editor extensions for code mode (editable) or tutorial mode (read-only). */
function editableExtensions(editable: boolean) {
  return [EditorView.editable.of(editable), EditorState.readOnly.of(!editable)];
}

function shortTrackTitle(title: string): string {
  return title.replace(/\s*\(\d+\s*BPM\)\s*$/i, '');
}

/** "TUTORIAL MODE", centred in the editor's header bar (which must be `position: relative`). */
const TUTORIAL_LABEL_STYLE: React.CSSProperties = {
  position: 'absolute',
  left: '50%',
  transform: 'translateX(-50%)',
  color: '#c4c7d0',
  fontWeight: 700,
  letterSpacing: 0.8,
  whiteSpace: 'nowrap',
  pointerEvents: 'none',
};

interface PlaygroundViewProps {
  onBackHome: () => void;
}

export function PlaygroundView({ onBackHome }: PlaygroundViewProps) {
  // The page's one AudioContext: the engine plays on it, and the exports boot Superdough on it too, so Play
  // still works when an export comes first
  const audioContext = getSharedAudioContext();
  const engine: IAudioEngine = useMemo(
    () =>
      createAudioEngine({
        sampleMaps: CYMAL_SAMPLE_MAPS,
        context: audioContext,
      }),
    [audioContext],
  );

  // Unsaved edits to one of the user's files left behind last time (tab discarded, crash, or left
  // without saving): reopen that file with them
  const [initialRecovery] = useState<{ recovery: RecoveryCopy; file: SavedFile } | null>(() => {
    const recovery = loadRecovery();
    const file = recovery ? loadFile(recovery.fileId) : null;
    return recovery && file && STARTER_TRACKS.some((t) => t.id === file.starterId) ? { recovery, file } : null;
  });
  // What to load into the editor: a read-only starter, or one of the user's files. The nonce makes
  // a repeated request (e.g. back to a file's own starter) load again.
  const [loadRequest, setLoadRequest] = useState<{ starterId: string; fileId: string | null; nonce: number }>(() => ({
    starterId: initialRecovery?.file.starterId ?? STARTER_TRACKS[0]!.id,
    fileId: initialRecovery?.file.id ?? null,
    nonce: 0,
  }));
  /** The starter being edited, or the one the open file was created from. */
  const trackId = loadRequest.starterId;
  /** The tutorial's options: one pick per voice, each fitting a genre. */
  const recipe = TUTORIAL_RECIPE;
  const recipeRef = useRef(recipe);
  /** Tutorial mode (first visit only): the code is generated from one picked option per
   * voice and can't be typed in. Code mode: the editor is free to edit. */
  const [mode, setModeState] = useState<'tutorial' | 'code'>('tutorial');
  const modeRef = useRef(mode);
  const setMode = useCallback((next: 'tutorial' | 'code') => {
    modeRef.current = next;
    setModeState(next);
  }, []);
  /** Tutorial mode: the option picked for each voice. */
  const [picks, setPicksState] = useState<RecipePicks>({});
  /** Phones, tutorial mode: the generated code is shown in place of the cards. */
  const [peekCode, setPeekCode] = useState(false);
  /** Phones: the user has viewed the code and come back once, so "Let's Code" is offered. */
  const [backFromCode, setBackFromCode] = useState(false);
  /** Desktop: the user has changed at least one tutorial option, so "Let's Code" is unlocked. */
  const [tutorialPicked, setTutorialPicked] = useState(false);
  const picksRef = useRef<RecipePicks>({});
  /** Desktop, tutorial mode: the voice whose row is hovered, whose lines are tinted. */
  const hoveredVoiceRef = useRef<string | null>(null);
  const setPicks = useCallback((next: RecipePicks) => {
    picksRef.current = next;
    setPicksState(next);
  }, []);
  /** The user's file being edited; null while editing a starter. */
  const [currentFile, setCurrentFile] = useState<SavedFile | null>(initialRecovery?.file ?? null);
  const [visualPreset, setVisualPreset] = useState<VisualPresetId>(STARTER_TRACKS[0]!.defaultVisual);
  // Keep the active preset rendered until the HTML fade curtain finishes hiding it on switch to 'none'
  const [renderedPreset, setRenderedPreset] = useState<VisualPresetId>(STARTER_TRACKS[0]!.defaultVisual);
  useEffect(() => {
    if (visualPreset !== 'none') setRenderedPreset(visualPreset);
  }, [visualPreset]);
  // The code the engine is playing. Music and visuals are one snippet: when it makes a visual with
  // `.out()`, the stage shows that instead of the Visual preset.
  const [appliedCode, setAppliedCode] = useState('');
  const codeVisual = useMemo(() => compileCodeVisual(appliedCode), [appliedCode]);
  /** The playing code's length in bars, and the tempo it sets itself (setcps / setcpm), if any. */
  const timing = useMemo(() => {
    try {
      const { bars, cps } = queryOfflineHaps(appliedCode, 120);
      return { bars: Math.max(1, bars), cps: /\bsetcp[sm]\s*\(/.test(appliedCode) ? cps : null };
    } catch {
      return { bars: 1, cps: null };
    }
  }, [appliedCode]);
  // While an edit breaks the visual, keep showing the last one that compiled (one editor, so any earlier code),
  // instead of dropping back to the preset on every typo; the error still shows.
  const lastGoodVisualRef = useRef<{ key: string; live: CompiledFxLive } | null>(null);
  const visualKey = '';
  const shownVisual = useMemo(() => {
    if (codeVisual.live) {
      lastGoodVisualRef.current = { key: visualKey, live: codeVisual.live };
      return codeVisual.live;
    }
    const last = lastGoodVisualRef.current;
    return codeVisual.error && last && last.key === visualKey ? last.live : null;
  }, [codeVisual, visualKey]);
  const codeHasVisual = shownVisual !== null;
  // The golfed-code overlay is hidden by default; press 'v' outside text inputs to toggle
  const [showOverlay, setShowOverlay] = useState(false);
  const [playing, setPlaying] = useState(false);
  // The progress line follows the music while it plays (the engine's bar position, wrapped to the code's length)
  useEffect(() => {
    if (!playing) return;
    const sync = () => {
      const bars = timing.bars;
      const cycle = engine.getFeatures(0).cycle;
      const next = ((cycle % bars) + bars) % bars;
      setPosition((prev) => (Math.abs(prev - next) < 0.01 ? prev : next));
    };
    sync();
    const timer = window.setInterval(sync, 66);
    return () => window.clearInterval(timer);
  }, [playing, engine, timing.bars]);
  const [bpm, setBpm] = useState(STARTER_TRACKS[0]!.bpm);
  const [masterGain, setMasterGain] = useState(0.8);
  const [status, showStatus] = useTimedStatus();
  // Editor text differs from the open file's saved code (or from the starter's code)
  const [dirty, setDirtyState] = useState(false);
  const dirtyRef = useRef(false);
  const setDirty = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirtyState(next);
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'wav' | 'video' | null>(null);
  /** The open drawer: Export, or the tweaks (tempo, LPF, reverb, delay: live only, never saved; a track's load resets them). */
  const drawers = usePanelDrawers<'tweaks' | 'export'>();
  const exportMenuOpen = drawers.open === 'export';
  const tweaksOpen = drawers.open === 'tweaks';
  const [fx, setFx] = useState(DEFAULT_FX);
  /** The loaded track's tempo: double-click the tempo to go back to it. */
  const [songBpm, setSongBpm] = useState(STARTER_TRACKS[0]!.bpm);
  /** Where the music is, in bars, and how long the playing code is (its arrange() length, or one loop). */
  const [position, setPosition] = useState(0);
  const [openDialog, setOpenDialog] = useState(false);
  /** Cymal's own confirm / prompt dialogs (not the browser's, which can be suppressed). */
  const appDialog = useAppDialog(THEME);
  const { confirm: askConfirm, prompt: askPrompt } = appDialog;
  /** Bumped when files are saved or deleted, so the desktop file list re-reads storage. */
  const [filesVersion, setFilesVersion] = useState(0);
  const [videoRun, setVideoRun] = useState<{ engine: ReplayEngine } | null>(null);

  const isMobile = useIsMobile();
  // Very narrow phones (e.g. 320px): shorten the track title so the sheet header still fits
  const isNarrow = useMediaQuery('(max-width: 359px)');
  const viewport = useVisualViewport();
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  const [editorFocused, setEditorFocused] = useState(false);
  // Double-click (mouse) / double-tap (touch) on the stage hides every HUD element for clean captures
  /** The last status message, kept while its toast fades out. */
  /** Once ever: "Double tap to toggle UI" after the tutorial, or on the first visit after it. */
  const [introHint, setIntroHint] = useState(false);
  const showIntroHint = useCallback(() => {
    if (!takeHudHintIntro()) return;
    setIntroHint(true);
    setTimeout(() => setIntroHint(false), 3000);
  }, []);
  /** The toast's text, kept while it fades out. */
  const lastToastRef = useRef<string | null>(null);
  // Typing in the editor on a touch device (keyboard expected to be up)
  const editing = isMobile && editorFocused;
  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const editableCompartment = useRef(new Compartment());
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;

  const codeRef = useRef(STARTER_TRACKS[0]!.code);
  /** What the editor text is compared with to decide if there are unsaved changes. */
  const savedCodeRef = useRef(STARTER_TRACKS[0]!.code);
  const saveRef = useRef<() => void>(() => {});
  const loadRequestRef = useRef(loadRequest);
  loadRequestRef.current = loadRequest;
  const currentFileRef = useRef(currentFile);
  currentFileRef.current = currentFile;
  /** Recovery copy still to be applied when its file loads; dropped once the user moves on. */
  const pendingRecoveryRef = useRef<RecoveryCopy | null>(initialRecovery?.recovery ?? null);
  const recoveryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorViewRef = usePatternEditorView({
    host: editorHostRef,
    initialCode: codeRef.current,
    wrap: isMobile,
    extensions: () => [
      voiceHighlight,
      patternEditor({
        touch: window.matchMedia?.('(pointer: coarse)').matches ?? false,
        // only what Strudel's evaluator implements is offered and explained
        vocabulary: strudelRuntime.vocabulary,
        // allowlist derived from Cymal's actual loaded sample maps + synths (no tidal-drum-machines / Dirt-Samples)
        sounds: CYMAL_SOUNDS,
        banks: [],
        extraDocs: {
          banks: {
            '808': { sig: '808', text: 'Cymal built-in 808 drum kit (MIT).' },
          },
        },
      }),
      editableCompartment.current.of(editableExtensions(modeRef.current === 'code')),
    ],
    onChange: (code) => {
      codeRef.current = code;
      const isDirty = code !== savedCodeRef.current;
      setDirty(isDirty);
      // Keep a recovery copy of unsaved edits to a file (debounced; starters are not backed up);
      // drop it once they match the saved code
      clearTimeout(recoveryTimerRef.current);
      const file = currentFileRef.current;
      if (isDirty && file) {
        const fileId = file.id;
        recoveryTimerRef.current = setTimeout(() => writeRecovery(fileId, codeRef.current), 400);
      } else if (!isDirty) {
        clearRecovery();
      }
    },
    onFocusChange: setEditorFocused,
    onUpdate: () => void updateCode(),
    onSave: () => saveRef.current(),
  });
  // Double click (mouse) / double tap (touch) on the stage, or Esc, hides the UI for a clean view; hiding blurs the
  // editor (closing a phone's keyboard) and closes the drawers
  const ui = useUiToggle({
    onHide: () => {
      editorViewRef.current?.contentDOM.blur();
      drawers.close();
    },
  });
  const hudHidden = ui.hidden;
  const exportAppResolveRef = useRef<((app: PixiApp) => void) | null>(null);
  const exportAppRejectRef = useRef<((err: Error) => void) | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      exportAppRejectRef.current?.(new Error('Export cancelled'));
      exportAppResolveRef.current = null;
      exportAppRejectRef.current = null;
      engine.destroy();
    };
  }, [engine]);

  // 'v' key toggles the Pixi-rendered golfed-code overlay when not typing in a text input/editor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'v' && e.code !== 'KeyV') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('.cm-editor') ||
          (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'))
      ) {
        return;
      }
      e.preventDefault();
      setShowOverlay((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load the requested starter or file
  useEffect(() => {
    const track = STARTER_TRACKS.find((t) => t.id === loadRequest.starterId) ?? STARTER_TRACKS[0]!;
    const file = loadRequest.fileId ? loadFile(loadRequest.fileId) : null;
    const savedCode = file?.code ?? track.code;
    // Until the tutorial is finished, the first visit opens in tutorial mode (files always open as code)
    const tutorial = !file && !isTutorialDone();
    const tutorialPicks = normalizePicks(TUTORIAL_RECIPE, TUTORIAL_DEFAULT_PICKS);
    // Unsaved edits recovered from last time win, still marked unsaved. (Not consumed here: under
    // StrictMode this effect runs twice; the ref is cleared when the user saves or moves on.)
    const recovery = file && pendingRecoveryRef.current?.fileId === file.id ? pendingRecoveryRef.current : null;
    const code = tutorial
      ? composeRecipe(TUTORIAL_RECIPE, tutorialPicks).code
      : recovery && recovery.code !== savedCode
        ? recovery.code
        : savedCode;
    const loadBpm = tutorial ? recipeBpm(TUTORIAL_RECIPE, tutorialPicks) : track.bpm;
    codeRef.current = code;
    savedCodeRef.current = savedCode;
    setDirty(code !== savedCode);
    setPicks(tutorial ? tutorialPicks : {});
    setMode(tutorial ? 'tutorial' : 'code');
    setPeekCode(false);
    setBpm(loadBpm);
    setSongBpm(loadBpm);
    setFx(DEFAULT_FX);
    setPosition(0);
    setError(null);
    if (!tutorial && code !== savedCode) {
      showStatus('Recovered unsaved changes', 4000);
    }
    if (editorViewRef.current) {
      const view = editorViewRef.current;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code },
      });
      hoveredVoiceRef.current = null;
      hoverRange(view, null);
    }
    engine
      .load({ bpm: loadBpm, code, masterGain })
      .then(() => {
        if (mountedRef.current) setAppliedCode(code);
      })
      .catch((err) => {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }, [engine, loadRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateCode = useCallback(async () => {
    const nextCode = editorViewRef.current?.state.doc.toString() ?? codeRef.current;
    codeRef.current = nextCode;
    try {
      await engine.updateCode(nextCode);
      setAppliedCode(nextCode);
      setBpm(engine.getRtpc('bpm'));
      setError(null);
      showStatus('Updated', 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [engine]);

  // Save: a starter is never overwritten, so saving one asks for a name and creates a new file
  // (which is then what the editor is on); saving a file overwrites it. Like Audiovisual, the code
  // is applied first and a pattern that does not evaluate is not saved.
  const handleSave = useCallback(async () => {
    const file = currentFileRef.current;
    let newName: string | null = null;
    if (!file) {
      newName = await askPrompt({
        title: 'Save as a new file',
        message: 'Starters stay as they are; your version is saved in this browser.',
        placeholder: 'Name',
      });
      if (!newName) return;
    }
    const nextCode = editorViewRef.current?.state.doc.toString() ?? codeRef.current;
    codeRef.current = nextCode;
    try {
      await engine.updateCode(nextCode);
      setAppliedCode(nextCode);
      setBpm(engine.getRtpc('bpm'));
    } catch (err) {
      setError(`Fix syntax before saving: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    let saved: SavedFile;
    try {
      saved = file ? updateFile(file, nextCode) : createFile(newName!, nextCode, loadRequestRef.current.starterId);
    } catch (err) {
      setError(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
    currentFileRef.current = saved;
    setCurrentFile(saved);
    setFilesVersion((v) => v + 1);
    savedCodeRef.current = nextCode;
    pendingRecoveryRef.current = null;
    const current = editorViewRef.current?.state.doc.toString() ?? nextCode;
    setDirty(current !== nextCode);
    // Nothing left to recover unless the user kept typing while the code was being applied
    clearTimeout(recoveryTimerRef.current);
    if (current === nextCode) clearRecovery();
    else writeRecovery(saved.id, current);
    setError(null);
    const message = file ? `Saved “${saved.name}”` : `Saved as “${saved.name}”`;
    showStatus(message, 2000);
  }, [engine, setDirty, askPrompt]);
  saveRef.current = () => void handleSave();

  /** Whether unsaved edits may be dropped to load something else (asks when there are any). */
  const confirmDiscard = useCallback(
    async (what: string, verb = 'open') => {
      if (!dirtyRef.current) return true;
      const request = loadRequestRef.current;
      const name =
        currentFileRef.current?.name ??
        shortTrackTitle(STARTER_TRACKS.find((t) => t.id === request.starterId)?.title ?? '');
      return askConfirm({
        title: 'Discard unsaved changes?',
        message: `You have unsaved changes to ${name || 'this file'}. Discard them and ${verb} ${what}?`,
        confirm: 'Discard',
        danger: true,
      });
    },
    [askConfirm],
  );

  /**
   * Switch starter (dice or track select). Loading one replaces the editor text, so unsaved edits
   * need a confirmation first; cancelling leaves everything as it was.
   */
  const requestTrack = useCallback(async (nextStarterId: string) => {
    if (!currentFileRef.current && nextStarterId === loadRequestRef.current.starterId) return;
    const to = STARTER_TRACKS.find((t) => t.id === nextStarterId);
    if (!(await confirmDiscard(shortTrackTitle(to?.title ?? 'another track')))) return;
    const request = loadRequestRef.current;
    clearTimeout(recoveryTimerRef.current);
    clearRecovery();
    pendingRecoveryRef.current = null;
    currentFileRef.current = null;
    setCurrentFile(null);
    setLoadRequest({ starterId: nextStarterId, fileId: null, nonce: request.nonce + 1 });
  }, [confirmDiscard]);

  /**
   * Back to the tutorial (top bar, once it is finished): forgets that it was finished and opens it
   * again, from its first picks. Unsaved edits need a confirmation first, as for a track switch.
   */
  const restartTutorial = useCallback(async () => {
    if (!(await confirmDiscard('the tutorial', 'go back to'))) return;
    const request = loadRequestRef.current;
    resetTutorial();
    clearTimeout(recoveryTimerRef.current);
    clearRecovery();
    pendingRecoveryRef.current = null;
    currentFileRef.current = null;
    setCurrentFile(null);
    setTutorialPicked(false);
    setBackFromCode(false);
    setLoadRequest({ starterId: request.starterId, fileId: null, nonce: request.nonce + 1 });
  }, [confirmDiscard]);

  /** Open one of the user's files (Open dialog, or the desktop track select). */
  const requestFile = useCallback(
    async (file: SavedFile, { asked = false } = {}) => {
      if (currentFileRef.current?.id === file.id && !dirtyRef.current) return;
      if (!asked && !(await confirmDiscard(`“${file.name}”`))) return;
      clearTimeout(recoveryTimerRef.current);
      clearRecovery();
      pendingRecoveryRef.current = null;
      currentFileRef.current = file;
      setCurrentFile(file);
      const starterId = STARTER_TRACKS.some((t) => t.id === file.starterId) ? file.starterId : STARTER_TRACKS[0]!.id;
      setLoadRequest({ starterId, fileId: file.id, nonce: loadRequestRef.current.nonce + 1 });
    },
    [confirmDiscard],
  );

  /** Open dialog, "From your computer": the file becomes a new saved file and is opened. */
  const importFile = useCallback(
    async (name: string, code: string) => {
      if (!(await confirmDiscard(`“${name}”`))) return;
      let file: SavedFile;
      try {
        file = createFile(name, code, loadRequestRef.current.starterId);
      } catch (err) {
        setError(`Open failed: ${err instanceof Error ? err.message : String(err)}`);
        return;
      }
      setFilesVersion((v) => v + 1);
      setOpenDialog(false);
      void requestFile(file, { asked: true });
    },
    [confirmDiscard, requestFile],
  );

  /** A file was deleted in the Open dialog. If it was open, its code stays in the editor, unsaved. */
  const fileDeleted = useCallback(
    (id: string) => {
      setFilesVersion((v) => v + 1);
      if (currentFileRef.current?.id !== id) return;
      currentFileRef.current = null;
      setCurrentFile(null);
      savedCodeRef.current = STARTER_TRACKS.find((t) => t.id === loadRequestRef.current.starterId)?.code ?? '';
      setDirty((editorViewRef.current?.state.doc.toString() ?? codeRef.current) !== savedCodeRef.current);
    },
    [setDirty],
  );

  /** Dice: a random starter, other than the one being edited. */
  const pickRandomStarter = useCallback(() => {
    const pool = STARTER_TRACKS.filter((t) => currentFileRef.current || t.id !== loadRequestRef.current.starterId);
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (next) void requestTrack(next.id);
  }, [requestTrack]);

  // Leaving the page (reload, close, back to the landing page) with unsaved edits: ask first.
  // iOS Safari never shows this prompt; the recovery copy covers it there.
  // (Not during the tutorial: its picks are quick to redo, and there is no Save there.)
  useEffect(() => {
    if (!dirty || mode === 'tutorial') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, mode]);

  // Write the recovery copy right away when the page is hidden: mobile browsers may discard a
  // background tab without any further event
  useEffect(() => {
    const flush = () => {
      const file = currentFileRef.current;
      // Only the user's files are backed up; starters are not
      if (!dirtyRef.current || !file) return;
      clearTimeout(recoveryTimerRef.current);
      writeRecovery(file.id, codeRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, []);

  /** Download the editor text as a file (Export menu). */
  const handleExportCode = useCallback(() => {
    drawers.close();
    const code = editorViewRef.current?.state.doc.toString() ?? codeRef.current;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const a = document.createElement('a');
    a.href = url;
    // Keep the file's own name (any script); only replace characters file systems reject
    const base = (currentFile?.name ?? trackId).replace(/[\\/:*?"<>|]+/g, '-').trim() || trackId;
    const filename = `${base}.js`;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showStatus(`Downloaded ${filename}`, 2000);
  }, [currentFile, trackId]);

  const togglePlay = useCallback(async () => {
    if (playing) {
      engine.pause();
      setPlaying(false);
    } else {
      try {
        setError(null);
        await engine.play();
        setPlaying(engine.isPlaying());
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  }, [engine, playing]);

  const handleGainChange = useCallback(
    (next: number) => {
      setMasterGain(next);
      engine.setRtpc('masterGain', next);
    },
    [engine],
  );

  const handleExportAudioOnly = useCallback(async () => {
    if (exporting) return;
    drawers.close();
    setExporting('wav');
    setError(null);
    try {
      const blob = await renderPatternToWav({
        code: codeRef.current,
        bpm,
        rtpc: { masterGain },
        sampleMaps: CYMAL_SAMPLE_MAPS,
        context: audioContext,
        onProgress: (label) => showStatus(label),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${trackId}.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showStatus('Exported WAV', 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      showStatus(null);
    } finally {
      setExporting(null);
    }
  }, [audioContext, bpm, exporting, masterGain, trackId]);

  const handleExportFull = useCallback(async () => {
    if (exporting) return;
    drawers.close();
    setExporting('video');
    setError(null);
    let replay: ReplayEngine | null = null;
    try {
      const code = codeRef.current;
      const queried = queryOfflineHaps(code, bpm);
      const pcm = await renderPatternToPcm({
        code,
        bpm,
        bars: queried.bars,
        rtpc: { masterGain },
        sampleMaps: CYMAL_SAMPLE_MAPS,
        context: audioContext,
        onProgress: (label) => {
          if (mountedRef.current) showStatus(label);
        },
      });
      if (!mountedRef.current) return;
      const durationSec = pcm.totalFrames / pcm.sampleRate;
      replay = new ReplayEngine({
        channels: [pcm.left, pcm.right],
        sampleRate: pcm.sampleRate,
        haps: queried.haps,
        cps: pcm.cps,
        code,
      });

      const appPromise = new Promise<PixiApp>((resolve, reject) => {
        exportAppResolveRef.current = resolve;
        exportAppRejectRef.current = reject;
      });
      setVideoRun({ engine: replay });
      const exportApp = await appPromise;
      if (!mountedRef.current) return;

      // Allow React effects to attach PostStack & compile active preset
      await new Promise((r) => setTimeout(r, 60));
      if (!mountedRef.current) return;

      const { blob, bytes } = await renderVideo({
        app: exportApp,
        engine: replay,
        durationSec,
        audio: { left: pcm.left, right: pcm.right, sampleRate: pcm.sampleRate },
        fps: VIDEO_FPS,
        width: VIDEO_WIDTH,
        height: VIDEO_HEIGHT,
        onProgress: (label) => {
          if (mountedRef.current) showStatus(label);
        },
      });
      if (!mountedRef.current) return;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${trackId}.mp4`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      const mb = (bytes / (1024 * 1024)).toFixed(1);
      showStatus(`Exported MP4 (${mb} MB)`, 3000);
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
        showStatus(null);
      }
    } finally {
      replay?.destroy();
      exportAppResolveRef.current = null;
      exportAppRejectRef.current = null;
      if (mountedRef.current) {
        setVideoRun(null);
        setExporting(null);
      }
    }
  }, [audioContext, bpm, exporting, masterGain, trackId]);

  const handleExportAppReady = useCallback((app: PixiApp) => {
    exportAppResolveRef.current?.(app);
    exportAppResolveRef.current = null;
    exportAppRejectRef.current = null;
  }, []);

  // An easter egg: the overlay shows the playing snippet, music and visual, golfed (as short as it gets).
  const overlayCode = useMemo(() => (showOverlay ? golfOverlay(appliedCode) : null), [showOverlay, appliedCode]);

  // On desktop the editor floats over the stage's right side: the overlay wraps its lines left of it
  const [overlayWidth, setOverlayWidth] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!showOverlay) return;
    const measure = () => {
      const stage = stageHostRef.current?.getBoundingClientRect();
      const editor = editorHostRef.current?.getBoundingClientRect();
      const beside = stage && editor && !isMobileRef.current && !hudHidden && editor.width > 0 && editor.left > stage.left;
      setOverlayWidth(beside ? editor.left - stage.left - 16 : undefined);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [showOverlay, hudHidden, isMobile]);

  // A visual in the code that does not compile is an error like a music one (the music still plays).
  useEffect(() => {
    if (codeVisual.error) setError(codeVisual.error);
  }, [codeVisual]);


  /** Put new code in the editor and the engine (applied right away, playing or not). */
  const applyGeneratedCode = useCallback(
    (change: { from: number; to: number; insert: string }) => {
      const view = editorViewRef.current;
      if (!view) return '';
      view.dispatch({ changes: change });
      const next = view.state.doc.toString();
      codeRef.current = next;
      engine
        .updateCode(next)
        .then(() => {
          setAppliedCode(next);
          setBpm(engine.getRtpc('bpm'));
          setError(null);
        })
        .catch((err) => setError(err instanceof Error ? err.message : String(err)));
      return next;
    },
    [engine],
  );

  /** Tutorial option picked: rewrite that voice's lines, flash them, and apply the new code. */
  const handlePick = useCallback(
    (voiceId: string, optionId: string) => {
      const view = editorViewRef.current;
      const currentRecipe = recipeRef.current;
      const voice = currentRecipe?.voices.find((v) => v.id === voiceId);
      const option = voice?.options.find((o) => o.id === optionId);
      if (!view || !currentRecipe || !voice || !option || modeRef.current !== 'tutorial') return;
      const prev = picksRef.current;
      if (prev[voiceId] === optionId) return;
      const next = { ...prev, [voiceId]: optionId };
      const after = composeRecipe(currentRecipe, next);
      const doc = view.state.doc.toString();
      // Rewrite only what changed (the voice's lines, and the tempo line when the beat's genre sets
      // a new tempo), so the rest of the code doesn't jump
      let start = 0;
      while (start < doc.length && start < after.code.length && doc[start] === after.code[start]) start++;
      let end = 0;
      while (
        end < doc.length - start &&
        end < after.code.length - start &&
        doc[doc.length - 1 - end] === after.code[after.code.length - 1 - end]
      )
        end++;
      applyGeneratedCode({
        from: start,
        to: doc.length - end,
        insert: after.code.slice(start, after.code.length - end),
      });
      setPicks(next);
      setTutorialPicked(true);
      flashRange(view, after.ranges[voiceId]!);
      // The tint is set from the new code, not carried through the edit: when the tempo changes too,
      // the edit starts at the first line and carrying the old range would squeeze it to one line.
      // The voice just picked keeps it (its row, or its option list, is where the pointer is).
      if (hoveredVoiceRef.current !== null) {
        hoveredVoiceRef.current = voiceId;
        hoverRange(view, after.ranges[voiceId]!);
      }
      const wasLabel = voice.options.find((o) => o.id === prev[voiceId])?.label ?? '';
      const bpmBefore = recipeBpm(currentRecipe, prev);
      const bpmAfter = recipeBpm(currentRecipe, next);
      const message =
        `${voice.label}: ${wasLabel} → ${option.label}` +
        (bpmAfter !== bpmBefore ? ` · ${bpmBefore} → ${bpmAfter} BPM` : '');
      showStatus(message, 2500);
    },
    [applyGeneratedCode, setPicks],
  );

  const handleHoverVoice = useCallback((voiceId: string | null) => {
    const view = editorViewRef.current;
    const currentRecipe = recipeRef.current;
    if (!view || voiceId === hoveredVoiceRef.current) return;
    hoveredVoiceRef.current = voiceId;
    hoverRange(
      view,
      voiceId && modeRef.current === 'tutorial'
        ? (composeRecipe(currentRecipe, picksRef.current).ranges[voiceId] ?? null)
        : null,
    );
  }, []);

  /** Finish the tutorial: the code becomes editable, and the tutorial is not shown again. */
  const finishTutorial = useCallback(() => {
    markTutorialDone();
    hoveredVoiceRef.current = null;
    if (editorViewRef.current) hoverRange(editorViewRef.current, null);
    setPeekCode(false);
    setMode('code');
    showStatus('Tutorial finished: the code is yours to edit', 3000);
    // Then, once that message is gone, how to hide the UI
    setTimeout(showIntroHint, 3400);
  }, [setMode, showIntroHint]);

  // Visits after the tutorial: the hint once, shortly after the page opens
  useEffect(() => {
    if (!isTutorialDone()) return;
    const t = setTimeout(showIntroHint, 1200);
    return () => clearTimeout(t);
  }, [showIntroHint]);

  // Tutorial mode: the code is read-only
  useEffect(() => {
    editorViewRef.current?.dispatch({
      effects: editableCompartment.current.reconfigure(editableExtensions(mode === 'code')),
    });
  }, [mode]);

  const blurEditor = useCallback(() => {
    editorViewRef.current?.contentDOM.blur();
  }, []);

  // Android's back gesture closes the keyboard without blurring the editor, which would leave the
  // top bar hidden: when the keyboard goes away, drop the focus too
  const keyboardUp = isMobile && (viewport.keyboardInset > 0 || viewport.keyboardResized);
  const keyboardWasUpRef = useRef(false);
  useEffect(() => {
    if (keyboardWasUpRef.current && !keyboardUp) blurEditor();
    keyboardWasUpRef.current = keyboardUp;
  }, [keyboardUp, blurEditor]);

  const playButton = <PlayButton playing={playing} onClick={() => void togglePlay()} size={isMobile ? 34 : 32} />;

  /** Name shown for what is in the editor: the open file, or the starter. */
  const currentTitle = currentFile?.name ?? shortTrackTitle(STARTER_TRACKS.find((t) => t.id === trackId)?.title ?? '');

  const tutorialMode = mode === 'tutorial';
  // The user's files for the desktop select; the open one is listed even if storage refused to list it
  const savedFiles = useMemo(() => {
    const files = listFiles();
    return currentFile && !files.some((f) => f.id === currentFile.id) ? [currentFile, ...files] : files;
  }, [currentFile, filesVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const trackSelect = isMobile ? (
    <TrackPicker titleWidth={isNarrow ? 56 : 96} title={currentTitle} onRandom={pickRandomStarter} />
  ) : (
    <select
      aria-label="Track"
      value={currentFile ? `file:${currentFile.id}` : trackId}
      onChange={(e) => {
        // If the switch is cancelled, React puts the value back
        const value = e.target.value;
        if (value.startsWith('file:')) {
          const file = savedFiles.find((f) => `file:${f.id}` === value);
          if (file) void requestFile(file);
        } else void requestTrack(value);
        e.currentTarget.blur();
      }}
      style={selectStyle}
    >
      <optgroup label="Starters">
        {STARTER_TRACKS.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </optgroup>
      {savedFiles.length > 0 && (
        <optgroup label="My files">
          {savedFiles.map((f) => (
            <option key={f.id} value={`file:${f.id}`}>
              {f.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );

  const visualSelect = isMobile ? (
    <CompactSelect
      ariaLabel="Visual"
      value={visualPreset}
      options={VISUAL_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
      onChange={setVisualPreset}
      style={{ flex: '0 1 auto' }}
    />
  ) : (
    <select
      aria-label="Visual"
      value={visualPreset}
      onChange={(e) => {
        setVisualPreset(e.target.value as VisualPresetId);
        e.currentTarget.blur();
      }}
      style={selectStyle}
    >
      {VISUAL_PRESETS.map((p) => (
        <option key={p.id} value={p.id}>
          {p.label}
        </option>
      ))}
    </select>
  );

  const githubLink = (
    <a
      href={import.meta.env.VITE_SOURCE_URL?.trim() || 'https://github.com/painfulexistence/cymal'}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="View source on GitHub"
      title="View source on GitHub"
      style={{
        flexShrink: 0,
        color: '#c4c7d0',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: isMobile ? 6 : '4px 8px',
        borderRadius: 6,
        fontSize: 12,
        textDecoration: 'none',
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.05 11.05 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.4-5.25 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
      </svg>
      {!isMobile && <span>GitHub</span>}
    </a>
  );

  // Once the tutorial is finished: back to it, next to the GitHub link
  const tutorialButton = !tutorialMode && (
    <button
      type="button"
      onClick={restartTutorial}
      aria-label="Back to the tutorial"
      title="Back to the tutorial"
      style={{
        flexShrink: 0,
        color: '#c4c7d0',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: isMobile ? 6 : '4px 8px',
        borderRadius: 6,
        border: 'none',
        background: 'transparent',
        font: 'inherit',
        fontSize: 12,
        cursor: 'pointer',
      }}
    >
      {/* Puzzle-piece icon (Lucide, ISC) */}
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 1.998c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02Z" />
      </svg>
      {!isMobile && <span>Tutorial</span>}
    </button>
  );

  const mobileTopInset = `calc(${MOBILE_BAR_H}px + env(safe-area-inset-top))`;
  const mobileCollapsedH = `calc(${PHONE_BAR_H + PROGRESS_STRIP_H}px + env(safe-area-inset-bottom))`;

  const keyboardOpen = isMobile && viewport.keyboardInset > 0;
  // Hide the mobile top bar the instant the editor gains focus (before iOS starts panning for the
  // keyboard) and keep it hidden until the keyboard finishes closing and scrollY resets to 0.
  const hideMobileTopBar = editing || keyboardUp;
  const mobileSheetVisibleH = sheetCollapsed
    ? mobileCollapsedH
    : keyboardOpen
      ? // Same height as usual, unless the space left above the keyboard is smaller
        `min(${MOBILE_SHEET_DEFAULT_H}, calc(${viewport.height}px - ${MOBILE_BAR_H}px - env(safe-area-inset-top)))`
      : MOBILE_SHEET_DEFAULT_H;

  const sheetStyle: React.CSSProperties = isMobile
    ? {
        position: 'fixed',
        left: 0,
        right: 0,
        // Keep the sheet anchored at `bottom: 0` and absorb `keyboardInset` via `paddingBottom`
        // rather than lifting `bottom`. On iOS 26 Safari (Liquid Glass), the floating URL pill and
        // keyboard accessory bar are translucent and excluded from `visualViewport.height`, so
        // lifting `bottom` exposes the canvas in the gap between the editor and the keyboard.
        // Extending the sheet background to `bottom: 0` while padding the editor above
        // `keyboardInset` keeps the sheet flush with the keyboard edge without letting code get
        // covered by the floating Safari bars.
        bottom: 0,
        // Folded: as tall as what it shows (the header, plus a drawer or error above it)
        height: sheetCollapsed
          ? 'auto'
          : keyboardOpen
            ? `calc(${mobileSheetVisibleH} + var(--vv-kb-inset, 0px) + var(--vv-offset-top, 0px))`
            : mobileSheetVisibleH,
        // The app root is pinned to the visual viewport (translated by the pan), so the part of the
        // layout viewport hidden under the keyboard is the inset plus the pan
        paddingBottom: keyboardOpen
          ? 'calc(var(--vv-kb-inset, 0px) + var(--vv-offset-top, 0px))'
          : 'env(safe-area-inset-bottom)',
        borderTop: '1px solid rgba(255,255,255,0.14)',
        background: keyboardOpen ? '#282c34' : 'rgba(8, 8, 12, 0.72)',
        boxShadow: '0 -10px 32px rgba(0,0,0,0.5)',
        zIndex: 15,
      }
    : {
        position: 'fixed',
        top: 66,
        right: 14,
        bottom: 14,
        width: 'min(480px, calc(100vw - 28px))',
        borderRadius: 10,
        background: 'transparent',
        border: '1px solid rgba(255,255,255,0.14)',
        boxShadow: '0 14px 44px rgba(0,0,0,0.62)',
        zIndex: 15,
      };

  const toggleExport = () => drawers.toggle('export');
  const handleTweak = (name: keyof SongTweakValues, value: number) => {
    engine.setRtpc(name, value);
    if (name === 'bpm') setBpm(value);
    else setFx((prev) => ({ ...prev, [name]: value }));
  };
  const tweaksButton = !tutorialMode && (
    <TweaksButton open={tweaksOpen} onClick={() => drawers.toggle('tweaks')} compact={isMobile} />
  );

  const msPerBar = 1000 / Math.max(1e-6, timing.cps ?? bpm / 240);
  const progressStrip = (
    <BarProgressStrip
      cycle={position}
      bars={timing.bars}
      msPerBar={msPerBar}
      onSeekCycle={(cycle) => {
        engine.seekCycle(cycle);
        setPosition(cycle);
      }}
      hintAbove={isMobile && sheetCollapsed}
    />
  );

  // Double chevrons: down folds the sheet away, up brings it back (single ones step the tutorial's options)
  const collapseButton = (
    <CollapseButton
      folded={sheetCollapsed}
      onClick={() => {
        // Collapsing while typing also dismisses the keyboard
        if (!sheetCollapsed) blurEditor();
        setSheetCollapsed((v) => !v);
      }}
    />
  );

  const exportOpenStyle = (style: React.CSSProperties) =>
    busyStyle(exportMenuOpen ? { ...style, ...activeColors } : style, exporting !== null);

  // On touch devices, keep the editor (and keyboard) focused when tapping these buttons
  const keepEditorFocus = (e: React.MouseEvent) => {
    if (editing) e.preventDefault();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
        background: '#050507',
        // iOS pans the visual viewport to keep the caret above the keyboard. Counter-translate the
        // whole app by that pan so the stage, top bar and sheet stay put instead of sliding with it.
        // (Also makes this the containing block of the fixed children, so they pan together.)
        transform: isMobile ? 'translate3d(0, var(--vv-offset-top, 0px), 0)' : undefined,
      }}
    >
      {/* Stage host: full window on desktop, the area between top bar and editor sheet on mobile */}
      <div
        ref={stageHostRef}
        {...ui.stageProps}
        onTransitionEnd={() => {
          if (visualPreset === 'none') setRenderedPreset('none');
        }}
        style={{
          ...(hudHidden
            ? { position: 'fixed', inset: 0, overflow: 'hidden' }
            : isMobile
              ? {
                  position: 'fixed',
                  left: 0,
                  right: 0,
                  // Start at top: 0 so the canvas renders behind the translucent top bar and never
                  // exposes a black strip when the top bar slides away on keyboard open.
                  top: 0,
                  bottom: sheetCollapsed ? mobileCollapsedH : MOBILE_SHEET_DEFAULT_H,
                  overflow: 'hidden',
                }
              : { position: 'fixed', inset: 0, overflow: 'hidden' }),
          opacity: visualPreset === 'none' && !codeHasVisual ? 0 : 1,
          transition: 'opacity 260ms ease',
        }}
      >
        <Application
          resizeTo={stageHostRef}
          background="#050507"
          antialias
          resolution={Math.min(window.devicePixelRatio || 1, 2)}
          autoDensity
        >
          <StageResizeBridge target={stageHostRef} />
          <StagePostEffects engine={engine} preset={renderedPreset} codeVisual={shownVisual}>
            <VisualPlaygroundScene />
          </StagePostEffects>
          <VisualPlaygroundCodeOverlay code={overlayCode} maxWidth={overlayWidth} />
        </Application>
      </div>

      {openDialog && (
        <OpenFileDialog
          currentFileId={currentFile?.id ?? null}
          onOpen={(file) => {
            setOpenDialog(false);
            void requestFile(file);
          }}
          onImport={importFile}
          onDeleted={fileDeleted}
          confirm={askConfirm}
          onClose={() => setOpenDialog(false)}
          allowImport={!isMobile}
        />
      )}
      {appDialog.element}
      {/* Offscreen 1080p Stage mounted only during Full MP4 Export */}
      {videoRun && (
        <div
          style={{
            position: 'fixed',
            left: -9999,
            top: -9999,
            width: VIDEO_WIDTH,
            height: VIDEO_HEIGHT,
            pointerEvents: 'none',
          }}
        >
          <Application
            width={VIDEO_WIDTH}
            height={VIDEO_HEIGHT}
            background="#050507"
            antialias
            resolution={1}
            autoStart={false}
          >
            <ExportAppBridge onReady={handleExportAppReady} />
            <StagePostEffects engine={videoRun.engine} preset={visualPreset} codeVisual={shownVisual}>
              <VisualPlaygroundScene />
            </StagePostEffects>
            <VisualPlaygroundCodeOverlay code={overlayCode} />
          </Application>
        </div>
      )}

      {/* HUD: hidden as a whole (but kept mounted so the editor keeps its state) */}
      <div style={{ display: hudHidden ? 'none' : 'contents' }}>
        {/* Top Bar */}
        {isMobile ? (
          <div
            style={{
              position: 'fixed',
              // Hide immediately on editor focus / keyboard open so iOS Safari's keyboard animation
              // never flashes or pans the top bar; fade/slide back smoothly once keyboard closes.
              top: 0,
              opacity: hideMobileTopBar ? 0 : 1,
              transform: hideMobileTopBar ? 'translate3d(0, -100%, 0)' : 'translate3d(0, 0, 0)',
              transition: hideMobileTopBar
                ? 'none'
                : 'opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'transform, opacity',
              pointerEvents: hideMobileTopBar ? 'none' : 'auto',
              left: 0,
              right: 0,
              height: mobileTopInset,
              paddingTop: 'env(safe-area-inset-top)',
              paddingLeft: 'max(12px, env(safe-area-inset-left))',
              paddingRight: 'max(6px, env(safe-area-inset-right))',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: 'rgba(5, 5, 7, 0.8)',
              backdropFilter: 'blur(12px)',
              borderBottom: '1px solid rgba(255,255,255,0.1)',
              zIndex: 20,
              fontSize: 12,
            }}
          >
            <button
              onClick={onBackHome}
              aria-label="Back to Landing Page"
              title="Back to Landing Page"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                flexShrink: 0,
                background: 'transparent',
                border: 'none',
                padding: '6px 2px',
                cursor: 'pointer',
              }}
            >
              <CymalLogo markHeight={18} showWordmark={false} />
            </button>
            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                color: '#c4c7d0',
              }}
            >
              {/* A visual written in the code replaces the preset, so there is nothing to pick */}
              {!codeHasVisual && (
                <>
                  <span style={{ flexShrink: 0 }}>Visual</span>
                  {visualSelect}
                </>
              )}
            </div>
            {tutorialButton}
            {githubLink}
          </div>
        ) : (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              height: 56,
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              alignItems: 'center',
              gap: 12,
              padding: '0 clamp(20px, 4vw, 48px)',
              background: 'rgba(5, 5, 7, 0.8)',
              backdropFilter: 'blur(12px)',
              borderBottom: '1px solid rgba(255,255,255,0.1)',
              zIndex: 20,
              fontSize: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <button
                onClick={onBackHome}
                title="Back to Landing Page"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                }}
              >
                <CymalLogo markHeight={19} fontSize={19} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, justifySelf: 'center' }}>
              {/* The tutorial is about one song's parts, not about picking songs */}
              {!tutorialMode && (
                <label style={labelStyle}>
                  Track
                  {trackSelect}
                </label>
              )}

              {!codeHasVisual && (
                <label style={labelStyle}>
                  Visual
                  {visualSelect}
                </label>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
              {tutorialButton}
              {githubLink}
            </div>
          </div>
        )}

        {/* Persistent Strudel Pattern Editor: right drawer on desktop, bottom sheet on mobile */}
        <EditorPanel
          theme={THEME}
          folded={isMobile && sheetCollapsed}
          style={sheetStyle}
          header={
            isMobile ? (
              <PanelHeader
                compact
                progress={progressStrip}
                left={
                  <>
                    <span onMouseDown={keepEditorFocus} style={{ display: 'inline-flex' }}>
                      {playButton}
                    </span>
                    {tutorialMode ? (
                      // Tutorial: no songs, files or Update. The volume next to Play, as on desktop, and in the
                      // middle the code view; folded, the mode's name (there is no code to view or go back from)
                      <>
                        <span style={{ marginLeft: 4, display: 'inline-flex' }}>
                          <VolumeBars value={masterGain} onChange={handleGainChange} />
                        </span>
                        {sheetCollapsed ? (
                          <span style={TUTORIAL_LABEL_STYLE}>TUTORIAL MODE</span>
                        ) : (
                          <button
                            onClick={() => {
                              if (peekCode) setBackFromCode(true);
                              setPeekCode(!peekCode);
                            }}
                            style={{
                              ...(peekCode ? secondaryOutlineBtnStyle : secondaryBtnStyle),
                              position: 'absolute',
                              left: '50%',
                              transform: 'translateX(-50%)',
                            }}
                          >
                            {peekCode ? 'Back' : 'View code'}
                          </button>
                        )}
                      </>
                    ) : (
                      trackSelect
                    )}
                  </>
                }
                right={
                  tutorialMode ? (
                    collapseButton
                  ) : (
                    <>
                      {tweaksButton}
                      <button onClick={() => setOpenDialog(true)} aria-label="Open" title="Open" style={ghostIconButtonStyle}>
                        <OpenIcon />
                      </button>
                      <SaveIconButton dirty={dirty} onMouseDown={keepEditorFocus} onClick={() => void handleSave()} />
                      <button
                        onClick={toggleExport}
                        disabled={exporting !== null}
                        aria-label={exporting ? 'Exporting' : 'Export'}
                        aria-expanded={exportMenuOpen}
                        title="Export"
                        style={exportOpenStyle(ghostIconButtonStyle)}
                      >
                        <ExportIcon />
                      </button>
                      <button
                        onMouseDown={keepEditorFocus}
                        onClick={() => void updateCode()}
                        aria-label="Update"
                        title="Update"
                        style={{ ...primaryButtonStyle, ...iconBox }}
                      >
                        <UpdateIcon />
                      </button>
                      {collapseButton}
                    </>
                  )
                }
              />
            ) : (
              <PanelHeader
                progress={progressStrip}
                left={
                  <>
                    {playButton}
                    <VolumeBars value={masterGain} onChange={handleGainChange} />
                    {dirty && !tutorialMode && <UnsavedMark />}
                  </>
                }
                right={
                  tutorialMode ? (
                    <span style={TUTORIAL_LABEL_STYLE}>TUTORIAL MODE</span>
                  ) : (
                    // Shortcuts are in the titles: with "● unsaved" and Open, the labels with them overflow the panel
                    <>
                      {tweaksButton}
                      <button onClick={() => void updateCode()} title="Update (Ctrl/Cmd + Enter)" style={primaryButtonStyle}>
                        Update
                      </button>
                      <button
                        onClick={() => {
                          drawers.close();
                          setOpenDialog(true);
                        }}
                        title="Open a file saved in this browser, or one from your computer"
                        style={ghostButtonStyle}
                      >
                        Open
                      </button>
                      <button onClick={() => void handleSave()} title="Save in this browser (Ctrl/Cmd + S)" style={ghostButtonStyle}>
                        Save
                      </button>
                      <button
                        onClick={toggleExport}
                        disabled={exporting !== null}
                        aria-expanded={exportMenuOpen}
                        style={exportOpenStyle(ghostButtonStyle)}
                      >
                        Export
                      </button>
                    </>
                  )
                }
              />
            )
          }
          drawer={
            tweaksOpen && !tutorialMode ? (
              <SongTweaks
                values={{ bpm, ...fx }}
                original={{ bpm: songBpm, ...DEFAULT_FX }}
                onChange={handleTweak}
                codeSetsTempo={timing.cps !== null}
              />
            ) : exportMenuOpen && !tutorialMode ? (
              <ExportDrawer
                choices={EXPORT_CHOICES}
                initial="mp4"
                disabled={exporting !== null}
                onCancel={drawers.close}
                onConfirm={(choice) => {
                  if (choice === 'code') handleExportCode();
                  else if (choice === 'wav') void handleExportAudioOnly();
                  else void handleExportFull();
                }}
              />
            ) : null
          }
          // Phones: status messages are a toast above the sheet instead (see below); errors stay here
          status={error ? { text: error, tone: 'error' } : isMobile ? null : status}
          footer={
            // Tutorial: "Let's Code" in the middle of the bottom bar, never over the code view.
            // Phones: disabled until the user has viewed the code and come back.
            // Desktop: disabled until the user has changed at least one tutorial option.
            tutorialMode && !(isMobile && peekCode) && (() => {
              const letsCodeDisabled = isMobile ? !backFromCode : !tutorialPicked;
              return (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    height: isMobile ? 40 : 46,
                    flexShrink: 0,
                    background: 'rgba(12, 12, 18, 0.94)',
                    borderTop: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <button
                    onClick={finishTutorial}
                    disabled={letsCodeDisabled}
                    title={
                      isMobile && !backFromCode
                        ? 'View the code first'
                        : !isMobile && !tutorialPicked
                          ? 'Try changing at least one option first'
                          : undefined
                    }
                    style={{
                      ...primaryButtonStyle,
                      minWidth: 120,
                      ...(letsCodeDisabled ? { opacity: 0.35, cursor: 'not-allowed' } : null),
                    }}
                  >
                    Let's Code
                  </button>
                </div>
              );
            })()
          }
        >
          {tutorialMode && !(isMobile && peekCode) && (
            <TutorialCards
              recipe={recipe}
              picks={picks}
              onPick={handlePick}
              onHoverVoice={isMobile ? undefined : handleHoverVoice}
              layout={isMobile ? 'fill' : 'rows'}
            />
          )}
          {/* Hidden (not unmounted) on phones in tutorial mode, where the cards take its place */}
          <div
            ref={editorHostRef}
            style={
              {
                display: isMobile && tutorialMode && !peekCode ? 'none' : undefined,
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
                '--cm-font-size': isMobile ? '16px' : '13px',
                '--cm-bg': isMobile ? 'rgba(8, 8, 12, 0.72)' : 'rgba(8, 8, 12, 0.88)',
              } as React.CSSProperties
            }
          />
        </EditorPanel>
      </div>

      {/* Toast: "Double tap to toggle UI" (once on its own, and briefly after hiding the HUD); on
          phones also status messages. Kept above the sheet so the editor never covers it. */}
      {(() => {
        const hint = hudHidden ? ui.hint : `${isMobile ? 'Double tap' : 'Double click or Esc'} to toggle UI`;
        const text = hudHidden ? (ui.hintVisible ? hint : null) : introHint ? hint : isMobile ? (status?.text ?? null) : null;
        if (text) lastToastRef.current = text;
        return (
          <div
            aria-live="polite"
            style={{
              position: 'fixed',
              left: '50%',
              bottom:
                hudHidden || !isMobile
                  ? 'calc(32px + env(safe-area-inset-bottom))'
                  : `calc(${sheetCollapsed ? mobileCollapsedH : sheetStyle.height} + 12px)`,
              maxWidth: 'calc(100vw - 32px)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              transform: 'translateX(-50%)',
              padding: '8px 14px',
              borderRadius: 999,
              background: 'rgba(5, 5, 7, 0.72)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#c4c7d0',
              fontSize: 12,
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
              opacity: text ? 1 : 0,
              transition: 'opacity 400ms ease',
              zIndex: 30,
            }}
          >
            {lastToastRef.current}
          </div>
        );
      })()}
    </div>
  );
}

/** The engine's own LPF, reverb and delay, which a track starts from. */
const DEFAULT_FX = { lpfHz: 18000, reverbWet: 0, delayWet: 0 };


/** Cymal's colours. */
const THEME: PanelTheme = {
  text: '#f4f4f6',
  muted: '#c4c7d0',
  panelBg: 'transparent',
  headerBg: 'rgba(12, 12, 18, 0.94)',
  drawerBg: 'rgba(18, 18, 26, 0.96)',
  border: 'rgba(255, 255, 255, 0.14)',
  divider: 'rgba(255, 255, 255, 0.08)',
  accent: '#CCFF00',
  primaryBg: '#CCFF00',
  primaryFg: '#050507',
  playBg: '#CCFF00',
  playFg: '#050507',
  playingBg: 'rgba(204, 255, 0, 0.22)',
  playingFg: '#CCFF00',
  playRadius: '50%',
  dirty: '#fbbf24',
  ok: '#CCFF00',
  okBg: 'rgba(18, 22, 14, 0.95)',
  info: '#CCFF00',
  infoBg: 'rgba(18, 22, 14, 0.95)',
  error: '#fecaca',
  errorBg: 'rgba(68, 16, 20, 0.95)',
  progressTrack: 'rgba(255, 255, 255, 0.12)',
  progressFill: '#CCFF00',
  dialogBg: 'rgba(18, 18, 26, 0.98)',
  danger: '#f04f5a',
};

type ExportChoice = 'code' | 'wav' | 'mp4';

const EXPORT_CHOICES: readonly { id: ExportChoice; label: string; detail: string }[] = [
  { id: 'code', label: 'Code (.js)', detail: 'the editor text as a file' },
  { id: 'wav', label: 'Audio Only (.wav)', detail: 'the music, rendered offline' },
  { id: 'mp4', label: 'Full (.mp4)', detail: 'the stage at 1080p with the music' },
];

const ghostBtnStyle: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.08)',
  color: '#f4f4f6',
  border: '1px solid rgba(255, 255, 255, 0.16)',
  borderRadius: 6,
  padding: '4px 10px',
  fontSize: 12,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  color: '#c4c7d0',
};

const selectStyle: React.CSSProperties = {
  background: '#111116',
  color: '#f4f4f6',
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: 6,
  padding: '4px 8px',
  fontSize: 12,
  fontFamily: 'inherit',
};

/** The brand's secondary (electric violet, the complement of the acid green): View code / Back. */
const secondaryBtnStyle: React.CSSProperties = {
  ...ghostBtnStyle,
  background: '#7538FF',
  border: '1px solid #7538FF',
  color: '#ffffff',
};

/** The lighter variant (outline, tinted text): Back, while the code is shown. */
const secondaryOutlineBtnStyle: React.CSSProperties = {
  ...ghostBtnStyle,
  background: 'rgba(117, 56, 255, 0.16)',
  border: '1px solid rgba(148, 87, 255, 0.75)',
  color: '#b18cff',
};

