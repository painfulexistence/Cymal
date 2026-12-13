import { useState, type CSSProperties } from 'react';

export interface CompactSelectOption<T extends string> {
  value: T;
  label: string;
}

interface CompactSelectProps<T extends string> {
  value: T;
  options: readonly CompactSelectOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  style?: CSSProperties;
  disabled?: boolean;
}

/**
 * A small select for touch layouts. The visible box uses small text, while a transparent native
 * <select> with a 16px font sits on top of it: tapping still opens the OS picker, and iOS Safari
 * does not zoom the page on focus (it zooms for form controls whose font is under 16px).
 */
export function CompactSelect<T extends string>({ value, options, onChange, ariaLabel, style, disabled }: CompactSelectProps<T>) {
  const [focused, setFocused] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? '';
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        minWidth: 0,
        height: 26,
        padding: '0 24px 0 8px',
        borderRadius: 6,
        border: `1px solid ${focused ? 'rgba(204, 255, 0, 0.55)' : 'rgba(255, 255, 255, 0.16)'}`,
        background: '#111116',
        color: '#f4f4f6',
        fontSize: 13,
        lineHeight: 1,
        opacity: disabled ? 0.5 : 1,
        ...style,
      }}
    >
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{current}</span>
      <svg
        width="10"
        height="10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ position: 'absolute', right: 8, color: '#8c91a0', pointerEvents: 'none' }}
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
      <select
        aria-label={ariaLabel}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value as T);
          e.currentTarget.blur();
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0,
          fontSize: 16,
          cursor: 'pointer',
          appearance: 'none',
          border: 'none',
          margin: 0,
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}
