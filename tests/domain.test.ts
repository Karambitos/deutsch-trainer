import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import index from '../vocabulary/index.json';
import { formAnswers, learningTranslations, perfectAnswers, scoped, scopes, vocabulary } from '../src/vocabulary';
import { acceptsAnswer, createSession } from '../src/quiz';
import { DAY, schedule } from '../src/review';
import { vocabulary as constructions, scoped as legacyScoped } from '../src/constructions';
import { createSession as constructionSession } from '../src/constructionQuiz';
import { eligibleCards, scheduleCard } from '../src/flashcardReview';
import { makeBackup, TrainerDatabase, validateBackup } from '../src/database';

const byId = (id: string) => vocabulary.find(entry => entry.id === id)!;
const rng = () => 0.4;
const legacyId = 'bitten-um-A';
const sinken = byId('verb-sinken');

describe('published vocabulary', () => {
  it('keeps every ID, level, and the 23 source examples', () => {
    expect(vocabulary).toHaveLength(189);
    expect(new Set(vocabulary.map(entry => entry.id)).size).toBe(189);
    expect(scopes.slice(1).map(scope => scoped(scope).length)).toEqual(index.files.map(file => file.entryCount));
    expect(vocabulary.flatMap(entry => entry.examples).filter(example => example.origin === 'source')).toHaveLength(23);
    expect(vocabulary.filter(entry => entry.needsReview)).toHaveLength(2);
    expect(vocabulary.every(entry => entry.translations.primary && entry.source.pages.length)).toBe(true);
    expect(vocabulary.every(entry => entry.examples.length >= 3)).toBe(true);
  });

  it('keeps source translations for traceability and excludes known errors from answers', () => {
    const rinnen = byId('verb-rinnen');
    expect(learningTranslations(sinken)).toEqual(['опускатися', 'тонути']);
    expect(learningTranslations(rinnen)).toEqual(['струменіти', 'текти', 'точитися']);
    expect(sinken.translations.source).toContain('опускати');
    expect(rinnen.translations.source).toContain('струминитися');
    expect(learningTranslations(byId('verb-nennen'))).toEqual(['називати']);
    for (const id of ['verb-sinken', 'verb-rinnen', 'verb-nennen']) {
      const entry = byId(id);
      const [question] = createSession([entry], 1, 'de-uk', 'all');
      for (const correction of entry.corrections) expect(acceptsAnswer(question, correction.sourceValue)).toBe(false);
    }
  });

  it('accepts corrected and variant forms without cross-pairing auxiliaries', () => {
    expect(formAnswers(byId('verb-backen'), 'praeteritum3sg')).toEqual(['backte', 'buk']);
    const [question] = createSession([byId('verb-erschrecken')], 4, 'mixed', 'all');
    expect(question.answers).toEqual(['sein erschrocken', 'haben erschreckt']);
    expect(acceptsAnswer(question, ' SEIN   erschrocken ')).toBe(true);
    expect(acceptsAnswer(question, 'haben erschrocken')).toBe(false);
    expect(perfectAnswers(byId('verb-fahren'))).toEqual(['haben gefahren', 'sein gefahren']);
  });
});

