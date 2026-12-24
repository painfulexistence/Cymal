import { useTranslation } from 'react-i18next';
import { MarqueeText } from './MarqueeText';

interface TrackPickerProps {
  /** Name of what is in the editor (a starter or one of the user's files). */
  title: string;
  /** Load a random starter. */
  onRandom: () => void;
  /** Visible width of the title, in px. */
  titleWidth?: number;
}

/**
 * Compact "now playing" control for touch layouts: the title as plain text in a fixed-width
 * marquee, and a dice button that loads a random starter.
 */
export function TrackPicker({ title, onRandom, titleWidth = 96 }: TrackPickerProps) {
  const { t } = useTranslation();
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, minWidth: 0, flexShrink: 0 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', height: 30, padding: '0 4px' }}>
        <MarqueeText text={title} width={titleWidth} style={{ color: '#f4f4f6', fontSize: 13 }} />
      </span>
      <button
        type="button"
        onClick={onRandom}
        aria-label={t('topBar.randomStarter')}
        title={t('topBar.randomStarter')}
        style={{
          width: 30,
          height: 30,
          flexShrink: 0,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          border: 'none',
          borderRadius: 6,
          background: 'transparent',
          color: '#c4c7d0',
          cursor: 'pointer',
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="3.5" width="17" height="17" rx="4" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
          <circle cx="15.5" cy="8.5" r="1.5" fill="currentColor" />
          <circle cx="12" cy="12" r="1.5" fill="currentColor" />
          <circle cx="8.5" cy="15.5" r="1.5" fill="currentColor" />
          <circle cx="15.5" cy="15.5" r="1.5" fill="currentColor" />
        </svg>
      </button>
    </span>
  );
}
