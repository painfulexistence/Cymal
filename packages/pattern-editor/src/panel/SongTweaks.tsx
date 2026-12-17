import { useRef, useState } from 'react';
import { bareButtonStyle } from './controls';
import { drawerRowStyle } from './ExportDrawer';
import { v } from './theme';

/** The song's values the drawer tunes: live only, never saved; loading a song resets them. */
export interface SongTweakValues {
  bpm: number;
  lpfHz: number;
  reverbWet: number;
  delayWet: number;
}

interface SongTweaksProps {
  values: SongTweakValues;
  /** The song's own values (from song.json): double-click a knob to go back to its value. */
  original: SongTweakValues;
  onChange: (name: keyof SongTweakValues, value: number) => void;
  /** The code calls setcps / setcpm, which wins over BPM on the next Update. */
  codeSetsTempo: boolean;
}

const LPF_MIN = 400;
const LPF_MAX = 18000;

/** BPM as a draggable number, and LPF, Reverb and Delay as knobs, like a plugin's panel. */
export function SongTweaks({ values, original, onChange, codeSetsTempo }: SongTweaksProps) {
  return (
    <div style={{ ...drawerRowStyle, gap: 14 }}>
      <BpmField
        value={values.bpm}
        onChange={(v) => onChange('bpm', v)}
        note={codeSetsTempo ? 'The code sets the tempo (setcps): it wins on Update' : undefined}
      />
      <Knob
        label="LPF"
        value={values.lpfHz}
        original={original.lpfHz}
        toNorm={(v) => Math.log(v / LPF_MIN) / Math.log(LPF_MAX / LPF_MIN)}
        fromNorm={(n) => Math.round(LPF_MIN * (LPF_MAX / LPF_MIN) ** n)}
        format={(v) => (v >= 16000 ? 'Off' : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${v}`)}
        onChange={(v) => onChange('lpfHz', v)}
        title="Low-pass for the notes that set no .lpf() of their own, from the next note"
      />
      <Knob
        label="Reverb"
        value={values.reverbWet}
        original={original.reverbWet}
        toNorm={(v) => v / 1.2}
        fromNorm={(n) => Math.round(n * 1.2 * 100) / 100}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => onChange('reverbWet', v)}
        title="Reverb for the notes that set no .room() of their own, from the next note"
      />
      <Knob
        label="Delay"
        value={values.delayWet}
        original={original.delayWet}
        toNorm={(v) => v}
        fromNorm={(n) => Math.round(n * 100) / 100}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => onChange('delayWet', v)}
        title="Delay for the notes that set no .delay() of their own, from the next note"
      />
    </div>
  );
}

const KNOB = 34;
/** Pixels of vertical drag for the whole range. */
const DRAG_RANGE_PX = 160;

function Knob({
  label,
  value,
  original,
  toNorm,
  fromNorm,
  format,
  onChange,
  title,
}: {
  label: string;
  value: number;
  original: number;
  toNorm: (v: number) => number;
  fromNorm: (n: number) => number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  title: string;
}) {
  const drag = useRef<{ y: number; norm: number } | null>(null);
  const norm = clamp01(toNorm(value));
  // 270° of travel, from bottom-left to bottom-right
  const angle = -135 + norm * 270;
  const arc = (from: number, to: number) => {
    const r = KNOB / 2 - 3;
    const pt = (deg: number) => {
      const rad = ((deg - 90) * Math.PI) / 180;
      return `${KNOB / 2 + r * Math.cos(rad)} ${KNOB / 2 + r * Math.sin(rad)}`;
    };
    return `M ${pt(from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${pt(to)}`;
  };
  return (
    <div
      title={`${title}. Drag up or down; double-click for the song's value.`}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, position: 'relative' }}
    >
      <div
        role="slider"
        aria-label={label}
        aria-valuetext={format(value)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, norm };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          // Shift for fine control
          const scale = e.shiftKey ? 0.2 : 1;
          onChange(fromNorm(clamp01(drag.current.norm + ((drag.current.y - e.clientY) / DRAG_RANGE_PX) * scale)));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(original)}
        style={{ width: KNOB, height: KNOB, touchAction: 'none', cursor: 'ns-resize' }}
      >
        <svg width={KNOB} height={KNOB} aria-hidden="true">
          <path d={arc(-135, 135)} fill="none" stroke="rgba(255, 255, 255, 0.12)" strokeWidth={3} strokeLinecap="round" />
          {norm > 0.001 && (
            <path d={arc(-135, angle)} fill="none" stroke={v('accent')} strokeWidth={3} strokeLinecap="round" />
          )}
          <circle cx={KNOB / 2} cy={KNOB / 2} r={KNOB / 2 - 8} fill="rgba(255, 255, 255, 0.08)" stroke="rgba(255, 255, 255, 0.18)" />
          <line
            x1={KNOB / 2}
            y1={KNOB / 2}
            x2={KNOB / 2}
            y2={9}
            stroke={v('text')}
            strokeWidth={2}
            strokeLinecap="round"
            transform={`rotate(${angle} ${KNOB / 2} ${KNOB / 2})`}
          />
        </svg>
      </div>
      <span style={{ color: v('muted'), fontVariantNumeric: 'tabular-nums' }}>{format(value)}</span>
      <span style={{ color: v('muted'), opacity: 0.65, fontSize: 10 }}>
        {label}
      </span>
    </div>
  );
}

/** Tempo in BPM: drag up or down to change it; double-click to type it. */
function BpmField({
  value,
  onChange,
  note,
}: {
  value: number;
  onChange: (v: number) => void;
  note?: string;
}) {
  const drag = useRef<{ y: number; bpm: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const commit = () => {
    const n = Number(text);
    if (Number.isFinite(n) && n > 0) onChange(clampBpm(n));
    setEditing(false);
  };
  return (
    <div
      title={`${note ? `${note}. ` : ''}Drag up or down; double-click to type.`}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}
    >
      {editing ? (
        <input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(false);
          }}
          onBlur={commit}
          inputMode="numeric"
          style={{
            width: 52,
            height: KNOB,
            boxSizing: 'border-box',
            textAlign: 'center',
            background: 'rgba(0, 0, 0, 0.35)',
            border: `1px solid ${v('accent')}`,
            borderRadius: 6,
            color: v('text'),
            fontSize: 16,
            fontVariantNumeric: 'tabular-nums',
          }}
        />
      ) : (
        <div
          role="slider"
          aria-label="Tempo (BPM)"
          aria-valuenow={Math.round(value)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { y: e.clientY, bpm: value };
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            onChange(clampBpm(Math.round(drag.current.bpm + (drag.current.y - e.clientY) / 3)));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onDoubleClick={() => {
            setText(String(Math.round(value)));
            setEditing(true);
          }}
          style={{
            width: 52,
            height: KNOB,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 6,
            border: '1px solid rgba(255, 255, 255, 0.16)',
            background: 'rgba(0, 0, 0, 0.25)',
            fontSize: 16,
            fontWeight: 700,
            fontVariantNumeric: 'tabular-nums',
            color: note ? v('muted') : v('text'),
            touchAction: 'none',
            cursor: 'ns-resize',
          }}
        >
          {Math.round(value)}
        </div>
      )}
      {/* Where the knobs show their value, the unit; the label under it, as for the knobs */}
      <span style={{ color: v('muted') }}>BPM</span>
      <span style={{ color: v('muted'), opacity: 0.65, fontSize: 10 }}>Tempo</span>
    </div>
  );
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

function clampBpm(n: number): number {
  return Math.min(260, Math.max(45, n));
}

/** A knob: the tweaks button's icon. */
export function KnobIcon() {
  return (
    <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 12 7.5 7.5" />
    </svg>
  );
}

/** The small knob button that opens the tweaks drawer: no background, half a button wide. `compact`: a phone's bar. */
export function TweaksButton({ open, onClick, compact = false }: { open: boolean; onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Tweaks"
      aria-expanded={open}
      title="Tweaks: tempo, LPF, reverb, delay"
      style={{ ...bareButtonStyle, height: compact ? 30 : 26, color: open ? v('accent') : v('muted') }}
    >
      <KnobIcon />
    </button>
  );
}
