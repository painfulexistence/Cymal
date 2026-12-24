/** The docs' texts with names filled in, in English. No imports: the doc tables use these too. */
export interface DocsTemplates {
  /** A note name with an octave: `{{name}}` (C♯4), `{{midi}}`. */
  note: string;
  /** A note name without an octave: `{{name}}`, `{{midi}}`. */
  noteNoOctave: string;
  /** A MIDI number: `{{token}}`, `{{name}}` (C♯4). */
  midi: string;
  /** A drum machine for `.bank()`: `{{name}}`. */
  bank: string;
  /** x / t / true in `.struct("…")`. */
  hit: string;
  /** A visual primitive with no text of its own. */
  visualPrimitive: string;
  /** A method of both music and visuals, on a chain of unknown kind: `{{music}}`, `{{visual}}`. */
  both: string;
}

export const EN_TEMPLATES: DocsTemplates = {
  note: 'The note {{name}}: MIDI {{midi}}. Higher octave numbers are higher; 4 is around middle C.',
  noteNoOctave: 'The note {{name}} (octave 3 when none is given): MIDI {{midi}}. Higher octave numbers are higher; 4 is around middle C.',
  midi: 'MIDI note {{token}}: {{name}}. 60 is middle C.',
  bank: 'Drum machine sound set: {{name}}. Its bd, sd, hh… replace the default kit.',
  hit: 'A hit: the pattern plays on this step. Steps with ~ (or f / 0) rest.',
  visualPrimitive: 'A visual primitive.',
  both: 'On music: {{music}}\nOn a visual: {{visual}}',
};

/** `template` with each `{{key}}` replaced by `values[key]`. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
}
