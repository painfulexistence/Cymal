import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

interface MarqueeTextProps {
  text: string;
  /** Fixed width of the visible window, in px. */
  width: number;
  style?: CSSProperties;
  /** Scroll speed in px per second. */
  speed?: number;
  /** Time the text rests at the start between scrolls, in ms. */
  pauseMs?: number;
}

const GAP = 32;

/**
 * Fixed-width single-line text that, like a music player's "now playing" title, scrolls one full
 * loop to the left every few seconds when it does not fit, then rests at the start. Text that fits
 * stays still; with reduced motion it is truncated with an ellipsis instead.
 */
export function MarqueeText({ text, width, style, speed = 32, pauseMs = 3500 }: MarqueeTextProps) {
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const trackRef = useRef<HTMLSpanElement | null>(null);
  const [textWidth, setTextWidth] = useState(0);

  const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const measure = () => setTextWidth(el.getBoundingClientRect().width);
    measure();
    // Re-measure once web fonts settle
    void document.fonts?.ready.then(measure);
  }, [text]);

  const overflows = textWidth > width + 0.5;
  const animate = overflows && !reducedMotion;

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || !animate) return;
    const distance = textWidth + GAP;
    const moveMs = (distance / speed) * 1000;
    const total = pauseMs + moveMs;
    // Rest at the start, then scroll exactly one copy's width: the duplicate lands where the
    // original started, so the loop restarts without a jump
    const animation = track.animate(
      [
        { transform: 'translateX(0)', offset: 0 },
        { transform: 'translateX(0)', offset: pauseMs / total, easing: 'linear' },
        { transform: `translateX(${-distance}px)`, offset: 1 },
      ],
      { duration: total, iterations: Infinity },
    );
    return () => animation.cancel();
  }, [animate, textWidth, speed, pauseMs, text]);

  return (
    <span
      title={text}
      style={{
        position: 'relative',
        display: 'inline-block',
        width,
        flexShrink: 0,
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        verticalAlign: 'middle',
        // Soft right edge while scrolling so the text doesn't end in a hard cut
        maskImage: animate ? 'linear-gradient(to right, #000 85%, transparent)' : undefined,
        WebkitMaskImage: animate ? 'linear-gradient(to right, #000 85%, transparent)' : undefined,
        ...style,
      }}
    >
      {/* Invisible copy used only to measure the natural text width */}
      <span
        ref={measureRef}
        aria-hidden="true"
        style={{ position: 'absolute', visibility: 'hidden', whiteSpace: 'nowrap', left: 0, top: 0 }}
      >
        {text}
      </span>
      {animate ? (
        <span ref={trackRef} style={{ display: 'inline-block', willChange: 'transform' }}>
          <span>{text}</span>
          <span aria-hidden="true" style={{ paddingLeft: GAP }}>
            {text}
          </span>
        </span>
      ) : (
        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text}</span>
      )}
    </span>
  );
}
