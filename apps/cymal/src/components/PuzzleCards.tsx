import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { pickedOption, type Recipe, type RecipeOption, type RecipePicks, type RecipeVoice } from '../recipes';

interface PuzzleCardsProps {
  recipe: Recipe;
  picks: RecipePicks;
  onPick: (voiceId: string, optionId: string) => void;
  /** A voice's row is hovered (desktop), to tint its lines in the code below. */
  onHoverVoice?: (voiceId: string | null) => void;
  /**
   * 'rows': one compact row per voice above the code (desktop); the option list is a popover
   * grouped by genre, with a "Fits" tooltip on each option.
   * 'fill': the rows share the whole height in place of the code (phones); the option list is
   * the OS picker, grouped by genre.
   */
  layout: 'rows' | 'fill';
}

/** Options of a voice grouped by the genre they fit, in their order. */
function groupOptions(voice: RecipeVoice): { group: string; options: RecipeOption[] }[] {
  const groups: { group: string; options: RecipeOption[] }[] = [];
  for (const o of voice.options) {
    const group = o.group ?? '';
    const last = groups[groups.length - 1];
    if (last && last.group === group) last.options.push(o);
    else groups.push({ group, options: [o] });
  }
  return groups;
}

const fitsText = (o: RecipeOption) => (o.group ? `Fits: ${o.group}` : undefined);

/** Puzzle mode: pick one option per voice; the song code is generated from the picks. */
export function PuzzleCards({ recipe, picks, onPick, onHoverVoice, layout }: PuzzleCardsProps) {
  const fill = layout === 'fill';
  return (
    <div
      role="group"
      aria-label="Puzzle"
      onMouseLeave={() => onHoverVoice?.(null)}
      style={{
        display: 'grid',
        // One column no wider than the panel (long option lists must not widen it)
        gridTemplateColumns: 'minmax(0, 1fr)',
        background: fill ? 'rgba(8, 8, 12, 0.72)' : 'rgba(12, 12, 18, 0.9)',
        ...(fill
          ? { flex: 1, minHeight: 0, gridTemplateRows: `repeat(${recipe.voices.length}, minmax(0, 1fr))` }
          : { flexShrink: 0, rowGap: 6, padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.08)' }),
      }}
    >
      {recipe.voices.map((voice, i) => {
        const option = pickedOption(voice, picks);
        const index = voice.options.indexOf(option);
        const step = (delta: number) => {
          const n = voice.options.length;
          onPick(voice.id, voice.options[(index + delta + n) % n]!.id);
        };
        return (
          <div
            key={voice.id}
            onMouseEnter={() => onHoverVoice?.(voice.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              minHeight: 0,
              ...(fill
                ? { padding: '3px 10px 3px 14px', borderTop: i > 0 ? '1px solid rgba(255,255,255,0.06)' : undefined }
                : { height: 30 }),
            }}
          >
            <span style={{ ...voiceLabelStyle, width: 52, flexShrink: 0 }}>{voice.label}</span>
            <button type="button" onClick={() => step(-1)} aria-label={`Previous ${voice.label}`} style={stepBtnStyle}>
              <Chevron dir="left" />
            </button>
            {fill ? (
              <NativePicker voice={voice} option={option} onPick={onPick} />
            ) : (
              <PopoverPicker voice={voice} option={option} onPick={onPick} />
            )}
            <button type="button" onClick={() => step(1)} aria-label={`Next ${voice.label}`} style={stepBtnStyle}>
              <Chevron dir="right" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface PickerProps {
  voice: RecipeVoice;
  option: RecipeOption;
  onPick: (voiceId: string, optionId: string) => void;
}

/** The picked option, and the genre it fits, dimmed. */
function OptionFace({ option }: { option: RecipeOption }) {
  return (
    <span
      style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 10px' }}
    >
      {option.label}
      {option.group && <span style={{ color: '#7d8292', marginLeft: 6, fontSize: '0.85em' }}>{option.group}</span>}
    </span>
  );
}

/** Phones: a transparent 16px native select over the face (the OS picker, and no zoom on iOS). */
function NativePicker({ voice, option, onPick }: PickerProps) {
  return (
    <span style={{ ...boxStyle, position: 'relative' }}>
      <OptionFace option={option} />
      <select
        aria-label={voice.label}
        value={option.id}
        onChange={(e) => {
          onPick(voice.id, e.target.value);
          e.currentTarget.blur();
        }}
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
        {groupOptions(voice).map(({ group, options }) => (
          <optgroup key={group} label={group}>
            {options.map((o) => (
              <option key={o.id} value={o.id} title={fitsText(o)}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </span>
  );
}

/** Desktop: a list grouped by genre, opening down over the code; hover shows what it fits. */
function PopoverPicker({ voice, option, onPick }: PickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // Show the picked option
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <span ref={rootRef} style={{ position: 'relative', flex: 1, minWidth: 0, height: '100%', display: 'flex' }}>
      <button
        type="button"
        aria-label={voice.label}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={fitsText(option)}
        onClick={() => setOpen((v) => !v)}
        style={{ ...boxStyle, cursor: 'pointer', font: 'inherit', fontSize: 13 }}
      >
        <OptionFace option={option} />
      </button>
      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label={voice.label}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(100% + 4px)',
            maxHeight: 320,
            overflowY: 'auto',
            zIndex: 30,
            padding: '4px 0',
            borderRadius: 8,
            background: 'rgba(16, 16, 22, 0.98)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
          }}
        >
          {groupOptions(voice).map(({ group, options }) => (
            <div key={group} role="group" aria-label={group}>
              <div style={groupHeaderStyle}>{group}</div>
              {options.map((o) => {
                const on = o.id === option.id;
                return (
                  <div
                    key={o.id}
                    role="option"
                    aria-selected={on}
                    title={fitsText(o)}
                    onClick={() => {
                      onPick(voice.id, o.id);
                      setOpen(false);
                    }}
                    className="cymal-puzzle-option"
                    style={{
                      padding: '5px 12px 5px 18px',
                      fontSize: 13,
                      cursor: 'pointer',
                      color: on ? '#CCFF00' : '#e4e6ec',
                      background: on ? 'rgba(204, 255, 0, 0.1)' : undefined,
                    }}
                  >
                    {o.label}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <style>{'.cymal-puzzle-option:hover{background:rgba(255,255,255,0.07)}'}</style>
    </span>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
    </svg>
  );
}

const voiceLabelStyle: CSSProperties = {
  color: '#8c91a0',
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 0.5,
  textTransform: 'uppercase',
  whiteSpace: 'nowrap',
};

const boxStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: '100%',
  maxHeight: 34,
  alignSelf: 'center',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 8,
  background: 'rgba(255, 255, 255, 0.05)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  color: '#f4f4f6',
  fontSize: 14,
  padding: 0,
};

const groupHeaderStyle: CSSProperties = {
  padding: '6px 12px 3px',
  color: '#7d8292',
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
};

const stepBtnStyle: CSSProperties = {
  width: 34,
  height: '100%',
  maxHeight: 34,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 8,
  border: '1px solid rgba(255, 255, 255, 0.1)',
  background: 'rgba(255, 255, 255, 0.04)',
  color: '#c4c7d0',
  cursor: 'pointer',
  touchAction: 'manipulation',
};
