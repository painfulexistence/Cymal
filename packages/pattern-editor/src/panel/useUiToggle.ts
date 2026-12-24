import { useCallback, useEffect, useRef, useState } from 'react';
import { usePanelText } from './i18n';

/** Two taps within this time and distance are a double tap. */
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 32;
/** How long the "how to bring it back" hint shows after hiding. */
const HINT_MS = 1800;

/**
 * Hiding all of an app's UI for a clean view of its stage: a double click (mouse) or double tap (touch) on the
 * stage, or Esc anywhere except while typing (the editor's own Esc closes its completion) or with a dialog open (its
 * Esc closes it). Spread `stageProps` on the stage's element. After hiding, `hintVisible` is true for a moment:
 * show `hint`, which names the gesture of the pointer last used on the stage.
 */
export function useUiToggle({
  enabled = true,
  accept,
  onHide,
}: {
  /** False: nothing toggles, and hidden UI comes back. */
  enabled?: boolean;
  /** Which pointer events on the stage count (e.g. only on its canvas, not on panels over it). */
  accept?: (e: React.PointerEvent | React.MouseEvent) => boolean;
  /** Called when the UI hides (e.g. to blur the editor and close its drawers). */
  onHide?: () => void;
} = {}) {
  const t = usePanelText();
  const [hidden, setHidden] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const pointerRef = useRef<'mouse' | 'touch'>('mouse');
  const [pointer, setPointer] = useState<'mouse' | 'touch'>('mouse');
  const wasHiddenRef = useRef(false);
  const optionsRef = useRef({ enabled, accept, onHide });
  optionsRef.current = { enabled, accept, onHide };

  const toggle = useCallback(() => {
    if (!optionsRef.current.enabled) return;
    setHidden((was) => !was);
  }, []);

  useEffect(() => {
    if (hidden && !wasHiddenRef.current) optionsRef.current.onHide?.();
    wasHiddenRef.current = hidden;
  }, [hidden]);

  useEffect(() => {
    if (!enabled) setHidden(false);
  }, [enabled]);

  useEffect(() => {
    if (!hidden) {
      setHintVisible(false);
      return;
    }
    setHintVisible(true);
    const timer = setTimeout(() => setHintVisible(false), HINT_MS);
    return () => clearTimeout(timer);
  }, [hidden]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target) || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle]);

  const counts = (e: React.PointerEvent | React.MouseEvent) => optionsRef.current.accept?.(e) ?? true;
  const stageProps = {
    onPointerDown: (e: React.PointerEvent) => {
      const next = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      pointerRef.current = next;
      setPointer(next);
    },
    // Touch: dblclick is unreliable on mobile browsers, so two quick nearby taps are detected here
    onPointerUp: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' || !counts(e)) return;
      const now = performance.now();
      const last = lastTapRef.current;
      if (last && now - last.time < DOUBLE_TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_TAP_PX) {
        lastTapRef.current = null;
        toggle();
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    },
    // Touch is handled in pointerup; the synthetic dblclick some browsers also fire is ignored
    onDoubleClick: (e: React.MouseEvent) => {
      if (pointerRef.current !== 'mouse' || !counts(e)) return;
      toggle();
    },
  };

  const hint = pointer === 'mouse' ? t('toggleUiMouse') : t('toggleUiTouch');
  return { hidden, toggle, hintVisible, hint, pointer, stageProps };
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.closest('.cm-editor')) return true;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  return target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range';
}
