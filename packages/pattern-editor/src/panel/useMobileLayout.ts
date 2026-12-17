import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 640px), (pointer: coarse) and (max-width: 900px)';

/** Whether a CSS media query currently matches; updates when it changes. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** True on phone-sized / touch-first viewports. */
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return isMobile;
}

export interface VisualViewportBox {
  /** Height of the visible area (shrinks while the on-screen keyboard is open). */
  height: number;
  /** How far the visible area is panned down inside the layout viewport. */
  offsetTop: number;
  /** Height of the layout viewport, which fixed elements are positioned against. */
  layoutHeight: number;
  /**
   * Distance from the bottom of the layout viewport up to the bottom of the visible area:
   * the part covered by the keyboard. Set a fixed element's `bottom` to this to sit on the keyboard.
   */
  keyboardInset: number;
  /**
   * The keyboard is open and the browser resized the layout viewport for it (Android Chrome with
   * `interactive-widget=resizes-content`), so there is no inset to compensate for.
   */
  keyboardResized: boolean;
}

/** Below this, a shrunken visual viewport is browser chrome or rounding, not a keyboard. */
const KEYBOARD_MIN_PX = 80;

/** Largest layout height seen at the current width: the layout height with no keyboard. */
let baseline = { width: 0, height: 0 };

function readViewport(): VisualViewportBox {
  const vv = window.visualViewport;
  // documentElement.clientHeight is the layout viewport; iOS keeps it unchanged when the keyboard opens
  const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
  const height = vv?.height ?? layoutHeight;
  const offsetTop = vv?.offsetTop ?? 0;
  const inset = Math.max(0, Math.round(layoutHeight - (offsetTop + height)));
  const width = document.documentElement.clientWidth;
  if (baseline.width !== width || layoutHeight > baseline.height) baseline = { width, height: layoutHeight };
  return {
    height: Math.round(height),
    offsetTop: Math.round(offsetTop),
    layoutHeight,
    keyboardInset: inset >= KEYBOARD_MIN_PX ? inset : 0,
    keyboardResized: inset < KEYBOARD_MIN_PX && baseline.height - layoutHeight >= KEYBOARD_MIN_PX * 1.5,
  };
}

function sameBox(a: VisualViewportBox, b: VisualViewportBox): boolean {
  return (
    a.height === b.height &&
    a.offsetTop === b.offsetTop &&
    a.layoutHeight === b.layoutHeight &&
    a.keyboardInset === b.keyboardInset &&
    a.keyboardResized === b.keyboardResized
  );
}

/**
 * Tracks the visual viewport (the area not covered by the on-screen keyboard).
 * iOS Safari keeps the layout viewport size when the keyboard opens and pans the visual viewport
 * instead (Android with `interactive-widget=resizes-content` resizes the layout viewport), so fixed
 * UI has to follow the visual viewport to stay on screen and on top of the keyboard.
 */
export function useVisualViewport(): VisualViewportBox {
  const [box, setBox] = useState<VisualViewportBox>(() =>
    typeof window === 'undefined'
      ? { height: 0, offsetTop: 0, layoutHeight: 0, keyboardInset: 0, keyboardResized: false }
      : readViewport(),
  );
  useEffect(() => {
    const vv = window.visualViewport;
    const rootStyle = document.documentElement.style;
    let keyboardWasOpen = false;
    const update = () => {
      let next = readViewport();
      // iOS can leave the page scrolled after the keyboard closes, which shifts fixed UI and
      // exposes the background below it: put the page back once the keyboard is gone.
      if (keyboardWasOpen && next.keyboardInset === 0 && (window.scrollY !== 0 || next.offsetTop !== 0)) {
        window.scrollTo(0, 0);
        next = { ...readViewport(), offsetTop: 0 };
      }
      keyboardWasOpen = next.keyboardInset > 0 || next.keyboardResized;
      // Publish the geometry as CSS variables synchronously, in the same task as the event: layout
      // that reads them (the pinned app root, the sheet) follows iOS's pan on the same frame
      // instead of waiting for a React render, which is what made it lag or flash.
      rootStyle.setProperty('--vv-offset-top', `${next.keyboardInset > 0 ? next.offsetTop : 0}px`);
      rootStyle.setProperty('--vv-kb-inset', `${next.keyboardInset}px`);
      setBox((prev) => (sameBox(prev, next) ? prev : next));
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update);
      rootStyle.removeProperty('--vv-offset-top');
      rootStyle.removeProperty('--vv-kb-inset');
    };
  }, []);
  return box;
}
