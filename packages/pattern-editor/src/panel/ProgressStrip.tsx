import { useState } from 'react';
import { v } from './theme';
import { usePanelText } from './i18n';

/** The line's height. */
export const PROGRESS_STRIP_H = 6;
/**
 * How far the line's touch area reaches up into the header: the empty space under its buttons (a 48px phone bar,
 * 32px play button, 30px icon buttons), so it covers no button.
 */
const TOUCH_EXTRA = 8;

/**
 * A song's progress as a thin line at the bottom of the header; dragging on it seeks (`fine`: Shift held). Its touch
 * area reaches up into the header, never down, so it never covers a drawer or the code under the header. A hint shows
 * where a seek lands: while a mouse hovers it (below the line; above it when `hintAbove`) and while a finger drags it
 * (above, where the finger doesn't hide it).
 */
export function ProgressStrip({
  progress,
  onSeek,
  describe,
  hintAbove = false,
}: {
  /** 0 … 1. */
  progress: number;
  onSeek: (fraction: number, fine: boolean) => void;
  /** Where a seek to `fraction` lands, e.g. "Bar 23 / 76 · 1:02 / 4:13". */
  describe?: (fraction: number, fine: boolean) => string;
  hintAbove?: boolean;
}) {
  const t = usePanelText();
  const [hint, setHint] = useState<{ x: number; width: number; text: string; touch: boolean } | null>(null);
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(rect.width, Math.max(0, e.clientX - rect.left));
    return { x, width: rect.width, fraction: x / Math.max(1, rect.width) };
  };
  const showHint = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!describe) return;
    const { x, width, fraction } = at(e);
    setHint({ x, width, text: describe(fraction, e.shiftKey), touch: e.pointerType !== 'mouse' });
  };
  const seekAt = (e: React.PointerEvent<HTMLDivElement>) => onSeek(at(e).fraction, e.shiftKey);
  const clamped = Math.min(1, Math.max(0, progress));
  return (
    <div
      role="slider"
      aria-label={t('songPosition')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seekAt(e);
        showHint(e);
      }}
      onPointerMove={(e) => {
        const dragging = e.currentTarget.hasPointerCapture(e.pointerId);
        if (dragging) seekAt(e);
        // A mouse shows the hint on hover; a finger only while it drags
        if (dragging || e.pointerType === 'mouse') showHint(e);
      }}
      onPointerUp={(e) => {
        if (e.pointerType !== 'mouse') setHint(null);
      }}
      onPointerLeave={() => setHint(null)}
      onPointerCancel={() => setHint(null)}
      style={{ position: 'relative', height: PROGRESS_STRIP_H, background: v('progressTrack') }}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${clamped * 100}%`, background: v('progressFill') }} />
      {/* The touch area: the line plus the strip of header just above it */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: -TOUCH_EXTRA, touchAction: 'none', cursor: 'pointer' }} />
      {hint && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            // Centred on the pointer, kept inside the line's ends
            left: Math.min(Math.max(hint.x, 80), Math.max(80, hint.width - 80)),
            transform: 'translateX(-50%)',
            // A finger comes from below, so its hint goes over the header just above it (a sheet clips anything higher)
            ...(hint.touch || hintAbove ? { bottom: 'calc(100% + 12px)' } : { top: 'calc(100% + 6px)' }),
            padding: '4px 8px',
            borderRadius: 6,
            background: v('dialogBg'),
            border: `1px solid ${v('border')}`,
            color: v('text'),
            fontSize: 11,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            zIndex: 2,
          }}
        >
          {hint.text}
        </div>
      )}
    </div>
  );
}

/**
 * The progress line for music measured in bars: `cycle` is where the music is (0 … `bars`), and a seek lands on a
 * whole bar (Shift: a quarter bar), never past the last one. Its hint reads "Bar 23 / 76 · 1:02 / 4:13".
 */
export function BarProgressStrip({
  cycle,
  bars,
  msPerBar,
  onSeekCycle,
  hintAbove,
}: {
  cycle: number;
  bars: number;
  msPerBar: number;
  onSeekCycle: (cycle: number) => void;
  hintAbove?: boolean;
}) {
  const t = usePanelText();
  const total = Math.max(1, bars);
  const cycleAt = (fraction: number, fine: boolean) => seekCycleAt(fraction, fine, total);
  return (
    <ProgressStrip
      // The last quarter bar counts as the end, so a song's last note fills the line
      progress={cycle / Math.max(1, total - 0.25)}
      onSeek={(fraction, fine) => onSeekCycle(cycleAt(fraction, fine))}
      describe={(fraction, fine) => {
        const at = cycleAt(fraction, fine);
        const bar = fine ? String(Math.round((at + 1) * 100) / 100) : String(Math.floor(at) + 1);
        return t('barPosition', { bar, total, at: formatMs(at * msPerBar), length: formatMs(total * msPerBar) });
      }}
      hintAbove={hintAbove}
    />
  );
}

/** The bar a seek to `fraction` of the line lands on: a whole bar, or with `fine` a quarter bar. */
export function seekCycleAt(fraction: number, fine: boolean, bars: number): number {
  const cycle = fraction * Math.max(0, bars - 0.25);
  return fine ? Math.round(cycle * 4) / 4 : Math.min(Math.round(cycle), Math.max(0, bars - 1));
}

/** m:ss. */
export function formatMs(ms: number): string {
  return `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
}
