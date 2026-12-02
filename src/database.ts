import Dexie, { type Table } from 'dexie';
import { exerciseTypes, legacyExerciseTypes, schedule, type Exercise, type Progress } from './review';
import { scopes, vocabulary, type Scope } from './vocabulary';
import { vocabulary as constructions } from './constructions';
import { cardDirections, directionalCards, personalExampleLimit, personalId, ratings, scheduleCard, type CardDirection, type CardProgress, type LegacyCardProgress, type PersonalWord, type Rating } from './flashcardReview';

export type Module = 'constructions' | 'irregular' | 'flashcards';
type Setting = Scope | 'priority';

export class TrainerDatabase extends Dexie {
  progress!: Table<Progress, [string, Exercise]>;
  settings!: Table<{ key: string; value: Setting }, string>;
  cardReviews!: Table<CardProgress, [string, CardDirection]>;
  personal!: Table<PersonalWord, string>;

  constructor(name = 'deutsch-trainer') {
    super(name);
    this.version(1).stores({ progress: '[id+exercise],id,due', settings: 'key' });
    this.version(2).stores({ progress: '[id+exercise],id,due,priority', settings: 'key' });
    this.version(3).stores({ progress: '[id+exercise],id,due,priority', settings: 'key' }).upgrade(async transaction => {
      const settings = transaction.table('settings');
      const saved = await settings.get('scope');
      if (saved?.value === 'priority' || saved?.value === 'all') {
        await settings.put({ key: 'constructionScope', value: saved.value });
      }
      if (saved?.value === 'priority') await settings.put({ key: 'scope', value: 'all' });
    });
    this.version(4).stores({ cards: 'id,due', personal: 'id' });
    this.version(5).stores({ cardReviews: '[id+direction],id,due' }).upgrade(async transaction => {
      const legacyCards = await transaction.table<LegacyCardProgress>('cards').toArray();
      await transaction.table<CardProgress>('cardReviews').bulkPut(legacyCards.flatMap(directionalCards));
    });
    this.version(6).stores({ cards: null });
  }

  async rateCard(id: string, direction: CardDirection, rating: Rating, now = Date.now(), advance = true) {
    return this.transaction('rw', this.cardReviews, this.personal, async () => {
      if (!ids.has(id) && !(await this.personal.get(id))) throw new Error('Слово більше не доступне.');
      const row = scheduleCard(id, direction, rating, now, await this.cardReviews.get([id, direction]), advance);
      await this.cardReviews.put(row);
      return row;
    });
  }

  async deleteWord(id: string) {
    await this.transaction('rw', this.personal, this.cardReviews, async () => {
      await this.personal.delete(id);
      await this.cardReviews.where('id').equals(id).delete();
    });
  }

  async reset(module: Module) {
    if (module === 'flashcards') await this.cardReviews.clear();
    else await this.progress.filter(row => isLegacyProgress(row) === (module === 'constructions')).delete();
  }

  async record(id: string, exercise: Exercise, ok: boolean, now = Date.now()) {
    return this.transaction('rw', this.progress, async () => {
      const row = schedule(id, exercise, ok, now, await this.progress.get([id, exercise]));
      await this.progress.put(row);
      return row;
    });
  }

  async load() {
    return this.transaction('r', this.settings, this.progress, async () => ({
      scope: await this.settings.get('scope').then(row => row?.value === 'priority' ? 'all' as const : row?.value ?? 'all' as const),
      progress: await this.progress.toArray(),
    }));
  }

  async importBackup(input: unknown) {
    const backup = validateBackup(input);
    await this.transaction('rw', [this.settings, this.progress, this.cardReviews, this.personal], async () => {
      if (backup.version !== 1) await this.settings.put({ key: 'scope', value: backup.scope });
      if (backup.constructionScope) await this.settings.put({ key: 'constructionScope', value: backup.constructionScope });
      await this.progress.bulkPut(backup.progress);
      if (backup.version >= 3) await this.personal.bulkPut(backup.personal);
      if (backup.version === 3) {
        const existing = await this.cardReviews.bulkGet(backup.cards.map(row => [row.id, row.direction]));
        await this.cardReviews.bulkPut(backup.cards.filter((_, index) => !existing[index]));
      }
      if (backup.version === 4) await this.cardReviews.bulkPut(backup.cards);
    });
    return this.load();
  }
}

export const db = new TrainerDatabase();
const ids = new Set(vocabulary.map(entry => entry.id));
const legacy = new Set(constructions.map(entry => entry.id));
export const isLegacyProgress = (row: Progress) => legacy.has(row.id);

