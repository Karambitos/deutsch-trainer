import a1 from '../vocabulary/A1.json';
import a2 from '../vocabulary/A2.json';
import b1 from '../vocabulary/B1.json';
import b2 from '../vocabulary/B2.json';
import c1 from '../vocabulary/C1.json';
import c2 from '../vocabulary/C2.json';
import unclassified from '../vocabulary/unclassified.json';
import index from '../vocabulary/index.json';

const authoredFiles = import.meta.glob<Record<string, Example[]>>('../vocabulary/examples/*.json', {
  eager: true, import: 'default',
});
const authoredById = Object.assign({}, ...Object.values(authoredFiles)) as Record<string, Example[]>;

export const cefrLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
type Level = typeof cefrLevels[number];
export type Scope = 'all' | 'unclassified' | Level;
type Forms = Record<'praesens3sg' | 'praeteritum3sg' | 'partizipII' | 'auxiliary', string[]>;

interface FormVariant extends Forms {
  id: string;
  label: string;
  usage: string;
  senseIds: string[];
  origin: string;
}

export interface Example {
  id: string;
  de: string;
  uk: string;
  category: string;
  origin: string;
  tense: string;
  senseId: string | null;
}

interface DatasetEntry {
  id: string;
  type: string;
  de: string;
  level: string | null;
  translations: { source: string[]; primary: string; alternatives: string[] };
  article: string | null;
  plural: string | null;
  forms: Forms;
  formVariants: FormVariant[];
  separablePrefix: string | null;
  reflexive: string | null;
  senses: unknown[];
  examples: Example[];
  notes: string[];
  tags: string[];
  reverseTranslationWarnings: { uk: string; alsoMatches: string[] }[];
  corrections: { field: string; sourceValue: string; issue: string; suggestion: string }[];
  source: { pages: number[]; rawIds: string[]; originalText: string; sourceLevels: string[]; formsOrigin: string };
  needsReview: boolean;
  reviewReasons: string[];
}

export type Entry = Pick<DatasetEntry, 'id' | 'de' | 'forms' | 'formVariants' | 'separablePrefix' |
  'reflexive' | 'examples' | 'reverseTranslationWarnings' | 'corrections' | 'needsReview' | 'reviewReasons'>
  & { level: Level | null; translations: DatasetEntry['translations']; source: Pick<DatasetEntry['source'], 'pages' | 'rawIds'> };

const corrections: Record<string, string[]> = {
  'verb-sinken': ['опускатися', 'тонути'],
  'verb-rinnen': ['струменіти', 'текти', 'точитися'],
};

function mergeExamples(source: Example[], authored: Example[]) {
  const seen = new Set(source.map(example => sentenceKey(example.de)));
  return [...source, ...authored.filter(example => {
    const key = sentenceKey(example.de);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  })];
}

function sentenceKey(sentence: string) {
  return sentence.normalize('NFC').trim().replace(/\s+/gu, ' ').replace(/[.!?]+$/, '').toLocaleLowerCase('de');
}

export function rotatingExample(examples: Entry['examples'], attempts: number): Example | undefined {
  return examples.length ? examples[attempts % examples.length] : undefined;
}

function toEntry(entry: DatasetEntry, level: Level | null): Entry {
  const excluded = new Set(entry.corrections.filter(item => item.field === 'translation').map(item => item.sourceValue));
  const { primary, alternatives } = entry.translations;
  if (entry.id === 'verb-treffen') excluded.add('зустрічатися'); // Reflexive sense belongs to sich treffen.
  const translations = corrections[entry.id] ?? [...new Set([primary, ...alternatives])].filter(text => !excluded.has(text));
  const { id, de, forms, formVariants, separablePrefix, reflexive, examples, reverseTranslationWarnings, source } = entry;
  return {
    id, de, level, forms, formVariants, separablePrefix, reflexive,
    examples: mergeExamples(examples, authoredById[id] ?? []), reverseTranslationWarnings,
    translations: { source: entry.translations.source, primary: translations[0], alternatives: translations.slice(1) },
    needsReview: entry.needsReview, reviewReasons: entry.reviewReasons, corrections: entry.corrections,
    source: { pages: source.pages, rawIds: source.rawIds },
  };
}

const files: ReadonlyArray<readonly [{ entries: DatasetEntry[] }, Level | null]> = [
  [a1, 'A1'], [a2, 'A2'], [b1, 'B1'], [b2, 'B2'], [c1, 'C1'], [c2, 'C2'], [unclassified, null],
] as const;
export const vocabulary = files.flatMap(([file, level]) => file.entries.map(entry => toEntry(entry, level)));
export const datasetVersion = index.datasetVersion;
export const scopes: Scope[] = ['all', ...cefrLevels, 'unclassified'];
export const scoped = (scope: Scope) => vocabulary.filter(entry => scope === 'all' || (entry.level ?? 'unclassified') === scope);
export const construction = (entry: Entry) => entry.de;

export const learningTranslations = (entry: Entry) => [entry.translations.primary, ...entry.translations.alternatives];

const unique = (values: string[]) => [...new Set(values)];
export function formAnswers(entry: Entry, form: keyof Forms) {
  const forms = [...entry.forms[form], ...entry.formVariants.flatMap(variant => variant[form])];
  if (entry.id === 'verb-backen' && form === 'praeteritum3sg') return unique(['backte', ...forms]);
  return unique(forms);
}

export function perfectAnswers(entry: Entry) {
  return unique([entry.forms, ...entry.formVariants].flatMap(({ auxiliary, partizipII }) => {
    if (partizipII.length === 1) return auxiliary.map(aux => `${aux} ${partizipII[0]}`);
    if (auxiliary.length === 1) return partizipII.map(participle => `${auxiliary[0]} ${participle}`);
    // Two independent lists cannot establish which pairs are valid.
    return [];
  }));
}
