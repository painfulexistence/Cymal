import { javascript } from '@codemirror/lang-javascript';
import { Compartment, Prec } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap } from '@codemirror/view';
import {
  createAudioEngine,
  queryOfflineHaps,
  renderPatternToPcm,
  renderPatternToWav,
  ReplayEngine,
  type IAudioEngine,
} from '@cymal/music-lite';
import { Application, useApplication } from '@pixi/react';
import { basicSetup } from 'codemirror';
import type { Application as PixiApp } from 'pixi.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CymalLogo } from './components/CymalLogo';
import { useIsMobile, useVisualViewport } from './hooks/useMobileLayout';
import { StagePostEffects, VISUAL_PRESET_SCRIPTS } from './scenes/StagePostEffects';
import { VisualPlaygroundCodeOverlay, VisualPlaygroundScene } from './scenes/VisualPlaygroundScene';
import { STARTER_TRACKS } from './starterTracks';
import { VISUAL_PRESETS, type VisualPresetId } from './types';
import { renderVideo, VIDEO_FPS, VIDEO_HEIGHT, VIDEO_WIDTH } from './videoExport';

function formatOverlayCode(preset: VisualPresetId): string | null {
  if (preset === 'none') return null;
  const raw = VISUAL_PRESET_SCRIPTS[preset];
  if (!raw) return null;
  const lines = raw.replace(/^\n+|\n+$/g, '').split('\n');
  const indent = lines
    .filter((l) => l.trim().length > 0)
    .reduce((min, l) => Math.min(min, l.match(/^ */)?.[0].length ?? 0), Infinity);
  return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join('\n');
}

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
const MOBILE_SHEET_DEFAULT_H = '33dvh';

function shortTrackTitle(title: string): string {
  return title.replace(/\s*\(\d+\s*BPM\)\s*$/i, '');
}

interface PlaygroundViewProps {
  onBackHome: () => void;
}

