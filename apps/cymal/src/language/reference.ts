import { SYNTH_SOUNDS, VCSL_SOUNDS, type DocEntry, type PatternDocs } from '@cymal/pattern-editor';
import { CYMAL_LOCALES, type CymalLocale } from '../i18n';
import { REFERENCE_TEXT, type SectionId } from './referenceText';
import { FUNCTION_GROUPS, METHOD_GROUPS, SOURCE_GROUPS, VISUAL_GLOBAL_GROUPS, VISUAL_METHOD_GROUPS, type Group } from './sections';

/**
 * Cymal's language reference, built from the editor's docs: every name the editor completes or explains, with the
 * same signature, text and example, grouped as `sections.ts` says. LANGUAGE-REFERENCE.md (and LANGUAGE-REFERENCE.zh-TW.md, from the
 * docs in that language) is its rendered form, checked against this by a test, so the two cannot disagree.
 */

export interface RefEntry {
  /** The anchor in LANGUAGE-REFERENCE.md, e.g. `method-lpf`. */
  id: string;
  name: string;
  sig: string;
  text: string;
  example?: string;
}

export interface RefGroup {
  title: string;
  provisional: boolean;
  entries: RefEntry[];
}

export interface RefSection {
  id: SectionId;
  title: string;
  intro: string;
  /** Short entries without examples: rendered as a table. */
  compact?: boolean;
  groups: RefGroup[];
}

export interface Reference {
  /** The language the docs given to `buildReference` are in. */
  locale: CymalLocale;
  sections: RefSection[];
  /** Documented names no group lists: each must be given one in `sections.ts`. */
  ungrouped: string[];
  /** Names a group lists that are not documented. */
  unknown: string[];
}

/** The sounds Cymal loads, by where they come from (the lists `CYMAL_SOUNDS` is made of). */
export interface SoundSources {
  drums: readonly string[];
  bass: readonly string[];
}

/** An id safe in a URL fragment: letters, digits, `.` and `_` as they are; any other character by its code point (`~` → `u7e`). */
function slug(name: string): string {
  return [...name].map((c) => (/[A-Za-z0-9._]/.test(c) ? c : `u${c.codePointAt(0)!.toString(16)}`)).join('');
}

/** The reference of `docs`, in their language (`docs.locale`; English when Cymal has no reference in it). */
export function buildReference(docs: PatternDocs, sounds: SoundSources): Reference {
  const locale: CymalLocale = (CYMAL_LOCALES as readonly string[]).includes(docs.locale) ? (docs.locale as CymalLocale) : 'en';
  const t = REFERENCE_TEXT[locale];
  const title = (g: Group) => (t.groups as Record<string, string>)[g.title] ?? g.title;
  const ungrouped: string[] = [];
  const unknown: string[] = [];

  /** Groups `table` as `groups` lists it, noting what either side lacks. */
  const grouped = (prefix: string, label: string, table: Record<string, DocEntry>, groups: readonly Group[]): RefGroup[] => {
    const listed = new Set(groups.flatMap((g) => g.names));
    for (const name of Object.keys(table)) if (!listed.has(name)) ungrouped.push(`${label} ${name}`);
    return groups.map((g) => ({
      title: title(g),
      provisional: Boolean(g.provisional),
      entries: g.names.flatMap((name) => {
        const doc = table[name];
        if (!doc) {
          unknown.push(`${label} ${name}`);
          return [];
        }
        return [{ id: `${prefix}-${slug(name)}`, name, sig: doc.sig, text: doc.text, example: doc.example }];
      }),
    }));
  };

  // Mini-notation: a pair of brackets is one entry
  const mini: RefEntry[] = [];
  for (const [symbol, doc] of Object.entries(docs.miniNotation)) {
    const same = mini.find((e) => e.sig === doc.sig && e.text === doc.text);
    if (same) same.name += ` ${symbol}`;
    else mini.push({ id: `mini-${slug(symbol)}`, name: symbol, sig: doc.sig, text: doc.text, example: doc.example });
  }

  // Sounds: the ones Cymal loads, documented or not
  const offered = new Set([...Object.keys(docs.sounds), ...docs.moreSounds]);
  const soundGroups: Group[] = [
    { title: t.sounds.drums, names: sounds.drums.filter((n) => offered.has(n)) },
    { title: t.sounds.bass, names: sounds.bass.filter((n) => offered.has(n)) },
    { title: t.sounds.synths, names: SYNTH_SOUNDS.filter((n) => offered.has(n)) },
    { title: t.sounds.piano, names: offered.has('piano') ? ['piano'] : [] },
    { title: t.sounds.vcsl, names: VCSL_SOUNDS.filter((n) => offered.has(n)) },
  ];
  const soundTable: Record<string, DocEntry> = Object.fromEntries(
    [...offered].map((name) => [name, docs.sounds[name] ?? { sig: name, text: '' }]),
  );
  const bankTable: Record<string, DocEntry> = Object.fromEntries(docs.banks.map((name) => [name, docs.bankEntry(name) ?? { sig: name, text: '' }]));

  const { fx, fields } = docs;
  const globals: Record<string, DocEntry> = {
    ...docs.globals,
    ...Object.fromEntries(Object.entries(fields.music).map(([k, d]) => [`m.${k}`, d])),
    ...Object.fromEntries(Object.entries(fields.visual).map(([k, d]) => [`v.${k}`, d])),
    ...Object.fromEntries(Object.entries(fields.source).map(([k, d]) => [`s0.${k}`, d])),
  };
  const head = (id: SectionId) => ({ id, ...t.sections[id] });

  const sections: RefSection[] = [
    {
      ...head('functions'),
      groups: grouped('fn', 'function', docs.functions, FUNCTION_GROUPS),
    },
    {
      ...head('methods'),
      groups: grouped('method', 'method', docs.methods, METHOD_GROUPS),
    },
    {
      ...head('mini-notation'),
      groups: [{ title: t.symbols, provisional: false, entries: mini }],
    },
    {
      ...head('scales'),
      compact: true,
      groups: [
        {
          title: t.scales,
          provisional: false,
          entries: Object.entries(docs.scales).map(([name, text]) => ({ id: `scale-${slug(name)}`, name, sig: name, text })),
        },
      ],
    },
    {
      ...head('sounds'),
      compact: true,
      groups: [
        ...grouped('sound', 'sound', soundTable, soundGroups).filter((g) => g.entries.length > 0),
        ...grouped('bank', 'bank', bankTable, [{ title: t.banks, names: docs.banks }]).filter((g) => g.entries.length > 0),
      ],
    },
    {
      ...head('visual-globals'),
      groups: grouped('global', 'global', globals, VISUAL_GLOBAL_GROUPS),
    },
    {
      ...head('visual-sources'),
      groups: grouped('source', 'source', fx.sources, SOURCE_GROUPS),
    },
    {
      ...head('visual-methods'),
      groups: grouped('visual', 'visual method', fx.methods, VISUAL_METHOD_GROUPS),
    },
  ];
  return { locale, sections, ungrouped, unknown };
}

