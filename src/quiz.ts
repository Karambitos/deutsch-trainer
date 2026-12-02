import { construction, formAnswers, learningTranslations, perfectAnswers, rotatingExample, vocabulary, type Entry, type Example } from './vocabulary';
import type { Exercise, Progress } from './review';

export const levels = ['Значення', 'Präsens', 'Präteritum', 'Perfekt', 'Реальні речення', 'Автоматизм'];
export type Direction = 'de-uk' | 'uk-de' | 'mixed';
export type Length = 5 | 10 | 20 | 'all' | 'both';
export interface Question {
  entry: Entry;
  type: Exercise;
  prompt: string;
  answers: string[];
  options?: string[];
  rule?: string;
  example?: Example;
}

export const normalize = (value: string) => value.trim().normalize('NFC').replace(/\s+/gu, ' ').toLocaleLowerCase('de');
export const acceptsAnswer = (question: Pick<Question, 'answers'>, value: string) =>
  question.answers.some(answer => normalize(answer) === normalize(value));

function shuffle<T>(items: T[], random: () => number) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

const entriesById = new Map(vocabulary.map(entry => [entry.id, entry]));
const reverse = new Map<string, Set<string>>();
for (const entry of vocabulary) {
  for (const translation of learningTranslations(entry)) {
    const key = normalize(translation);
    const matches = reverse.get(key) ?? new Set<string>();
    matches.add(entry.id);
    for (const warning of entry.reverseTranslationWarnings) {
      if (normalize(warning.uk) === key) {
        for (const id of warning.alsoMatches) if (entriesById.has(id)) matches.add(id);
      }
    }
    reverse.set(key, matches);
  }
}

function question(entry: Entry, type: Exercise, random: () => number, pool: Entry[], attempts: number): Question | undefined {
  const example = rotatingExample(entry.examples, attempts);
  const base = { entry, type, example };
  const translations = learningTranslations(entry);
  const translation = translations[attempts % translations.length];
  if (type === 'de-uk') {
    const answers = [translation, ...translations.filter(item => item !== translation)];
    const correct = new Set(answers.map(normalize));
    const distractors: string[] = [];
    const excluded = new Set(correct);
    for (const candidate of shuffle(pool, random)) {
      const meanings = learningTranslations(candidate);
      if (candidate.id === entry.id || meanings.some(item => excluded.has(normalize(item))
        || reverse.get(normalize(item))?.has(entry.id))
        || entry.reverseTranslationWarnings.some(warning => warning.alsoMatches.includes(candidate.id))) continue;
      distractors.push(meanings[0]);
      for (const item of meanings) excluded.add(normalize(item));
      if (distractors.length === 3) break;
    }
    const options = shuffle([translation, ...distractors], random);
    return { ...base, prompt: construction(entry), answers, options };
  }
  if (type === 'uk-de') {
    const matches = reverse.get(normalize(translation))!;
    const answers = [...new Set([entry.de, ...[...matches].map(id => entriesById.get(id)!.de)])];
    const distractors = shuffle(pool.filter(item => !matches.has(item.id)), random)
      .map(construction).filter(word => !answers.includes(word));
    const options = shuffle([...answers, ...[...new Set(distractors)].slice(0, Math.max(0, 4 - answers.length))], random);
    return { ...base, prompt: translation, answers, options };
  }
  if (type === 'sentence') return example && { ...base, prompt: example.uk, answers: [example.de], example };
  if (type === 'completion') {
    const forms = new Set(formAnswers(entry, 'partizipII'));
    const matches = entry.examples.flatMap(candidate => {
      const match = /^(.*\s)([^\s]+?)([.!?])?$/u.exec(candidate.de);
      return match && forms.has(match[2]) ? [{ candidate, match }] : [];
    });
    if (!matches.length) return;
    const { candidate, match } = matches[attempts % matches.length];
    return { ...base, prompt: `${match[1]}___${match[3] ?? ''}`, answers: [match[2]], example: candidate };
  }
  if (type === 'reflexive') {
    if (entry.reflexive !== 'required') return;
    return { ...base, prompt: `${entry.de} · ich → ___`, answers: ['mich'], rule: 'З ich у цьому дієслові вживаємо mich.' };
  }
  if (type === 'perfect') {
    const answers = perfectAnswers(entry);
    if (!answers.length) return;
    return { ...base, prompt: entry.de, answers };
  }
  if (type === 'present' || type === 'preterite') {
    const form = type === 'present' ? 'praesens3sg' : 'praeteritum3sg';
    const answers = formAnswers(entry, form);
    if (!answers.length) return;
    return { ...base, prompt: entry.de, answers };
  }
}