describe('quiz sessions', () => {
  it.each(['de-uk', 'uk-de', 'mixed'] as const)('covers all entries in %s', direction => {
    const questions = createSession(vocabulary, 1, direction, 'all', [], 0, rng);
    expect(questions).toHaveLength(189);
    expect(new Set(questions.map(question => question.entry.id)).size).toBe(189);
    expect(new Set(questions.map(question => question.type)).size).toBe(direction === 'mixed' ? 2 : 1);
    for (const question of questions) {
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options).size).toBe(4);
      expect(question.options?.some(option => acceptsAnswer(question, option))).toBe(true);
    }
  });

  it('covers both directions exactly once per selected entry', () => {
    const questions = createSession(vocabulary, 1, 'de-uk', 'both', [], 0, rng);
    expect(questions).toHaveLength(378);
    expect(new Set(questions.map(question => `${question.entry.id}:${question.type}`)).size).toBe(378);
  });

  it.each([5, 10, 20] as const)('respects short session length %d', length => {
    expect(createSession(scoped('A1'), 1, 'mixed', length, [], 0, rng)).toHaveLength(length);
  });

  it('accepts every matching German answer even if it is in another level', () => {
    const entry = byId('verb-fliessen');
    const [question] = createSession([entry], 1, 'uk-de', 'all', [], 0, rng);
    expect(question.prompt).toBe('текти');
    expect(question.options).toEqual(expect.arrayContaining(['fließen', 'rinnen']));
    expect(acceptsAnswer(question, 'rinnen')).toBe(true);
    expect(acceptsAnswer(question, 'fließen')).toBe(true);
  });

  it('rotates a translation by attempts and keeps the vocabulary ID and exercise', () => {
    const [first] = createSession([sinken], 1, 'uk-de', 'all', [], 0, rng);
    const attempt = schedule(first.entry.id, first.type, false, 0);
    const [second] = createSession([sinken], 1, 'uk-de', 'all', [attempt], 0, rng);
    expect([first.prompt, second.prompt]).toEqual(['опускатися', 'тонути']);
    expect(second.entry.id).toBe(first.entry.id);
    expect(second.type).toBe(first.type);
    const [germanFirst] = createSession([sinken], 1, 'de-uk', 'all', [attempt], 0, rng);
    expect(germanFirst.answers).toEqual(['опускатися', 'тонути']);
  });

  it('uses all distinct examples in a full sentence session and rotates short sessions', () => {
    expect(createSession(scoped('C1'), 5, 'mixed', 'all')).toHaveLength(66);
    const first = createSession([sinken], 5, 'mixed', 5)[0];
    const next = createSession([sinken], 5, 'mixed', 5, [schedule(sinken.id, 'sentence', true, 0)])[0];
    expect(first.example).toEqual(sinken.examples[0]);
    expect(next.example).toEqual(sinken.examples[1]);
    const originals = vocabulary.flatMap(entry => entry.examples.map(example => example.id)).sort();
    const examples = createSession(vocabulary, 5, 'mixed', 'all').map(question => question.example!.id).sort();
    expect(examples).toEqual(originals);
    for (const level of [2, 3, 4]) expect(createSession(vocabulary, level, 'mixed', 'all')).toHaveLength(189);
    const mixed = createSession(vocabulary, 6, 'mixed', 'all', [], 0, rng);
    expect(new Set(mixed.map(question => question.type)).size).toBe(8);
    expect(new Set(mixed.map(question => question.entry.id)).size).toBe(189);
  });

  it('offers the reflexive exercise even when its only eligible entry comes first', () => {
    const [question] = createSession([byId('verb-sich-wenden')], 6, 'mixed', 'all', [], 0, rng);
    expect(question).toMatchObject({ type: 'reflexive', answers: ['mich'] });
  });

  it('repeats the failed exercise on the same ID within the level', () => {
    const missed = schedule(sinken.id, 'perfect', false, 0);
    expect(createSession(scoped('B1'), 6, 'mixed', 'all', [missed], 0, rng, true))
      .toEqual([expect.objectContaining({ entry: sinken, type: 'perfect' })]);
    expect(createSession(scoped('A1'), 6, 'mixed', 'all', [missed], 0, rng, true)).toEqual([]);
  });
});

describe('progress persistence', () => {
  it('uses ten minutes after errors and increasing day intervals after success', () => {
    const wrong = schedule(sinken.id, 'uk-de', false, 0);
    expect(wrong).toMatchObject({ incorrect: 1, priority: 2, streak: 0, due: 600_000 });
    const first = schedule(sinken.id, 'uk-de', true, wrong.due, wrong);
    expect(first).toMatchObject({ incorrect: 1, correct: 1, priority: 1, streak: 1, due: wrong.due + DAY });
    expect(schedule(sinken.id, 'uk-de', true, first.due, first)).toMatchObject({ priority: 0, streak: 2, due: first.due + 2 * DAY });
  });

  it('validates current and old backup formats', () => {
    const old = schedule(legacyId, 'prep-choice', true, 0);
    const fresh = schedule(sinken.id, 'perfect', false, 0);
    expect(validateBackup({ format: 'deutsch-trainer', version: 1, scope: 'priority', progress: [old] }))
      .toMatchObject({ scope: 'all', constructionScope: 'priority', progress: [old] });
    expect(validateBackup(makeBackup([old, fresh], 'B2'))).toMatchObject({ scope: 'B2', progress: [old, fresh] });
    expect(() => validateBackup(makeBackup([old, old], 'all'))).toThrow();
    expect(() => validateBackup(makeBackup([{ ...fresh, id: 'verb-missing' }], 'all'))).toThrow();
    expect(() => validateBackup(makeBackup([{ ...fresh, exercise: 'case' }], 'all'))).toThrow();
  });

  it.each([1, 2, 3])('keeps historical exercises through schema migration from %d', async version => {
    const name = `migration-test-${version}`;
    const old = new Dexie(name);
    old.version(version).stores({ progress: version === 1 ? '[id+exercise],id,due' : '[id+exercise],id,due,priority', settings: 'key' });
    const row = schedule(legacyId, 'uk-de', false, 1);
    await old.table('progress').put(row);
    await old.table('settings').put({ key: 'scope', value: version === 3 ? 'all' : 'priority' });
    old.close();
    const db = new TrainerDatabase(name);
    expect(await db.load()).toEqual({ progress: [row], scope: 'all' });
    if (version < 3) expect(await db.settings.get('constructionScope')).toMatchObject({ value: 'priority' });
    expect(await db.cardReviews.count()).toBe(0);
    expect(await db.personal.count()).toBe(0);
    await Promise.all([db.record(sinken.id, 'perfect', true, 2), db.record(sinken.id, 'perfect', true, 3)]);
    expect(await db.progress.get([sinken.id, 'perfect'])).toMatchObject({ correct: 2 });
    db.close();
    const reopened = new TrainerDatabase(name);
    const persisted = await reopened.load();
    expect(persisted.progress).toHaveLength(2);
    await expect(reopened.importBackup({})).rejects.toThrow();
    expect(await reopened.load()).toEqual(persisted);
    expect(await reopened.importBackup(makeBackup(persisted.progress, 'B2'))).toEqual({ scope: 'B2', progress: persisted.progress });
    await reopened.delete();
  });
});

