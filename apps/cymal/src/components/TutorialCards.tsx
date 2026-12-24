import { Fragment, useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useRecipeNames, type RecipeNaming } from '../locales/recipeNames';
import { pickedOption, type Recipe, type RecipeOption, type RecipePicks, type RecipeVoice } from '../recipes';

interface TutorialCardsProps {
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

/** Options of a voice grouped by the genre they fit, in their order ('' for options without one, e.g. Off). */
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

/** The "Fits" tooltip of an option: the genre it fits, in Cymal's language. */
function useFitsText(): (o: RecipeOption) => string | undefined {
  const { t } = useTranslation('tutorial');
  const names = useRecipeNames();
  return (o) => (o.group ? t('fits', { genre: names.group(o.group) }) : undefined);
}

/** Tutorial mode: pick one option per voice; the song code is generated from the picks. */
export function TutorialCards({ recipe, picks, onPick: pickOption, onHoverVoice, layout }: TutorialCardsProps) {
  const { t } = useTranslation('tutorial');
  const names = useRecipeNames();
  const fill = layout === 'fill';
  // Where the pointer was at the last pick. When an option list closes, the row now under the
  // still pointer gets a mouse event of its own; that must not move the tint off the voice just
  // picked, so a row takes the tint only once the pointer has really moved.
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const pickPointRef = useRef<{ x: number; y: number } | null>(null);
  const onPick = (voiceId: string, optionId: string) => {
    pickPointRef.current = pointerRef.current;
    pickOption(voiceId, optionId);
  };
  const onRowPointer = (voiceId: string, e: ReactMouseEvent) => {
    const point = { x: e.clientX, y: e.clientY };
    pointerRef.current = point;
    const since = pickPointRef.current;
    if (since && Math.hypot(point.x - since.x, point.y - since.y) < 4) return;
    pickPointRef.current = null;
    onHoverVoice?.(voiceId);
  };
  return (
    <div
      role="group"
      aria-label={t('tutorial')}
      onMouseLeave={() => {
        pickPointRef.current = null;
        onHoverVoice?.(null);
      }}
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
      {recipe.voices.map((voice) => {
        const option = pickedOption(voice, picks);
        const index = voice.options.indexOf(option);
        const voiceName = names.voice(voice);
        const step = (delta: number) => {
          const n = voice.options.length;
          onPick(voice.id, voice.options[(index + delta + n) % n]!.id);
        };
        return (
          <div
            key={voice.id}
            onMouseMove={onHoverVoice && ((e) => onRowPointer(voice.id, e))}
            style={{
              // Label and control together, with the same margin on both sides
              display: 'grid',
              gridTemplateColumns: `${LABEL_WIDTH}px minmax(0, 1fr)`,
              alignItems: 'center',
              columnGap: 8,
              minHeight: 0,
              ...(fill ? { padding: '3px 14px' } : { height: 30 }),
            }}
          >
            <span style={voiceLabelStyle}>{voiceName}</span>
            {/* One control: its ends step through the options, its middle opens the list */}
            <div style={controlStyle}>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label={t('previous', { voice: voiceName })}
                className="cymal-tutorial-step"
                style={stepBtnStyle}
              >
                <Chevron dir="left" />
              </button>
              {fill ? (
                <NativePicker voice={voice} option={option} onPick={onPick} />
              ) : (
                <PopoverPicker voice={voice} option={option} onPick={onPick} />
              )}
              <button
                type="button"
                onClick={() => step(1)}
                aria-label={t('next', { voice: voiceName })}
                className="cymal-tutorial-step"
                style={stepBtnStyle}
              >
                <Chevron dir="right" />
              </button>
            </div>
          </div>
        );
      })}
      <style>{'.cymal-tutorial-step:hover{color:#e4e6ec}.cymal-tutorial-step:active{color:#CCFF00}'}</style>
    </div>
  );
}

interface PickerProps {
  voice: RecipeVoice;
  option: RecipeOption;
  onPick: (voiceId: string, optionId: string) => void;
}

/** The picked option, and the genre it fits, dimmed. */
function OptionFace({ voice, option, names }: { voice: RecipeVoice; option: RecipeOption; names: RecipeNaming }) {
  return (
    <span
      style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 4px' }}
    >
      {names.option(voice, option)}
      {option.group && (
        <span style={{ color: '#7d8292', marginLeft: 6, fontSize: '0.85em' }}>{names.group(option.group)}</span>
      )}
    </span>
  );
}

/** Phones: a transparent 16px native select over the face (the OS picker, and no zoom on iOS). */
function NativePicker({ voice, option, onPick }: PickerProps) {
  const names = useRecipeNames();
  const fitsText = useFitsText();
  return (
    <span style={{ ...boxStyle, position: 'relative' }}>
      <OptionFace voice={voice} option={option} names={names} />
      <select
        aria-label={names.voice(voice)}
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
        {groupOptions(voice).map(({ group, options }) => {
          const items = options.map((o) => (
            <option key={o.id} value={o.id} title={fitsText(o)}>
              {names.option(voice, o)}
            </option>
          ));
          return group ? (
            <optgroup key={group} label={names.group(group)}>
              {items}
            </optgroup>
          ) : (
            <Fragment key="">{items}</Fragment>
          );
        })}
      </select>
    </span>
  );
}

/** Desktop: a list grouped by genre, opening down over the code; hover shows what it fits. */
function PopoverPicker({ voice, option, onPick }: PickerProps) {
  const names = useRecipeNames();
  const fitsText = useFitsText();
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
        aria-label={names.voice(voice)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={fitsText(option)}
        onClick={() => setOpen((v) => !v)}
        style={{ ...boxStyle, cursor: 'pointer', font: 'inherit', fontSize: 13 }}
      >
        <OptionFace voice={voice} option={option} names={names} />
      </button>
      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label={names.voice(voice)}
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
            <div key={group} role="group" aria-label={group ? names.group(group) : undefined}>
              {group && <div style={groupHeaderStyle}>{names.group(group)}</div>}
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
                    className="cymal-tutorial-option"
                    style={{
                      padding: '5px 12px 5px 18px',
                      fontSize: 13,
                      cursor: 'pointer',
                      color: on ? '#CCFF00' : '#e4e6ec',
                      background: on ? 'rgba(204, 255, 0, 0.1)' : undefined,
                    }}
                  >
                    {names.option(voice, o)}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <style>{'.cymal-tutorial-option:hover{background:rgba(255,255,255,0.07)}'}</style>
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

/** Fits the longest part name (CHORDS). */
const LABEL_WIDTH = 52;

/** A row's control: one quiet pill holding the two step ends and the picked option. */
const controlStyle: CSSProperties = {
  display: 'flex',
  minWidth: 0,
  height: '100%',
  maxHeight: 34,
  borderRadius: 10,
  background: 'rgba(255, 255, 255, 0.06)',
};

/** The picked option inside the control (no box of its own). */
const boxStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 'none',
  background: 'transparent',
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

/** A step end of the control: just a dim chevron, with the control's full height to tap. */
const stepBtnStyle: CSSProperties = {
  width: 30,
  flexShrink: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: 'none',
  borderRadius: 10,
  background: 'transparent',
  color: '#7d8292',
  cursor: 'pointer',
  padding: 0,
  touchAction: 'manipulation',
};