/** The command that writes LANGUAGE-REFERENCE.md and its translations again. */
export const REFERENCE_COMMAND = 'pnpm --filter @cymal/playground reference';

function cell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

export function renderReference(ref: Reference): string {
  const t = REFERENCE_TEXT[ref.locale];
  const others = CYMAL_LOCALES.filter((l) => l !== ref.locale).map((l) => `[${REFERENCE_TEXT[l].name}](${REFERENCE_TEXT[l].file})`);
  const out: string[] = [
    `# ${t.title}`,
    '',
    `<!-- ${t.generated.replace('{{command}}', REFERENCE_COMMAND)} -->`,
    '',
    `${t.otherLanguages}${t.colon}${others.join(' · ')}`,
    '',
    t.intro,
    '',
    `## ${t.contents}`,
    '',
    `- [${t.stabilityTitle}](#stability)`,
    `- [${t.snippetTitle}](#snippets)`,
    ...ref.sections.map((s) => `- [${s.title}](#${s.id})`),
    '',
    '<a id="stability"></a>',
    '',
    `## ${t.stabilityTitle}`,
    '',
    ...t.stability.map((line) => `- ${line}`),
    '',
    '<a id="snippets"></a>',
    '',
    `## ${t.snippetTitle}`,
    '',
    t.snippetIntro,
    '',
    ...t.snippet.map((line) => `- ${line}`),
    '',
  ];
  for (const section of ref.sections) {
    out.push(`<a id="${section.id}"></a>`, '', `## ${section.title}`, '', section.intro, '');
    for (const group of section.groups) {
      out.push(`### ${group.title}${group.provisional ? ` *(${t.provisional})*` : ''}`, '');
      if (section.compact) {
        // names without a description go on one line after the table
        const described = group.entries.filter((e) => e.text);
        const bare = group.entries.filter((e) => !e.text);
        if (described.length > 0) {
          out.push(`| ${t.columnName} | ${t.columnWhat} |`, '| --- | --- |');
          for (const e of described) out.push(`| <a id="${e.id}"></a>\`${cell(e.sig)}\` | ${cell(e.text)} |`);
          out.push('');
        }
        if (bare.length > 0) {
          const names = bare.map((e) => `<a id="${e.id}"></a>\`${e.sig}\``).join(', ');
          out.push(`${described.length > 0 ? t.alsoAvailable : t.available}${t.colon}${names}${t.period}`, '');
        }
        continue;
      }
      for (const e of group.entries) {
        out.push(`- <a id="${e.id}"></a>**\`${e.sig}\`**${t.colon}${e.text}`);
        if (e.example) out.push('', '  ```js', ...e.example.split('\n').map((line) => `  ${line}`), '  ```');
        out.push('');
      }
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}