it('restores the original IDs, scopes, six exercises and mistake review', () => {
  expect(constructions).toHaveLength(114);
  expect(legacyScoped('priority')).toHaveLength(31);
  for (const level of [1, 2, 3, 4, 5, 6]) {
    expect(constructionSession(legacyScoped('priority'), level, 'mixed', 5, [], 0, rng)).toHaveLength(5);
  }
  const mistake = schedule(legacyId, 'prep-choice', false, 0);
  expect(constructionSession(constructions, 6, 'mixed', 'all', [mistake], 0, rng, true))
    .toMatchObject([{ entry: { id: legacyId }, type: 'prep-choice' }]);
});

it('uses only one of запрошувати / запросити and never distracts with a valid translation', () => {
  const invite = byId('verb-einladen');
  const pool = [invite, byId('verb-arbeiten'), byId('verb-kochen'), byId('verb-laufen'), byId('verb-rennen')];
  for (const question of createSession(pool, 1, 'de-uk', 'all', [], 0, rng)) {
    expect(question.options!.filter(option => ['запрошувати', 'запросити'].includes(option))).toHaveLength(1);
    expect(question.options!.filter(option => acceptsAnswer(question, option))).toHaveLength(1);
    if (question.entry.id === 'verb-laufen') expect(question.options).not.toContain('мчати(ся)');
  }
});

it('does not infer Perfekt pairings from two unpaired lists', () => {
  expect(perfectAnswers({
    ...sinken, forms: { ...sinken.forms, auxiliary: ['haben', 'sein'], partizipII: ['gesunken', 'gefahren'] },
  })).toEqual([]);
  expect(perfectAnswers(byId('verb-scheren'))).toContain('sein geschert');
  expect(perfectAnswers(byId('verb-scheren'))).not.toContain('sein geschoren');
});

it('retains three modules and personal words through a legacy import and isolated reset', async () => {
  const db = new TrainerDatabase('module-backup-test');
  try {
    const personal = { id: 'personal-00c46f45-6195-4972-8d7b-f9859bedfe89', de: 'der Termin', uk: 'зустріч', example: { de: 'Der Termin ist morgen.', uk: 'Зустріч завтра.' } };
    await db.personal.put(personal);
    const card = await db.rateCard(personal.id, 'de-uk', 'hard', 42);
    const irregular = await db.record(sinken.id, 'perfect', true, 42);
    const legacy = schedule(legacyId, 'case', false, 42);
    await db.settings.put({ key: 'scope', value: 'B1' });
    await db.importBackup({ format: 'deutsch-trainer', version: 1, scope: 'priority', progress: [legacy] });
    expect(await db.load()).toEqual({ scope: 'B1', progress: [legacy, irregular] });
    expect(await db.cardReviews.get([personal.id, 'de-uk'])).toEqual(card);
    expect(await db.personal.get(personal.id)).toEqual(personal);
    const backup = makeBackup([legacy, irregular], 'B1', { constructionScope: 'priority', cards: [card], personal: [personal] });
    expect(validateBackup(backup)).toMatchObject({ cards: [card], personal: [personal] });
    expect(validateBackup({ ...backup, personal: [{ id: personal.id, de: personal.de, uk: personal.uk }] }).personal[0].example).toBeUndefined();
    expect(() => validateBackup({ ...backup, personal: [{ ...personal, example: { uk: 'Без німецького речення' } }] })).toThrow();
    await db.reset('constructions');
    expect((await db.load()).progress).toEqual([irregular]);
    expect(await db.cardReviews.get([personal.id, 'de-uk'])).toEqual(card);
    await db.reset('flashcards');
    expect(await db.cardReviews.count()).toBe(0);
    expect(await db.personal.get(personal.id)).toEqual(personal);
    await db.importBackup(backup);
    await db.deleteWord(personal.id);
    expect(await db.cardReviews.count()).toBe(0);
    expect(await db.personal.count()).toBe(0);
  } finally { await db.delete(); }
});