export function PlaygroundView({ onBackHome }: PlaygroundViewProps) {
  const engine: IAudioEngine = useMemo(() => createAudioEngine({ loadDefaultSamples: true }), []);

  const [trackId, setTrackId] = useState(STARTER_TRACKS[0]!.id);
  const [visualPreset, setVisualPreset] = useState<VisualPresetId>(STARTER_TRACKS[0]!.defaultVisual);
  // Visual FX code overlay is hidden by default; press 'v' outside text inputs to toggle
  const [showOverlay, setShowOverlay] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [bpm, setBpm] = useState(STARTER_TRACKS[0]!.bpm);
  const [masterGain, setMasterGain] = useState(0.8);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'wav' | 'video' | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [videoRun, setVideoRun] = useState<{ engine: ReplayEngine } | null>(null);

  const isMobile = useIsMobile();
  const viewport = useVisualViewport();
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  const [editorFocused, setEditorFocused] = useState(false);
  // Double-click (mouse) / double-tap (touch) on the stage hides every HUD element for clean captures
  const [hudHidden, setHudHidden] = useState(false);
  const [hudHintVisible, setHudHintVisible] = useState(false);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');
  const editing = isMobile && editorFocused;
  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const lineWrappingCompartment = useRef(new Compartment());
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;

  const codeRef = useRef(STARTER_TRACKS[0]!.code);
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorViewRef = useRef<EditorView | null>(null);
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

  // 'v' key toggles the Pixi-rendered FX code overlay when not typing in a text input/editor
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

  // Load selected starter track
  useEffect(() => {
    const track = STARTER_TRACKS.find((t) => t.id === trackId) ?? STARTER_TRACKS[0]!;
    codeRef.current = track.code;
    setBpm(track.bpm);
    setError(null);
    if (editorViewRef.current) {
      const view = editorViewRef.current;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: track.code },
      });
    }
    engine.load({ bpm: track.bpm, code: track.code, masterGain }).catch((err) => {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }, [engine, trackId]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateCode = useCallback(async () => {
    const nextCode = editorViewRef.current?.state.doc.toString() ?? codeRef.current;
    codeRef.current = nextCode;
    try {
      await engine.updateCode(nextCode);
      setBpm(engine.getRtpc('bpm'));
      setError(null);
      setStatus('Updated');
      setTimeout(() => setStatus((s) => (s === 'Updated' ? null : s)), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [engine]);

  // Mount CodeMirror editor
  useEffect(() => {
    const host = editorHostRef.current;
    if (!host) return;
    const shortcuts = Prec.highest(
      keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            void updateCode();
            return true;
          },
        },
      ]),
    );
    const view = new EditorView({
      doc: codeRef.current,
      extensions: [
        shortcuts,
        basicSetup,
        lineWrappingCompartment.current.of(isMobileRef.current ? EditorView.lineWrapping : []),
        javascript(),
        oneDark,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) codeRef.current = u.state.doc.toString();
          if (u.focusChanged) setEditorFocused(u.view.hasFocus);
        }),
        EditorView.theme({
          // Font size comes from the host: 16px on touch devices so iOS does not zoom on focus
          '&': {
            height: '100%',
            fontSize: 'var(--cm-font-size, 13px)',
            backgroundColor: 'var(--cm-bg, rgba(8, 8, 12, 0.88))',
          },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          },
          '&.cm-focused': { outline: 'none' },
        }),
      ],
      parent: host,
    });
    editorViewRef.current = view;
    return () => {
      view.destroy();
      editorViewRef.current = null;
    };
  }, [updateCode]);

  // Wrap long lines on phones instead of scrolling the code sideways
  useEffect(() => {
    editorViewRef.current?.dispatch({
      effects: lineWrappingCompartment.current.reconfigure(isMobile ? EditorView.lineWrapping : []),
    });
  }, [isMobile]);

  const togglePlay = useCallback(async () => {
    if (playing) {
      engine.pause();
      setPlaying(false);
    } else {
      try {
        setError(null);
        // iOS 17+: play Web Audio even when the ring/silent switch is on
        const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
        if (audioSession) audioSession.type = 'playback';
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
    setExportMenuOpen(false);
    setExporting('wav');
    setError(null);
    try {
      const blob = await renderPatternToWav({
        code: codeRef.current,
        bpm,
        rtpc: { masterGain },
        loadDefaultSamples: true,
        onProgress: (label) => setStatus(label),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${trackId}.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatus('Exported WAV');
      setTimeout(() => setStatus((s) => (s === 'Exported WAV' ? null : s)), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus(null);
    } finally {
      setExporting(null);
    }
  }, [bpm, exporting, masterGain, trackId]);

  const handleExportFull = useCallback(async () => {
    if (exporting) return;
    setExportMenuOpen(false);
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
        loadDefaultSamples: true,
        onProgress: (label) => {
          if (mountedRef.current) setStatus(label);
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
          if (mountedRef.current) setStatus(label);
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
      setStatus(`Exported MP4 (${mb} MB)`);
      setTimeout(() => {
        if (mountedRef.current) setStatus((s) => (s?.startsWith('Exported MP4') ? null : s));
      }, 3000);
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : String(err));
        setStatus(null);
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
  }, [bpm, exporting, masterGain, trackId]);

  const handleExportAppReady = useCallback((app: PixiApp) => {
    exportAppResolveRef.current?.(app);
    exportAppResolveRef.current = null;
    exportAppRejectRef.current = null;
  }, []);

  const overlayCode = useMemo(
    () => (showOverlay ? formatOverlayCode(visualPreset) : null),
    [showOverlay, visualPreset],
  );

  const toggleHud = useCallback(() => {
    setHudHidden((hidden) => {
      if (!hidden) {
        editorViewRef.current?.contentDOM.blur();
        setExportMenuOpen(false);
      }
      return !hidden;
    });
  }, []);

  // Briefly tell the user how to bring the HUD back, then get out of the shot
  useEffect(() => {
    if (!hudHidden) {
      setHudHintVisible(false);
      return;
    }
    setHudHintVisible(true);
    const t = setTimeout(() => setHudHintVisible(false), 1800);
    return () => clearTimeout(t);
  }, [hudHidden]);

  const handleStagePointerDown = useCallback((e: React.PointerEvent) => {
    lastPointerTypeRef.current = e.pointerType;
  }, []);

  // Touch double-tap: dblclick is unreliable on mobile browsers, so detect two quick nearby taps ourselves
  const handleStagePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      const now = performance.now();
      const last = lastTapRef.current;
      if (last && now - last.time < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 32) {
        lastTapRef.current = null;
        toggleHud();
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    },
    [toggleHud],
  );

  const handleStageDoubleClick = useCallback(() => {
    // Touch input is handled in pointerup; ignore the synthetic dblclick some browsers also fire
    if (lastPointerTypeRef.current !== 'mouse') return;
    toggleHud();
  }, [toggleHud]);

  const blurEditor = useCallback(() => {
    editorViewRef.current?.contentDOM.blur();
  }, []);

  const playButton = (
    <button
      onClick={() => void togglePlay()}
      aria-label={playing ? 'Pause' : 'Play'}
      title={playing ? 'Pause' : 'Play'}
      style={{
        width: isMobile ? 34 : 32,
        height: isMobile ? 34 : 32,
        flexShrink: 0,
        borderRadius: 6,
        border: playing ? '1px solid rgba(204,255,0,0.6)' : 'none',
        background: playing ? 'rgba(204,255,0,0.14)' : '#CCFF00',
        color: playing ? '#CCFF00' : '#050507',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        padding: 0,
      }}
    >
      {playing ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <rect x="6" y="4" width="4.5" height="16" rx="1" />
          <rect x="13.5" y="4" width="4.5" height="16" rx="1" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7 4.5v15l12.5-7.5z" />
        </svg>
      )}
    </button>
  );

  const trackSelect = (
    <select
      aria-label="Track"
      value={trackId}
      onChange={(e) => {
        setTrackId(e.target.value);
        e.currentTarget.blur();
      }}
      style={isMobile ? mobileSelectStyle : selectStyle}
    >
      {STARTER_TRACKS.map((t) => (
        <option key={t.id} value={t.id}>
          {isMobile ? shortTrackTitle(t.title) : t.title}
        </option>
      ))}
    </select>
  );

  const visualSelect = (
    <select
      aria-label="Visual"
      value={visualPreset}
      onChange={(e) => {
        setVisualPreset(e.target.value as VisualPresetId);
        e.currentTarget.blur();
      }}
      style={isMobile ? mobileSelectStyle : selectStyle}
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
        marginLeft: isMobile ? 0 : 'auto',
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

  const mobileTopInset = `calc(${MOBILE_BAR_H}px + env(safe-area-inset-top))`;
  const mobileCollapsedH = `calc(${MOBILE_BAR_H}px + env(safe-area-inset-bottom))`;

  const sheetStyle: React.CSSProperties = isMobile
    ? {
        position: 'fixed',
        left: 0,
        right: 0,
        ...(editing
          ? {
              // Fill the visible area between the top bar and the on-screen keyboard
              top: `calc(${viewport.offsetTop}px + ${MOBILE_BAR_H}px + env(safe-area-inset-top))`,
              height: `calc(${viewport.height}px - ${MOBILE_BAR_H}px - env(safe-area-inset-top))`,
            }
          : {
              bottom: 0,
              height: sheetCollapsed ? mobileCollapsedH : MOBILE_SHEET_DEFAULT_H,
              paddingBottom: 'env(safe-area-inset-bottom)',
            }),
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderTop: '1px solid rgba(255,255,255,0.14)',
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
        background: 'rgba(8, 8, 12, 0.72)',
        boxShadow: '0 -10px 32px rgba(0,0,0,0.5)',
        zIndex: 15,
      }
    : {
        position: 'fixed',
        top: 66,
        right: 14,
        bottom: 14,
        width: 'min(480px, calc(100vw - 28px))',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 10,
        overflow: 'visible',
        border: '1px solid rgba(255,255,255,0.14)',
        boxShadow: '0 14px 44px rgba(0,0,0,0.62)',
        zIndex: 15,
      };

  const exportButton = (
    <button
      onClick={() => setExportMenuOpen((v) => !v)}
      disabled={exporting !== null}
      style={{
        ...ghostBtnStyle,
        borderColor: exportMenuOpen ? 'rgba(204, 255, 0, 0.55)' : 'rgba(255, 255, 255, 0.16)',
        color: exportMenuOpen ? '#CCFF00' : '#f4f4f6',
        opacity: exporting !== null ? 0.45 : 1,
        cursor: exporting !== null ? 'wait' : 'pointer',
      }}
    >
      Export
    </button>
  );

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
      }}
    >
      {/* Stage host: full window on desktop, the area between top bar and editor sheet on mobile */}
      <div
        ref={stageHostRef}
        onPointerDown={handleStagePointerDown}
        onPointerUp={handleStagePointerUp}
        onDoubleClick={handleStageDoubleClick}
        style={
          hudHidden
            ? { position: 'fixed', inset: 0, overflow: 'hidden' }
            : isMobile
              ? {
                  position: 'fixed',
                  left: 0,
                  right: 0,
                  top: mobileTopInset,
                  bottom: sheetCollapsed ? mobileCollapsedH : MOBILE_SHEET_DEFAULT_H,
                  overflow: 'hidden',
                }
              : { position: 'fixed', inset: 0, overflow: 'hidden' }
        }
      >
        <Application
          resizeTo={stageHostRef}
          background="#050507"
          antialias
          resolution={Math.min(window.devicePixelRatio || 1, 2)}
          autoDensity
        >
          <StageResizeBridge target={stageHostRef} />
          <StagePostEffects engine={engine} preset={visualPreset}>
            <VisualPlaygroundScene />
          </StagePostEffects>
          <VisualPlaygroundCodeOverlay code={overlayCode} />
        </Application>
      </div>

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
            <StagePostEffects engine={videoRun.engine} preset={visualPreset}>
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
              // Follow the visual viewport so iOS keyboard scrolling does not push the bar off-screen
              top: viewport.offsetTop,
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
            <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 8 }}>
              {trackSelect}
              {visualSelect}
            </div>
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
              display: 'flex',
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
                marginRight: 4,
              }}
            >
              <CymalLogo markHeight={19} fontSize={19} />
            </button>

            {playButton}

            {/* Vol slider right next to Play / Pause */}
            <label style={labelStyle}>
              Vol {Math.round(masterGain * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={masterGain}
                onChange={(e) => handleGainChange(Number(e.target.value))}
                style={{ width: 72, accentColor: '#CCFF00' }}
              />
            </label>

            <label style={labelStyle}>
              Track
              {trackSelect}
            </label>

            <label style={labelStyle}>
              Visual
              {visualSelect}
            </label>

            {githubLink}
          </div>
        )}

        {/* Persistent Strudel Pattern Editor: right drawer on desktop, bottom sheet on mobile */}
        <div style={sheetStyle}>
          {isMobile ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                height: MOBILE_BAR_H,
                flexShrink: 0,
                padding: '0 10px 0 12px',
                background: 'rgba(12, 12, 18, 0.94)',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
                fontSize: 12,
              }}
            >
              <span onMouseDown={keepEditorFocus} style={{ display: 'inline-flex' }}>
                {playButton}
              </span>
              <span
                style={{
                  color: '#8c91a0',
                  fontSize: 11,
                  letterSpacing: 0.6,
                  whiteSpace: 'nowrap',
                  // Fills the free space and is the first thing to give way on very narrow phones
                  flex: '1 1 auto',
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {Math.round(bpm)} BPM
              </span>
              <button onMouseDown={keepEditorFocus} onClick={() => void updateCode()} style={acidBtnStyle}>
                Update
              </button>
              {editing ? (
                <button onClick={blurEditor} style={ghostBtnStyle}>
                  Done
                </button>
              ) : (
                <button
                  onClick={() => setSheetCollapsed((v) => !v)}
                  aria-label={sheetCollapsed ? 'Expand editor' : 'Collapse editor'}
                  title={sheetCollapsed ? 'Expand editor' : 'Collapse editor'}
                  style={iconBtnStyle}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{
                      transform: sheetCollapsed ? 'rotate(180deg)' : undefined,
                    }}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
              )}
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 12px',
                background: 'rgba(12, 12, 18, 0.94)',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
                borderTopLeftRadius: 10,
                borderTopRightRadius: 10,
                fontSize: 12,
              }}
            >
              <span
                style={{
                  color: '#c4c7d0',
                  fontWeight: 700,
                  letterSpacing: 0.6,
                  whiteSpace: 'nowrap',
                }}
              >
                PLAYGROUND
              </span>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexShrink: 0,
                }}
              >
                <button onClick={() => void updateCode()} style={acidBtnStyle}>
                  Update (⌘↵)
                </button>
                {exportButton}
              </div>
            </div>
          )}
          {!isMobile && exportMenuOpen && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '7px 12px',
                flexShrink: 0,
                background: 'rgba(18, 18, 26, 0.96)',
                borderBottom: '1px solid rgba(255,255,255,0.08)',
                fontSize: 12,
              }}
            >
              <span style={{ color: '#8c91a0', fontSize: 11, letterSpacing: 0.6 }}>EXPORT FORMAT</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  onClick={() => void handleExportAudioOnly()}
                  disabled={exporting !== null}
                  style={ghostBtnStyle}
                >
                  Audio Only (.wav)
                </button>
                <button onClick={() => void handleExportFull()} disabled={exporting !== null} style={acidBtnStyle}>
                  Full (.mp4)
                </button>
              </div>
            </div>
          )}
          <div
            ref={editorHostRef}
            style={
              {
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
                borderBottomLeftRadius: isMobile || error || status ? 0 : 10,
                borderBottomRightRadius: isMobile || error || status ? 0 : 10,
                '--cm-font-size': isMobile ? '16px' : '13px',
                '--cm-bg': isMobile ? 'rgba(8, 8, 12, 0.72)' : 'rgba(8, 8, 12, 0.88)',
              } as React.CSSProperties
            }
          />
          {/* Footer status / rendering log / error bar */}
          {(error || status) && (
            <div
              title={error ?? status ?? undefined}
              style={{
                padding: '6px 12px',
                flexShrink: 0,
                fontSize: 11,
                borderTop: '1px solid rgba(255,255,255,0.08)',
                borderBottomLeftRadius: isMobile ? 0 : 10,
                borderBottomRightRadius: isMobile ? 0 : 10,
                background: error ? 'rgba(68, 16, 20, 0.95)' : 'rgba(18, 22, 14, 0.95)',
                color: error ? '#fecaca' : '#CCFF00',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {error ?? status}
            </div>
          )}
        </div>
      </div>

      {/* Hint shown briefly after hiding the HUD */}
      {hudHidden && (
        <div
          aria-live="polite"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 'calc(32px + env(safe-area-inset-bottom))',
            transform: 'translateX(-50%)',
            padding: '8px 14px',
            borderRadius: 999,
            background: 'rgba(5, 5, 7, 0.72)',
            border: '1px solid rgba(255,255,255,0.14)',
            color: '#c4c7d0',
            fontSize: 12,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            opacity: hudHintVisible ? 1 : 0,
            transition: 'opacity 400ms ease',
            zIndex: 30,
          }}
        >
          {lastPointerTypeRef.current === 'mouse' ? 'Double click' : 'Double tap'} to toggle UI
        </div>
      )}
    </div>
  );
}

const acidBtnStyle: React.CSSProperties = {
  background: '#CCFF00',
  color: '#050507',
  border: 'none',
  borderRadius: 6,
  padding: '5px 10px',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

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

const mobileSelectStyle: React.CSSProperties = {
  ...selectStyle,
  flex: '1 1 0',
  minWidth: 0,
  height: 34,
  padding: '4px 6px',
  // >= 16px keeps iOS Safari from zooming in when the select is focused
  fontSize: 16,
  fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
};

const iconBtnStyle: React.CSSProperties = {
  ...ghostBtnStyle,
  width: 34,
  height: 30,
  padding: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  color: '#c4c7d0',
};
