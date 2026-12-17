import { useState } from 'react';
import { ghostButtonStyle, primaryButtonStyle } from './controls';
import { v } from './theme';

export interface ExportChoice<Id extends string> {
  id: Id;
  label: string;
  /** Shown as the option's title. */
  detail?: string;
}

/** Pick a format, then Confirm: nothing is rendered or downloaded until then. Remembers the pick while mounted. */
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
  const [picked, setPicked] = useState<Id>(initial);
  const small = { padding: '3px 10px', fontSize: 11 };
  return (
    <div style={{ ...drawerRowStyle, background }}>
      {choices.map((c) => (
        <label key={c.id} title={c.detail} style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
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
      <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
        <button type="button" onClick={() => onConfirm(picked)} disabled={disabled} style={{ ...primaryButtonStyle, ...small, ...(accent === v('accent') ? null : { background: accent }) }}>
          Confirm
        </button>
        <button type="button" onClick={onCancel} style={{ ...ghostButtonStyle, ...small }}>
          Cancel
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