it('uses the seven known intervals, preserves Hard streaks, and resets Unknown streaks', () => {
  let row = scheduleCard('one', 'de-uk', 'known', 0);
  expect(row.due).toBe(DAY);
  for (const days of [2, 4, 8, 16, 32, 60, 60]) {
    row = scheduleCard('one', 'de-uk', 'known', 0, row);
    expect(row.due).toBe(days * DAY);
  }
  const hard = scheduleCard('one', 'de-uk', 'hard', 10, row);
  expect(hard).toMatchObject({ streak: 8, due: 10 + DAY, difficult: true });
  const unknown = scheduleCard('one', 'de-uk', 'unknown', 0, hard, false);
  expect(unknown).toMatchObject({ due: 600_000, streak: 0, difficult: true, presentations: hard.presentations });
  expect(scheduleCard('one', 'de-uk', 'known', 0, unknown).due).toBe(DAY);
});

it('prioritizes due and difficult cards over new cards and filters each direction independently', () => {
  const entries = [{ id: 'new' }, { id: 'hard' }, { id: 'due' }, { id: 'future' }];
  const hard = scheduleCard('hard', 'uk-de', 'hard', 0);
  const due = scheduleCard('due', 'de-uk', 'known', 0);
  const future = scheduleCard('future', 'de-uk', 'known', 0, { ...due, streak: 3 });
  const progress = [hard, due, future];
  expect(eligibleCards(entries, progress, 'mixed', 'all', DAY / 2).slice(0, 2).map(row => row.entry.id))
    .toEqual(['hard', 'new']);
  expect(eligibleCards(entries, progress, 'de-uk', 'all', DAY)[0].entry.id).toBe('due');
  expect(eligibleCards(entries, progress, 'de-uk', 'difficult', DAY)).toEqual([]);
  expect(eligibleCards(entries, progress, 'uk-de', 'difficult', DAY)[0]).toMatchObject({
    entry: { id: 'hard' }, direction: 'uk-de',
  });
  expect(eligibleCards(entries, progress, 'de-uk', 'due', DAY).map(row => row.entry.id))
    .toEqual(['due', 'new', 'hard']);
});

it('migrates directionless rows, preserves other data, and updates each direction independently', async () => {
  const name = 'direction-migration';
  const id = 'verb-spielen';
  const old = new Dexie(name);
  old.version(4).stores({ progress: '[id+exercise],id,due,priority', settings: 'key', cards: 'id,due', personal: 'id' });
  const legacy = { id, last: 10, due: DAY + 10, streak: 3, difficult: false, rating: 'known' };
  const practice = schedule(sinken.id, 'perfect', true, 10);
  await old.table('cards').put(legacy);
  await old.table('progress').put(practice);
  old.close();
  const db = new TrainerDatabase(name);
  try {
    expect(await db.cardReviews.toArray()).toEqual(['de-uk', 'uk-de'].map(direction => ({ ...legacy, direction, presentations: 0 })));
    expect((await db.load()).progress).toEqual([practice]);
    await db.rateCard(id, 'uk-de', 'unknown', 20);
    expect(await db.cardReviews.get([id, 'de-uk'])).toMatchObject({ streak: 3, due: DAY + 10, presentations: 0 });
    expect(await db.cardReviews.get([id, 'uk-de'])).toMatchObject({ streak: 0, due: 600_020, presentations: 1 });

    const version3 = { ...makeBackup([], 'all'), version: 3, constructionScope: 'priority', personal: [],
      cards: [{ ...legacy, id }, { ...legacy, id: sinken.id }] };
    await db.importBackup(version3);
    expect(await db.cardReviews.get([id, 'uk-de'])).toMatchObject({ streak: 0, presentations: 1 });
    expect(await db.cardReviews.get([sinken.id, 'uk-de'])).toMatchObject({ streak: 3, presentations: 0 });
    const cards = await db.cardReviews.toArray();
    const version4 = makeBackup([], 'all', { constructionScope: 'priority', personal: [], cards });
    expect(version4.version).toBe(4);
    expect(validateBackup(version4).cards).toEqual(cards);
    expect(() => validateBackup({ ...version4, cards: [cards[0], cards[0]] })).toThrow();
    await db.reset('flashcards');
    await db.importBackup(version4);
    expect(await db.cardReviews.toArray()).toEqual(cards);
  } finally { await db.delete(); }
});
