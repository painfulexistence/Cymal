import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 640px), (pointer: coarse) and (max-width: 900px)';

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
  height: number;
  offsetTop: number;
}

function readViewport(): VisualViewportBox {
  const vv = window.visualViewport;
  return {
    height: vv?.height ?? window.innerHeight,
    offsetTop: vv?.offsetTop ?? 0,
  };
}

/**
 * Tracks the visual viewport (the area not covered by the on-screen keyboard).
 * iOS Safari keeps the layout viewport size when the keyboard opens and scrolls
 * the visual viewport instead, so fixed UI must follow offsetTop/height to stay visible.
 */
export function useVisualViewport(): VisualViewportBox {
  const [box, setBox] = useState<VisualViewportBox>(() =>
    typeof window === 'undefined' ? { height: 0, offsetTop: 0 } : readViewport(),
  );
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => {
      const next = readViewport();
      setBox((prev) => (prev.height === next.height && prev.offsetTop === next.offsetTop ? prev : next));
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return box;
}
