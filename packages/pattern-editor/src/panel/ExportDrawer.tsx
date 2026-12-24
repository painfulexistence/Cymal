import { useState } from 'react';
import { ghostButtonStyle, primaryButtonStyle } from './controls';
import { v } from './theme';
import { usePanelText } from './i18n';

export interface ExportChoice<Id extends string> {
  id: Id;
  label: string;
  /** Shown as the option's title. */
  detail?: string;
}

/**
 * Pick a format, then Confirm: nothing is rendered or downloaded until then. Remembers the pick while mounted.
 * The options in a line, and under them Cancel and Confirm, in a dialog's order.
 */
export function ExportDrawer<Id extends string>({
  choices,
  initial,
  disabled = false,
  onConfirm,
  onCancel,
  accent = v('accent'),
  background = v('drawerBg'),
}: {
  choices: readonly ExportChoice<Id>[];
  initial: Id;
  disabled?: boolean;
  onConfirm: (id: Id) => void;
  onCancel: () => void;
  /** The picked option's colour, and the drawer's background: default, the theme's. */
  accent?: string;
  background?: string;
}) {
  const t = usePanelText();
  const [picked, setPicked] = useState<Id>(initial);
  const small = { padding: '3px 10px', fontSize: 11 };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 12px', flexShrink: 0, background, fontSize: 11 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        {choices.map((c) => (
          <label key={c.id} title={c.detail} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            <input
              type="radio"
              name="export-format"
              checked={picked === c.id}
              onChange={() => setPicked(c.id)}
              style={{ accentColor: accent, margin: 0 }}
            />
            <span style={{ color: picked === c.id ? accent : v('muted'), fontWeight: 600 }}>{c.label}</span>
          </label>
        ))}
      </div>
      {/* A line of their own, at any width: beside the options they dropped under them on a narrow panel */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
        <button type="button" onClick={onCancel} style={{ ...ghostButtonStyle, ...small }}>
          {t('cancel')}
        </button>
        <button type="button" onClick={() => onConfirm(picked)} disabled={disabled} style={{ ...primaryButtonStyle, ...small, ...(accent === v('accent') ? null : { background: accent }) }}>
          {t('confirm')}
        </button>
      </div>
    </div>
  );
}

/** A drawer's row: options in a line, wrapping on narrow panels. */
export const drawerRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 10,
  padding: '8px 12px',
  flexShrink: 0,
  background: v('drawerBg'),
  fontSize: 11,
};
