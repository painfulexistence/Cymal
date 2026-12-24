import { v } from './theme';
import { usePanelText } from './i18n';

/** Stepped bars rising to the right; a native range input over them does the dragging, clicks and keys. */
export function VolumeBars({
  value,
  onChange,
  max = 1,
  color = v('playBg'),
}: {
  value: number;
  onChange: (next: number) => void;
  max?: number;
  /** The lit bars' colour; default: the play button's, next to which it sits. */
  color?: string;
}) {
  const t = usePanelText();
  const BAR_COUNT = 10;
  const pct = Math.round(value * 100);
  return (
    <div
      title={t('volumePercent', { pct })}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'flex-end',
        gap: 2,
        height: 20,
        padding: '0 2px',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      {Array.from({ length: BAR_COUNT }, (_, i) => {
        const active = value / max >= (i + 0.5) / BAR_COUNT;
        return (
          <span
            key={i}
            aria-hidden="true"
            style={{
              width: 3,
              height: Math.round(4 + ((i + 1) / BAR_COUNT) * 14),
              borderRadius: 1,
              background: active ? color : 'rgba(255, 255, 255, 0.2)',
              boxShadow: active ? `0 0 6px color-mix(in srgb, ${color} 35%, transparent)` : 'none',
              transition: 'background 80ms ease',
              pointerEvents: 'none',
            }}
          />
        );
      })}
      <input
        type="range"
        aria-label={t('volume')}
        min={0}
        max={max}
        step={0.02}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', margin: 0, opacity: 0, cursor: 'pointer' }}
      />
    </div>
  );
}