export function createSession(
  pool: Entry[], level: number, direction: Direction, length: Length,
  progress: Progress[] = [], now = Date.now(), random = Math.random, mistakes = false,
): Question[] {
  const history = new Map(progress.map(row => [`${row.id}:${row.exercise}`, row]));
  const relevant = progress.filter(row => row.priority > 0 || row.due <= now);
  const mistakeRows = relevant.filter(row => row.priority > 0 && row.incorrect > 0);
  const weights = new Map<string, number>();
  for (const row of relevant) {
    weights.set(row.id, (weights.get(row.id) ?? 0) + row.priority * 3 + Number(row.due <= now));
  }
  const types: Exercise[] = ['de-uk', 'uk-de', 'present', 'preterite', 'perfect', 'sentence', 'completion', 'reflexive'];
  const levelsByExercise = [undefined, 'present', 'preterite', 'perfect', 'sentence'] as const;
  const build = (entry: Entry, type: Exercise) => {
    const row = history.get(`${entry.id}:${type}`);
    return question(entry, type, random, pool, row ? row.correct + row.incorrect : 0);
  };
  let ordered = shuffle(pool, random).filter(entry => !mistakes || mistakeRows.some(row => row.id === entry.id));
  if (level === 6 || typeof length === 'number') {
    ordered = ordered.map(entry => ({
      entry,
      rank: -Math.log(Math.max(random(), Number.MIN_VALUE)) / (1 + (weights.get(entry.id) ?? 0)),
    })).sort((a, b) => a.rank - b.rank).map(item => item.entry);
  }
  if (level === 1 && length === 'both') {
    return shuffle(ordered.flatMap(entry => [build(entry, 'de-uk')!, build(entry, 'uk-de')!]), random);
  }
  const result: Question[] = [];
  if (level === 5) {
    const rounds: Question[][] = [];
    for (const entry of ordered) {
      const row = history.get(`${entry.id}:sentence`);
      const attempts = row ? row.correct + row.incorrect : 0;
      for (let offset = 0; offset < entry.examples.length; offset++) {
        const example = rotatingExample(entry.examples, attempts + offset)!;
        (rounds[offset] ??= []).push({ entry, type: 'sentence', prompt: example.uk, answers: [example.de], example });
      }
    }
    const examples = rounds.flat();
    return typeof length === 'number' ? examples.slice(0, length) : examples;
  }
  const activityCounts = new Map<Exercise, number>();
  for (const entry of ordered) {
    const type = levelsByExercise[level - 1] ?? (direction === 'mixed' ? (result.length % 2 ? 'uk-de' : 'de-uk') : direction);
    const preferred = mistakes ? mistakeRows.filter(row => row.id === entry.id).sort((a, b) => b.priority - a.priority).map(row => row.exercise) : [];
    const balanced = [...types].sort((a, b) => (activityCounts.get(a) ?? 0) - (activityCounts.get(b) ?? 0));
    const reflexive: Exercise[] = entry.reflexive === 'required' && !activityCounts.has('reflexive') ? ['reflexive'] : [];
    const choices = level === 6 ? new Set([...preferred, ...reflexive, ...balanced]) : [type];
    for (const choice of choices) {
      const generated = build(entry, choice);
      if (!generated) continue;
      result.push(generated);
      activityCounts.set(choice, (activityCounts.get(choice) ?? 0) + 1);
      break;
    }
    if (result.length === length) break;
  }
  return result;
}
