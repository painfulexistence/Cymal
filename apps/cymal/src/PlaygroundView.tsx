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
import { useTranslation } from 'react-i18next';
import { CompactSelect } from './components/CompactSelect';
import {
  canPickFiles,
  canWriteNow,
  clearAutosave,
  downloadSong,
  listLegacyFiles,
  loadAutosave,
  mayWrite,
  newSongId,
  pickSaveTarget,
  pickSongToOpen,
  readSongFile,
  recallHandle,
  rememberHandle,
  removeLegacyFiles,
  writeAutosave,
  writeSong,
  type LegacyFile,
  type OpenedSong,
  type OpenSong,
  type SongFileHandle,
} from './songFiles';
import { songNameFromFileName, songWith } from '@cymal/audio';
import { decodeShare, hasShare, shareUrl } from './shareLink';
import { getSharedAudioContext } from './audioContext';
import { CymalLogo } from './components/CymalLogo';
import { TutorialCards } from './components/TutorialCards';
import { TrackPicker } from './components/TrackPicker';
import { LegacyFilesDialog } from './components/LegacyFilesDialog';
import { flashRange, hoverRange, voiceHighlight } from './editor/voiceHighlight';
import { patternEditor } from '@cymal/pattern-editor';
import {
  activeColors,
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
  replaceEditorDoc,
  isTypingTarget,
  shortcutLabel,
  shortcutLetter,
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
import { useRenderAfterPixiInit } from './scenes/useRenderAfterPixiInit';
import { golfOverlay } from './scenes/golfOverlay';
import { VisualPlaygroundCodeOverlay, VisualPlaygroundScene } from './scenes/VisualPlaygroundScene';
import { codeBpm } from './codeTempo';
import { composeRecipe, normalizePicks, recipeBpm, type RecipePicks } from './recipes';
import { i18n } from './i18n';
import { useRecipeNames } from './locales/recipeNames';
import { cymalDocsOptions } from './language/cymalDocs';
import { CYMAL_SAMPLE_MAPS } from './sampleMaps';
import { TUTORIAL_DEFAULT_PICKS, TUTORIAL_RECIPE } from './tutorialRecipe';
import { STARTER_TRACKS } from './starterTracks';
import { isTutorialDone, markTutorialDone, resetTutorial, takeHudHintIntro } from './tutorial';
import { VISUAL_PRESETS, type VisualPresetId, type VisualPresetOption } from './types';
import { renderVideo, VIDEO_FPS, videoSize } from './videoExport';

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
    // Pixi takes `resize` off the app when it destroys it, and an observation already queued still arrives
    const ro = new ResizeObserver(() => app.resize?.());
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

/** What the editor should load: a starter or a song file, and editor text to restore (the autosave). */
interface LoadRequest {
  starterId: string;
  doc: OpenSong | null;
  code: string | null;
  nonce: number;
}

interface PlaygroundViewProps {
  onBackHome: () => void;
}

/** Phones: the dice that loads a random starter, next to the title. Hidden for now: the header has no room for it. */
const SHOW_RANDOM_STARTER: boolean = false;

export function PlaygroundView({ onBackHome }: PlaygroundViewProps) {
  // `t` for what is drawn; the callbacks below make their messages with `i18n.t`, which follows a language change
  const { t } = useTranslation();
  const recipeNames = useRecipeNames();
  const recipeNamesRef = useRef(recipeNames);
  recipeNamesRef.current = recipeNames;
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

  // Where the last visit left off (the autosave), once the tutorial is done: a song file or a starter, and the
  // editor text as it was, saved or not (tab discarded, crash, or left without saving)
  const [initialAutosave] = useState(() => {
    if (!isTutorialDone()) return null;
    const saved = loadAutosave();
    if (!saved) return null;
    return STARTER_TRACKS.some((t) => t.id === saved.starterId) ? saved : { ...saved, starterId: STARTER_TRACKS[0]!.id };
  });
  // What to load into the editor: a read-only starter, or a song file. `code` is editor text to restore in
  // place of the saved code (the autosave). The nonce makes a repeated request load again.
  const [loadRequest, setLoadRequest] = useState<LoadRequest>(() => ({
    starterId: initialAutosave?.starterId ?? STARTER_TRACKS[0]!.id,
    doc: initialAutosave?.doc ?? null,
    code: initialAutosave?.code ?? null,
    nonce: 0,
  }));
  /** The starter being edited, or the last one before the open file. */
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
  /** The song file being edited; null while editing a starter. */
  const [currentDoc, setCurrentDoc] = useState<OpenSong | null>(initialAutosave?.doc ?? null);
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
  // Without these the stage starts empty until the next unrelated render (see the hook)
  const renderAfterStageInit = useRenderAfterPixiInit();
  const renderAfterExportInit = useRenderAfterPixiInit();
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
  const [bpm, setBpm] = useState(() => codeBpm(STARTER_TRACKS[0]!.code));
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
  const [songBpm, setSongBpm] = useState(() => codeBpm(STARTER_TRACKS[0]!.code));
  /** Where the music is, in bars, and how long the playing code is (its arrange() length, or one loop). */
  const [position, setPosition] = useState(0);
  /** Songs an earlier Cymal saved in the browser; offered as files once per visit while any are left. */
  const [legacyFiles, setLegacyFiles] = useState<LegacyFile[]>(() => listLegacyFiles());
  const [legacyLater, setLegacyLater] = useState(false);
  const openFileInputRef = useRef<HTMLInputElement | null>(null);
  /** Cymal's own confirm / prompt dialogs (not the browser's, which can be suppressed). */
  const appDialog = useAppDialog(THEME);
  const { confirm: askConfirm, prompt: askPrompt } = appDialog;
  const [videoRun, setVideoRun] = useState<{ engine: ReplayEngine } | null>(null);

  const isMobile = useIsMobile();
  /** What Full Audiovisual renders at: smaller on a phone (videoExport.ts). */
  const exportSize = useMemo(() => videoSize(isMobile), [isMobile]);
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
  const currentDocRef = useRef(currentDoc);
  currentDocRef.current = currentDoc;
  /** The file the open song is saved in, where the browser lets Save write back to it (desktop Chrome, Edge). */
  const handleRef = useRef<SongFileHandle | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The open song's id when a link brought it and it is still as it came. */
  const linkDocIdRef = useRef<string | null>(null);
  /** Keep what the editor holds for the next visit (not during the tutorial, which starts over anyway). */
  const autosaveNow = useCallback(() => {
    clearTimeout(autosaveTimerRef.current);
    if (modeRef.current === 'tutorial') return;
    // A song a link brought is not kept in place of the user's own until they make it theirs, by editing or saving it
    if (linkDocIdRef.current && currentDocRef.current?.id === linkDocIdRef.current && codeRef.current === savedCodeRef.current) return;
    writeAutosave({ starterId: loadRequestRef.current.starterId, doc: currentDocRef.current, code: codeRef.current });
  }, []);
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorViewRef = usePatternEditorView({
    host: editorHostRef,
    initialCode: codeRef.current,
    wrap: isMobile,
    extensions: () => [
      voiceHighlight,
      patternEditor({
        touch: window.matchMedia?.('(pointer: coarse)').matches ?? false,
        // only what Strudel's evaluator implements is offered and explained, and only the sounds Cymal loads
        ...cymalDocsOptions(strudelRuntime.vocabulary),
        // explained in Cymal's language (?lang=zh-TW), switching when it changes
        i18n,
        onDropError: (message) => showStatus({ text: message, tone: 'error' }, 6000),
      }),
      editableCompartment.current.of(editableExtensions(modeRef.current === 'code')),
    ],
    onChange: (code) => {
      codeRef.current = code;
      const isDirty = code !== savedCodeRef.current;
      setDirty(isDirty);
      // Autosave, debounced (written at once when the page is hidden, below)
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(autosaveNow, 400);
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
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      // The V key on any layout (also Cyrillic, or with an IME on)
      if (shortcutLetter(e) !== 'v') return;
      const target = e.target as HTMLElement | null;
      if (isTypingTarget(target) || target?.closest?.('.cm-editor')) return;
      e.preventDefault();
      setShowOverlay((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load the requested starter or file
  useEffect(() => {
    const track = STARTER_TRACKS.find((t) => t.id === loadRequest.starterId) ?? STARTER_TRACKS[0]!;
    const doc = loadRequest.doc;
    const savedCode = doc?.song.audio.code ?? track.code;
    // Until the tutorial is finished, the first visit opens in tutorial mode (files always open as code)
    const tutorial = !doc && !isTutorialDone();
    const tutorialPicks = normalizePicks(TUTORIAL_RECIPE, TUTORIAL_DEFAULT_PICKS);
    // The autosaved text wins over the saved code, still marked unsaved when it differs
    const code = tutorial ? composeRecipe(TUTORIAL_RECIPE, tutorialPicks).code : (loadRequest.code ?? savedCode);
    const loadBpm = codeBpm(code);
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
      showStatus(i18n.t('status.recovered'), 4000);
    }
    // setMode above already moved modeRef, so this autosave is not skipped as tutorial
    if (!tutorial) autosaveNow();
    if (editorViewRef.current) {
      const view = editorViewRef.current;
      // A new document with its own undo history: undo never brings back the last song
      replaceEditorDoc(view, code);
      hoveredVoiceRef.current = null;
      hoverRange(view, null);
    }
    engine
      .load({ code, masterGain })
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
      showStatus(i18n.t('status.updated'), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [engine]);

  // Save writes the song to a file. A starter is never overwritten: saving one asks for a name (or a place, where
  // the browser can pick files). An open file is written back where the browser allows it (desktop Chrome and
  // Edge), else downloaded again. Like Audiovisual, the code is applied first and a pattern that does not
  // evaluate is not saved.
  const handleSave = useCallback(async () => {
    const doc = currentDocRef.current;
    const starterName = shortTrackTitle(STARTER_TRACKS.find((t) => t.id === loadRequestRef.current.starterId)?.title ?? '');
    let name = doc?.name ?? (starterName || i18n.t('dialogs.defaultSongName'));
    // An open song whose file the page may still write to is saved back to it at once, with no dialog
    let handle: SongFileHandle | null = doc && canPickFiles() ? handleRef.current : null;
    const quiet = !!handle && (await canWriteNow(handle));
    let picked = false;
    // Otherwise Cymal's own dialog comes first, before any of the browser's: a starter is never overwritten,
    // and a song saved as a download, or whose file the browser wants permission for again, can get a new name.
    // Its OK (a click or Enter) is the user activation the browser's file picker or permission prompt needs.
    if (!quiet) {
      const answer = await askPrompt({
        title: doc ? i18n.t('dialogs.save.titleFile', { name: doc.name }) : i18n.t('dialogs.save.titleNew'),
        message: doc ? i18n.t('dialogs.save.messageFile') : i18n.t('dialogs.save.messageNew'),
        placeholder: i18n.t('dialogs.save.placeholder'),
        initial: name,
      });
      if (!answer?.trim()) return;
      // A new name is a new file
      if (answer.trim() !== name) handle = null;
      name = answer.trim();
    }
    try {
      // Where the browser can write files (desktop Chrome, Edge): back to the open file, or to a place picked now
      if (canPickFiles() && !quiet) {
        if (handle && !(await mayWrite(handle))) handle = null;
        if (!handle) {
          handle = await pickSaveTarget(name);
          if (!handle) return;
          picked = true;
        }
      }
      if (handle) name = songNameFromFileName(handle.name);
    } catch (err) {
      setError(i18n.t('errors.saveFailed', { message: err instanceof Error ? err.message : String(err) }));
      return;
    }
    const nextCode = editorViewRef.current?.state.doc.toString() ?? codeRef.current;
    codeRef.current = nextCode;
    try {
      await engine.updateCode(nextCode);
      setAppliedCode(nextCode);
      setBpm(engine.getRtpc('bpm'));
    } catch (err) {
      // The picker already made an empty file: take it away again
      if (picked) await handle?.remove?.().catch(() => {});
      setError(i18n.t('errors.fixSyntax', { message: err instanceof Error ? err.message : String(err) }));
      return;
    }
    const song = songWith(doc?.song ?? null, { code: nextCode, title: doc ? (doc.song.title ?? name) : name }, 'cymal');
    let fileName: string;
    try {
      if (handle) {
        await writeSong(handle, song);
        fileName = handle.name;
      } else {
        fileName = downloadSong(song, name);
      }
    } catch (err) {
      setError(i18n.t('errors.saveFailed', { message: err instanceof Error ? err.message : String(err) }));
      return;
    }
    const saved: OpenSong = { id: doc && !picked ? doc.id : newSongId(), name, song };
    // Saved: the user's own now, wherever it came from
    linkDocIdRef.current = null;
    currentDocRef.current = saved;
    setCurrentDoc(saved);
    handleRef.current = handle;
    void rememberHandle(saved.id, handle);
    savedCodeRef.current = nextCode;
    setDirty((editorViewRef.current?.state.doc.toString() ?? nextCode) !== nextCode);
    autosaveNow();
    setError(null);
    showStatus(handle ? i18n.t('status.saved', { file: fileName }) : i18n.t('status.downloaded', { file: fileName }), 2000);
  }, [engine, setDirty, askPrompt, autosaveNow]);
  saveRef.current = () => void handleSave();

  /** Whether unsaved edits may be dropped to load something else (asks when there are any). */
  const confirmDiscard = useCallback(
    /** `what` is to be opened (a name, as the dialog shows it), or the tutorial gone back to. */
    async (what: string | 'tutorial') => {
      // The tutorial's picks are not edits to a song: it starts over on the next visit anyway
      if (!dirtyRef.current || modeRef.current === 'tutorial') return true;
      const request = loadRequestRef.current;
      const name =
        currentDocRef.current?.name ??
        shortTrackTitle(STARTER_TRACKS.find((t) => t.id === request.starterId)?.title ?? '');
      return askConfirm({
        title: i18n.t('dialogs.discard.title'),
        message:
          what === 'tutorial'
            ? i18n.t('dialogs.discard.messageTutorial', { name: name || i18n.t('dialogs.discard.thisFile') })
            : i18n.t('dialogs.discard.messageOpen', { name: name || i18n.t('dialogs.discard.thisFile'), what }),
        confirm: i18n.t('dialogs.discard.confirm'),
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
    if (!currentDocRef.current && nextStarterId === loadRequestRef.current.starterId) return;
    const to = STARTER_TRACKS.find((t) => t.id === nextStarterId);
    if (!(await confirmDiscard(to ? shortTrackTitle(to.title) : i18n.t('dialogs.discard.anotherTrack')))) return;
    const request = loadRequestRef.current;
    currentDocRef.current = null;
    setCurrentDoc(null);
    handleRef.current = null;
    setLoadRequest({ starterId: nextStarterId, doc: null, code: null, nonce: request.nonce + 1 });
  }, [confirmDiscard]);

  /**
   * Back to the tutorial (top bar, once it is finished): forgets that it was finished and opens it
   * again, from its first picks. Unsaved edits need a confirmation first, as for a track switch.
   */
  const restartTutorial = useCallback(async () => {
    if (!(await confirmDiscard('tutorial'))) return;
    const request = loadRequestRef.current;
    resetTutorial();
    // The tutorial starts over; the next visit starts with it too, not with what was autosaved before
    clearTimeout(autosaveTimerRef.current);
    clearAutosave();
    currentDocRef.current = null;
    setCurrentDoc(null);
    handleRef.current = null;
    setTutorialPicked(false);
    setBackFromCode(false);
    setLoadRequest({ starterId: request.starterId, doc: null, code: null, nonce: request.nonce + 1 });
  }, [confirmDiscard]);

  /** A song file was chosen, or a link's song accepted: open it, once unsaved edits may go. */
  const openSong = useCallback(
    async (opened: OpenedSong, { fromLink = false }: { fromLink?: boolean } = {}) => {
      if (!opened.ok) {
        setError(opened.error);
        return;
      }
      if (!(await confirmDiscard(i18n.t('dialogs.discard.quoted', { name: opened.name })))) return;
      const doc: OpenSong = { id: newSongId(), name: opened.name, song: opened.song };
      // Before the load below autosaves: see autosaveNow
      linkDocIdRef.current = fromLink ? doc.id : null;
      currentDocRef.current = doc;
      setCurrentDoc(doc);
      handleRef.current = opened.handle;
      void rememberHandle(doc.id, opened.handle);
      setError(null);
      setLoadRequest({ starterId: loadRequestRef.current.starterId, doc, code: null, nonce: loadRequestRef.current.nonce + 1 });
    },
    [confirmDiscard],
  );

  /**
   * Open: the system's file picker where the browser has one that can write back (desktop Chrome, Edge), else
   * the file input. Both need the click's user activation, so the discard question comes after the choice.
   */
  const handleOpen = useCallback(async () => {
    drawers.close();
    if (!canPickFiles()) {
      openFileInputRef.current?.click();
      return;
    }
    try {
      const opened = await pickSongToOpen();
      if (opened) await openSong(opened);
    } catch (err) {
      setError(i18n.t('errors.openFailed', { message: err instanceof Error ? err.message : String(err) }));
    }
  }, [openSong]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Songs an earlier Cymal kept in the browser: save one as a file (from the click, for the picker). */
  const saveLegacyFile = useCallback(async (file: LegacyFile) => {
    const song = songWith(null, { code: file.code, title: file.name }, 'cymal');
    try {
      if (canPickFiles()) {
        const handle = await pickSaveTarget(file.name);
        if (!handle) return false;
        await writeSong(handle, song);
      } else {
        downloadSong(song, file.name);
      }
      return true;
    } catch (err) {
      setError(i18n.t('errors.saveFailed', { message: err instanceof Error ? err.message : String(err) }));
      return false;
    }
  }, []);

  const removeLegacy = useCallback(async () => {
    const count = listLegacyFiles().length;
    const ok = await askConfirm({
      title: i18n.t('dialogs.removeLegacy.title'),
      message: count === 1 ? i18n.t('dialogs.removeLegacy.messageOne') : i18n.t('dialogs.removeLegacy.messageMany', { count }),
      confirm: i18n.t('dialogs.removeLegacy.confirm'),
      danger: true,
    });
    if (!ok) return;
    removeLegacyFiles();
    setLegacyFiles([]);
  }, [askConfirm]);

  // A file the open song came from, remembered across reloads (desktop Chrome, Edge)
  useEffect(() => {
    const doc = initialAutosave?.doc;
    if (!doc) return;
    void recallHandle(doc.id).then((handle) => {
      if (handle && currentDocRef.current?.id === doc.id) handleRef.current = handle;
    });
  }, [initialAutosave]);

  /** Dice: a random starter, other than the one being edited. */
  const pickRandomStarter = useCallback(() => {
    const pool = STARTER_TRACKS.filter((t) => currentDocRef.current || t.id !== loadRequestRef.current.starterId);
    const next = pool[Math.floor(Math.random() * pool.length)];
    if (next) void requestTrack(next.id);
  }, [requestTrack]);

  // Leaving the page (reload, close, back to the landing page) with unsaved edits: ask first.
  // iOS Safari never shows this prompt; the autosave covers it there.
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

  // Autosave right away when the page is hidden: mobile browsers may discard a background tab without any
  // further event
  useEffect(() => {
    const flush = () => autosaveNow();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
  }, [autosaveNow]);

  /** Exports are named after the open file, or the starter. */
  const exportName = useCallback(
    (ext: string) => `${(currentDoc?.name ?? trackId).replace(/[\\/:*?"<>|]+/g, '-').trim() || trackId}.${ext}`,
    [currentDoc, trackId],
  );

  const togglePlay = useCallback(async () => {
    // not during an export: it renders the song on the page's thread, and what played would stutter
    if (exporting) return;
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
  }, [engine, exporting, playing]);

  /** An export starts with the song paused; Play is off until it ends. */
  const pauseForExport = useCallback(() => {
    engine.pause();
    setPlaying(false);
  }, [engine]);

  const handleGainChange = useCallback(
    (next: number) => {
      setMasterGain(next);
      engine.setRtpc('masterGain', next);
    },
    [engine],
  );

  /**
   * Sharable URL: a link that carries the song in the editor, copied. A long link is offered with a warning,
   * and one too long to arrive whole is not made: the song is saved as a file instead.
   */
  const handleShareLink = useCallback(async () => {
    drawers.close();
    const code = editorViewRef.current?.state.doc.toString() ?? codeRef.current;
    const doc = currentDocRef.current;
    const starterName = shortTrackTitle(STARTER_TRACKS.find((t) => t.id === loadRequestRef.current.starterId)?.title ?? '');
    const name = doc?.name ?? (starterName || i18n.t('dialogs.defaultSongName'));
    const song = songWith(doc?.song ?? null, { code, title: doc ? (doc.song.title ?? name) : name }, 'cymal');
    let made: Awaited<ReturnType<typeof shareUrl>>;
    try {
      made = await shareUrl(window.location.href, song);
    } catch (err) {
      setError(i18n.t('errors.linkFailed', { message: err instanceof Error ? err.message : String(err) }));
      return;
    }
    const length = made.length.toLocaleString('en-US');
    if (made.verdict === 'tooLong') {
      const save = await askConfirm({
        title: i18n.t('dialogs.tooLong.title'),
        message: i18n.t('dialogs.tooLong.message', { length }),
        confirm: i18n.t('dialogs.tooLong.confirm'),
      });
      if (save) saveRef.current();
      return;
    }
    if (made.verdict === 'long') {
      const copy = await askConfirm({
        title: i18n.t('dialogs.long.title'),
        message: i18n.t('dialogs.long.message', { length }),
        confirm: i18n.t('dialogs.long.confirm'),
      });
      if (!copy) return;
    }
    try {
      await navigator.clipboard.writeText(made.url);
      showStatus(i18n.t('status.linkCopied', { length }), 3000);
    } catch {
      // The browser refused (the copy came after the link was made, not straight from the tap; or an
      // insecure page has no clipboard): the dialog's Copy button is a tap of its own
      await askPrompt({ title: i18n.t('dialogs.copyLink.title'), message: i18n.t('dialogs.copyLink.message', { length }), initial: made.url, copy: true });
    }
  }, [askConfirm, askPrompt]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * A link that carries a song (`#s=…`, shareLink.ts), at arrival or when the address changes with the page
   * open. Its code would run as soon as it is opened, so it is only shown first: nothing of it is evaluated
   * until the listener says Open. The song then opens as a file does, except that it is not autosaved while
   * it is still as it came.
   */
  const openSharedLink = useCallback(async () => {
    const hash = window.location.hash;
    if (!hasShare(hash)) return;
    // The song is in hand: the address stops carrying it, so a reload does not ask again
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    const shared = await decodeShare(hash);
    if (!shared || !mountedRef.current) return;
    if (!shared.ok) {
      setError(shared.error);
      return;
    }
    const lines = shared.song.audio.code.split('\n').length;
    const open = await askConfirm({
      title: i18n.t('dialogs.openLink.title', { name: shared.name }),
      message: i18n.t('dialogs.openLink.message', { lines }),
      detail: shared.song.audio.code,
      confirm: i18n.t('dialogs.openLink.confirm'),
      cautious: true,
    });
    if (!open || !mountedRef.current) return;
    await openSong({ ok: true, name: shared.name, song: shared.song, handle: null }, { fromLink: true });
    if (linkDocIdRef.current) showStatus(i18n.t('status.openedFromLink'), 5000);
  }, [askConfirm, openSong]); // eslint-disable-line react-hooks/exhaustive-deps
  const openSharedLinkRef = useRef(openSharedLink);
  openSharedLinkRef.current = openSharedLink;
  useEffect(() => {
    const onHash = () => void openSharedLinkRef.current();
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /** What calls the running export off: the Export button reads Cancel while one runs. */
  const exportAbortRef = useRef<AbortController | null>(null);
  const cancelExport = useCallback(() => exportAbortRef.current?.abort(), []);
  /** A cancelled export is not an error: it says so and leaves nothing behind. */
  const exportFailed = useCallback((err: unknown, signal: AbortSignal) => {
    if (!mountedRef.current) return;
    if (signal.aborted) {
      showStatus(i18n.t('status.exportCancelled'), 2500);
      return;
    }
    setError(err instanceof Error ? err.message : String(err));
    showStatus(null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleExportAudioOnly = useCallback(async () => {
    if (exporting) return;
    drawers.close();
    setExporting('wav');
    pauseForExport();
    setError(null);
    const abort = new AbortController();
    exportAbortRef.current = abort;
    try {
      const blob = await renderPatternToWav({
        code: codeRef.current,
        bpm,
        rtpc: { masterGain },
        sampleMaps: CYMAL_SAMPLE_MAPS,
        context: audioContext,
        signal: abort.signal,
        onProgress: (label) => showStatus(label),
      });
      abort.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exportName('wav');
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showStatus(i18n.t('status.exportedWav'), 2000);
    } catch (err) {
      exportFailed(err, abort.signal);
    } finally {
      exportAbortRef.current = null;
      setExporting(null);
    }
  }, [audioContext, bpm, exporting, masterGain, exportName, pauseForExport]);

  /** The stage at 1080p as an MP4, with the music. */
  const handleExportVideo = useCallback(async () => {
    if (exporting) return;
    drawers.close();
    setExporting('video');
    pauseForExport();
    setError(null);
    let replay: ReplayEngine | null = null;
    const abort = new AbortController();
    exportAbortRef.current = abort;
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
        signal: abort.signal,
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
      abort.signal.throwIfAborted();

      const { blob, bytes } = await renderVideo({
        app: exportApp,
        engine: replay,
        durationSec,
        audio: { left: pcm.left, right: pcm.right, sampleRate: pcm.sampleRate },
        fps: VIDEO_FPS,
        width: exportSize.width,
        height: exportSize.height,
        signal: abort.signal,
        onProgress: (label) => {
          if (mountedRef.current) showStatus(label);
        },
      });
      if (!mountedRef.current) return;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exportName('mp4');
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      const mb = (bytes / (1024 * 1024)).toFixed(1);
      showStatus(i18n.t('status.exportedMp4', { mb }), 3000);
    } catch (err) {
      exportFailed(err, abort.signal);
    } finally {
      exportAbortRef.current = null;
      replay?.destroy();
      exportAppResolveRef.current = null;
      exportAppRejectRef.current = null;
      if (mountedRef.current) {
        setVideoRun(null);
        setExporting(null);
      }
    }
  }, [audioContext, bpm, exporting, masterGain, exportName, exportSize, exportFailed, pauseForExport]);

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
  }, [showOverlay, hudHidden, isMobile, sheetCollapsed]);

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
      const names = recipeNamesRef.current;
      const was = voice.options.find((o) => o.id === prev[voiceId]);
      const wasLabel = was ? names.option(voice, was) : '';
      const bpmBefore = recipeBpm(currentRecipe, prev);
      const bpmAfter = recipeBpm(currentRecipe, next);
      const message =
        i18n.t('status.picked', { voice: names.voice(voice), was: wasLabel, now: names.option(voice, option) }) +
        (bpmAfter !== bpmBefore ? i18n.t('status.pickedTempo', { before: bpmBefore, after: bpmAfter }) : '');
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
    autosaveNow();
    showStatus(i18n.t('status.tutorialFinished'), 3000);
    // Then, once that message is gone, how to hide the UI
    setTimeout(showIntroHint, 3400);
  }, [setMode, showIntroHint, autosaveNow]);

  // Build-time gate: the local MCP agent bridge (`#mcp=<port>.<token>`) stays dev-only for 1.0.0
  // so production builds tree-shake `mcpBridgeClient` out completely. Ungated in 1.1.0 (#269, #274).
  const MCP_BRIDGE_ENABLED = import.meta.env.DEV;

  // Opt-in local agent pairing (`#mcp=<port>.<token>`): requires explicit user confirmation,
  // strips the token from the URL immediately, preserves editor Undo history, and offers 1-click Disconnect.
  const [agentConnected, setAgentConnected] = useState(false);
  const agentCleanupRef = useRef<(() => void) | null>(null);
  const disconnectAgent = useCallback(() => {
    agentCleanupRef.current?.();
    agentCleanupRef.current = null;
    setAgentConnected(false);
    showStatus(i18n.t('status.agentDisconnected'), 2000);
  }, [showStatus]);

  const pairLocalAgent = useCallback(async () => {
    if (!MCP_BRIDGE_ENABLED) return;
    const hash = window.location.hash;
    if (!hash.includes('mcp=')) return;
    // Strip the hash synchronously before any await (safe under React StrictMode double-mount)
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    const { parseMcpHash, connectMcpBridge } = await import('./mcpBridgeClient');
    const pairing = parseMcpHash(hash);
    if (!pairing || !mountedRef.current) return;
    const allow = await askConfirm({
      title: i18n.t('dialogs.agent.title'),
      message: i18n.t('dialogs.agent.message', { port: pairing.port }),
      confirm: i18n.t('dialogs.agent.confirm'),
      cautious: true,
    });
    if (!allow || !mountedRef.current) return;
    if (modeRef.current === 'tutorial') finishTutorial();
    agentCleanupRef.current?.();
    agentCleanupRef.current = connectMcpBridge(pairing, {
      applyCode: async (nextCode, shouldPlay) => {
        codeRef.current = nextCode;
        const view = editorViewRef.current;
        if (view) {
          // Normal CodeMirror transaction keeps full Undo history so ⌘Z reverts agent edits
          view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: nextCode } });
        }
        setDirty(true);
        await engine.updateCode(nextCode);
        setAppliedCode(nextCode);
        setBpm(engine.getRtpc('bpm'));
        setError(null);
        if (shouldPlay && !engine.isPlaying()) {
          await engine.play();
          setPlaying(engine.isPlaying());
        }
        showStatus(i18n.t('status.agentUpdated'), 2000);
      },
      play: async () => {
        setError(null);
        await engine.play();
        setPlaying(engine.isPlaying());
      },
      stop: () => {
        engine.pause();
        setPlaying(false);
      },
      getState: () => ({
        playing: engine.isPlaying(),
        bpm: engine.getRtpc('bpm'),
        error: null,
        codeLength: codeRef.current.length,
      }),
      onConnectionChange: (connected) => {
        if (mountedRef.current) setAgentConnected(connected);
      },
    });
  }, [askConfirm, engine, finishTutorial, showStatus]);

  const pairLocalAgentRef = useRef(pairLocalAgent);
  pairLocalAgentRef.current = pairLocalAgent;
  useEffect(() => {
    if (!MCP_BRIDGE_ENABLED) return;
    const onHash = () => void pairLocalAgentRef.current();
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      agentCleanupRef.current?.();
      agentCleanupRef.current = null;
    };
  }, []);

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

  const playButton = (
    <PlayButton playing={playing} onClick={() => void togglePlay()} size={isMobile ? 34 : 32} disabled={exporting !== null && t('panel.playOffWhileExport')} />
  );

  /** Name shown for what is in the editor: the open file, or the starter. */
  const currentTitle = currentDoc?.name ?? shortTrackTitle(STARTER_TRACKS.find((t) => t.id === trackId)?.title ?? '');

  const tutorialMode = mode === 'tutorial';
  const trackSelect = isMobile ? (
    SHOW_RANDOM_STARTER ? (
      <TrackPicker titleWidth={isNarrow ? 56 : 96} title={currentTitle} onRandom={pickRandomStarter} />
    ) : (
      // The header's one way to another song: a menu takes the room of the title alone
      <CompactSelect
        ariaLabel={t('topBar.track')}
        value={currentDoc ? 'file' : trackId}
        options={[
          ...STARTER_TRACKS.map((t) => ({ value: t.id, label: shortTrackTitle(t.title) })),
          ...(currentDoc ? [{ value: 'file', label: currentDoc.name }] : []),
        ]}
        // If the switch is cancelled, React puts the value back
        onChange={(value) => {
          if (value !== 'file') void requestTrack(value);
        }}
        style={{ flex: '0 1 auto' }}
      />
    )
  ) : (
    <select
      aria-label={t('topBar.track')}
      value={currentDoc ? 'file' : trackId}
      onChange={(e) => {
        // If the switch is cancelled, React puts the value back
        const value = e.target.value;
        if (value !== 'file') void requestTrack(value);
        e.currentTarget.blur();
      }}
      style={selectStyle}
    >
      <optgroup label={t('topBar.starters')}>
        {STARTER_TRACKS.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </optgroup>
      {currentDoc && (
        <optgroup label={t('topBar.file')}>
          <option value="file">{currentDoc.name}</option>
        </optgroup>
      )}
    </select>
  );

  const visualSelect = isMobile ? (
    <CompactSelect
      ariaLabel={t('topBar.visual')}
      value={visualPreset}
      options={VISUAL_PRESETS.map((p) => ({ value: p.id, label: presetLabel(p) }))}
      onChange={setVisualPreset}
      style={{ flex: '0 1 auto' }}
    />
  ) : (
    <select
      aria-label={t('topBar.visual')}
      value={visualPreset}
      onChange={(e) => {
        setVisualPreset(e.target.value as VisualPresetId);
        e.currentTarget.blur();
      }}
      style={selectStyle}
    >
      {VISUAL_PRESETS.map((p) => (
        <option key={p.id} value={p.id}>
          {presetLabel(p)}
        </option>
      ))}
    </select>
  );

  const githubLink = (
    <a
      href={import.meta.env.VITE_SOURCE_URL?.trim() || 'https://github.com/painfulexistence/cymal'}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('topBar.github')}
      title={t('topBar.github')}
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
  const agentIndicator = MCP_BRIDGE_ENABLED && agentConnected && (
    <button
      type="button"
      onClick={disconnectAgent}
      aria-label={t('topBar.disconnectAgent')}
      title={t('topBar.disconnectAgent')}
      style={{
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '3px 6px',
        borderRadius: 6,
        border: 'none',
        background: 'transparent',
        color: '#a7f3d0',
        font: 'inherit',
        fontSize: 11,
        letterSpacing: '0.03em',
        cursor: 'pointer',
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 6, height: 6, borderRadius: '50%', background: '#34d399', boxShadow: '0 0 6px rgba(52,211,153,0.7)' }}
      />
      MCP
    </button>
  );

  const tutorialButton = !tutorialMode && (
    <button
      type="button"
      onClick={restartTutorial}
      aria-label={t('topBar.backToTutorial')}
      title={t('topBar.backToTutorial')}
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
      {!isMobile && <span>{t('topBar.tutorial')}</span>}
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
        // Folded: the header only, across the bottom of the screen like a play bar, out of the stage's way
        ...(sheetCollapsed ? { left: 14 } : { top: 66, width: 'min(480px, calc(100vw - 28px))' }),
        right: 14,
        bottom: 14,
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
      hintAbove={sheetCollapsed}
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

  /** Lit while its drawer is open, and while an export runs: the button is then the way to cancel it. */
  const exportOpenStyle = (style: React.CSSProperties) => (exportMenuOpen || exporting !== null ? { ...style, ...activeColors } : style);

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
          onInit={renderAfterStageInit}
          resizeTo={stageHostRef}
          background="#050507"
          antialias
          resolution={Math.min(window.devicePixelRatio || 1, 2)}
          autoDensity
        >
          <StageResizeBridge target={stageHostRef} />
          <StagePostEffects engine={engine} preset={renderedPreset} codeVisual={shownVisual} onPictureError={setError}>
            <VisualPlaygroundScene />
          </StagePostEffects>
          <VisualPlaygroundCodeOverlay code={overlayCode} maxWidth={overlayWidth} />
        </Application>
      </div>

      <input
        ref={openFileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Choosing the same file again must fire a change too
          e.target.value = '';
          if (file) void readSongFile(file).then(openSong, (err) => setError(i18n.t('errors.openFailed', { message: err instanceof Error ? err.message : String(err) })));
        }}
      />
      {legacyFiles.length > 0 && !legacyLater && (
        <LegacyFilesDialog
          files={legacyFiles}
          onSave={saveLegacyFile}
          onLater={() => setLegacyLater(true)}
          onRemove={() => void removeLegacy()}
        />
      )}
      {appDialog.element}
      {/* The off-screen stage a video is rendered on, mounted only while one is */}
      {videoRun && (
        <div
          style={{
            position: 'fixed',
            left: -9999,
            top: -9999,
            width: exportSize.width,
            height: exportSize.height,
            pointerEvents: 'none',
          }}
        >
          <Application
            onInit={renderAfterExportInit}
            width={exportSize.width}
            height={exportSize.height}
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
              aria-label={t('topBar.backHome')}
              title={t('topBar.backHome')}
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
            {agentIndicator}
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
                  <span style={{ flexShrink: 0 }}>{t('topBar.visual')}</span>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                onClick={onBackHome}
                title={t('topBar.backHome')}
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
              {agentIndicator}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, justifySelf: 'center' }}>
              {/* The tutorial is about one song's parts, not about picking songs */}
              {!tutorialMode && (
                <label style={labelStyle}>
                  {t('topBar.track')}
                  {trackSelect}
                </label>
              )}

              {!codeHasVisual && (
                <label style={labelStyle}>
                  {t('topBar.visual')}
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
          folded={sheetCollapsed}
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
                          <span style={TUTORIAL_LABEL_STYLE}>{t('panel.tutorialMode')}</span>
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
                            {peekCode ? t('panel.back') : t('panel.viewCode')}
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
                      <button onClick={() => void handleOpen()} aria-label={t('panel.open')} title={t('panel.openTitle')} style={ghostIconButtonStyle}>
                        <OpenIcon />
                      </button>
                      <SaveIconButton dirty={dirty} onMouseDown={keepEditorFocus} onClick={() => void handleSave()} />
                      <button
                        onClick={exporting ? cancelExport : toggleExport}
                        aria-label={exporting ? t('panel.cancelExport') : t('panel.export')}
                        aria-expanded={exportMenuOpen}
                        title={exporting ? t('panel.cancelExport') : t('panel.export')}
                        style={exportOpenStyle(ghostIconButtonStyle)}
                      >
                        {exporting ? <span aria-hidden="true" style={{ fontSize: 16, lineHeight: 1 }}>✕</span> : <ExportIcon />}
                      </button>
                      <button
                        onMouseDown={keepEditorFocus}
                        onClick={() => void updateCode()}
                        aria-label={t('panel.update')}
                        title={t('panel.update')}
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
                    {/* The panel has room for the dot alone next to its five buttons; folded, for the word */}
                    {dirty && !tutorialMode && <UnsavedMark compact={!sheetCollapsed} />}
                  </>
                }
                right={
                  tutorialMode ? (
                    <>
                      <span style={TUTORIAL_LABEL_STYLE}>{t('panel.tutorialMode')}</span>
                      {collapseButton}
                    </>
                  ) : (
                    // Shortcuts are in the titles: with "● unsaved" and Open, the labels with them overflow the panel
                    <>
                      {tweaksButton}
                      <button onClick={() => void updateCode()} title={t('panel.updateTitle', { shortcut: shortcutLabel('Enter') })} style={primaryButtonStyle}>
                        {t('panel.update')}
                      </button>
                      <button onClick={() => void handleOpen()} title={t('panel.openTitle')} style={ghostButtonStyle}>
                        {t('panel.open')}
                      </button>
                      <button onClick={() => void handleSave()} title={t('panel.saveTitle', { shortcut: shortcutLabel('S') })} style={ghostButtonStyle}>
                        {t('panel.save')}
                      </button>
                      <button
                        onClick={exporting ? cancelExport : toggleExport}
                        aria-expanded={exportMenuOpen}
                        title={exporting ? t('panel.cancelExport') : t('panel.export')}
                        style={exportOpenStyle(ghostButtonStyle)}
                      >
                        {exporting ? t('panel.cancel') : t('panel.export')}
                      </button>
                      {collapseButton}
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
                choices={exportChoices(exportSize.label)}
                initial="link"
                disabled={exporting !== null}
                onCancel={drawers.close}
                onConfirm={(choice) => {
                  if (choice === 'link') void handleShareLink();
                  else if (choice === 'music') void handleExportAudioOnly();
                  else void handleExportVideo();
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
                        ? t('panel.viewCodeFirst')
                        : !isMobile && !tutorialPicked
                          ? t('panel.changeOptionFirst')
                          : undefined
                    }
                    style={{
                      ...primaryButtonStyle,
                      minWidth: 120,
                      ...(letsCodeDisabled ? { opacity: 0.35, cursor: 'not-allowed' } : null),
                    }}
                  >
                    {t('panel.letsCode')}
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
        const hint = hudHidden ? ui.hint : isMobile ? t('hint.toggleUiTouch') : t('hint.toggleUiDesktop');
        const text = hudHidden ? (ui.hintVisible ? hint : null) : introHint ? hint : isMobile ? (status?.text ?? null) : null;
        if (text) lastToastRef.current = text;
        return (
          <div
            aria-live="polite"
            style={{
              position: 'fixed',
              left: '50%',
              bottom:
                hudHidden || (!isMobile && !sheetCollapsed)
                  ? 'calc(32px + env(safe-area-inset-bottom))'
                  : !isMobile
                    ? // a desktop's folded panel is a bar across the bottom: above it
                      `${14 + 48 + PROGRESS_STRIP_H + 14}px`
                    :`calc(${sheetCollapsed ? mobileCollapsedH : sheetStyle.height} + 12px)`,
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

type ExportChoice = 'link' | 'music' | 'audiovisual';

/** Ways to hand a song to someone else: a link that carries it, its music, or the whole thing as a video. */
const exportChoices = (videoLabel: string): readonly { id: ExportChoice; label: string; detail: string }[] => [
  { id: 'link', label: i18n.t('export.linkLabel'), detail: i18n.t('export.linkDetail') },
  { id: 'music', label: i18n.t('export.musicLabel'), detail: i18n.t('export.musicDetail') },
  { id: 'audiovisual', label: i18n.t('export.videoLabel'), detail: i18n.t('export.videoDetail', { size: videoLabel }) },
];

/** A visual preset's name: the presets keep their own, but "Off" is a word. */
const presetLabel = (preset: VisualPresetOption): string => (preset.id === 'none' ? i18n.t('topBar.visualOff') : preset.label);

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