type Extras = { constructionScope: 'priority' | 'all'; cards: CardProgress[]; personal: PersonalWord[] };

export function makeBackup(progress: Progress[], scope: Scope, extras?: Extras) {
  return { format: 'deutsch-trainer', version: extras ? 4 : 2, scope, progress, ...extras };
}

export function validateBackup(input: unknown) {
  const invalid = 'Файл не відповідає формату резервної копії Deutsch Trainer.';
  if (!input || typeof input !== 'object') throw new Error(invalid);
  const { format, version, scope: savedScope, progress } =
    input as Partial<Omit<ReturnType<typeof makeBackup>, 'scope'> & { scope: Scope | 'priority' }>;
  if (format !== 'deutsch-trainer' || (version !== 1 && version !== 2 && version !== 3 && version !== 4)
    || !Array.isArray(progress) || progress.length > (ids.size + legacy.size) * exerciseTypes.length) throw new Error(invalid);
  const scope = version === 1 && savedScope === 'priority' ? 'all' : savedScope;
  if (scope === undefined || scope === 'priority' || !scopes.includes(scope) || (version === 1 && scope !== 'all')) throw new Error(invalid);
  const seen = new Set<string>();
  const validated = progress.map(row => {
    if (!row || typeof row !== 'object') throw new Error(invalid);
    const { id, exercise, correct, incorrect, streak, priority, last, due } = row;
    const key = JSON.stringify([id, exercise]);
    const known = legacy.has(id) ? legacyExerciseTypes.some(type => type === exercise)
      : version !== 1 && ids.has(id) && exerciseTypes.includes(exercise)
        && !['prep-choice', 'prep-input', 'case'].includes(exercise);
    if (!known || seen.has(key)
      || ![correct, incorrect, streak, priority, last, due].every(n => Number.isSafeInteger(n) && n >= 0 && n < 8.64e15)
      || correct + incorrect === 0 || streak > correct || priority > 2 * incorrect || due < last) throw new Error(invalid);
    seen.add(key);
    return { id, exercise, correct, incorrect, streak, priority, last, due };
  });
  const extras = input as Partial<Omit<Extras, 'cards'> & { cards: Array<LegacyCardProgress | CardProgress> }>;
  const constructionScope = version === 1 ? savedScope as 'priority' | 'all' : extras.constructionScope;
  if (version >= 3 && constructionScope !== 'priority' && constructionScope !== 'all') throw new Error(invalid);
  const personal = version >= 3 ? extras.personal : [];
  const cards = version >= 3 ? extras.cards : [];
  if (!Array.isArray(personal) || !Array.isArray(cards)) throw new Error(invalid);
  const wordIds = new Set<string>();
  for (const word of personal) {
    if (!word || typeof word.id !== 'string' || !personalId(word.id) || wordIds.has(word.id)
      || ![word.de, word.uk].every(text => typeof text === 'string' && text.trim().length > 0 && text.length <= 200)) throw new Error(invalid);
    if (word.example !== undefined) {
      const example = word.example;
      const valid = (text: unknown) => typeof text === 'string' && text.trim().length > 0 && text.length <= personalExampleLimit;
      if (!example || !valid(example.de) || (example.uk !== undefined && !valid(example.uk))) throw new Error(invalid);
    }
    wordIds.add(word.id);
  }
  const cardIds = new Set<string>();
  const validatedCards = cards.flatMap(row => {
    if (!row || (!ids.has(row.id) && !wordIds.has(row.id)) || !ratings.includes(row.rating)
      || ![row.last, row.due, row.streak].every(value => Number.isSafeInteger(value) && value >= 0)
      || row.due < row.last || row.difficult !== (row.rating !== 'known')) throw new Error(invalid);
    const { id, last, due, streak, difficult, rating } = row;
    const history = { id, last, due, streak, difficult, rating };
    const key = JSON.stringify(version === 3 ? [id] : [id, 'direction' in row ? row.direction : null]);
    if (cardIds.has(key)) throw new Error(invalid);
    cardIds.add(key);
    if (version === 3) return directionalCards(history);
    if (!('direction' in row) || !cardDirections.includes(row.direction)
      || !Number.isSafeInteger(row.presentations) || row.presentations < 0) throw new Error(invalid);
    return [{ ...history, direction: row.direction, presentations: row.presentations }];
  });
  return { version, scope, progress: validated, constructionScope, personal, cards: validatedCards };
}
