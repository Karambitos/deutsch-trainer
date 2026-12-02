import { DAY } from './review';

export const ratings = ['unknown', 'hard', 'known'] as const;
export type Rating = typeof ratings[number];
export const cardDirections = ['de-uk', 'uk-de'] as const;
export type CardDirection = typeof cardDirections[number];
export type LegacyCardProgress = { id: string; last: number; due: number; streak: number; difficult: boolean; rating: Rating };
export type CardProgress = LegacyCardProgress & { direction: CardDirection; presentations: number };
export type PersonalWord = { id: string; de: string; uk: string; example?: { de: string; uk?: string } };
export const personalExampleLimit = 500;
export const personalId = (id: string) => /^personal-[a-f\d-]{36}$/.test(id);

export function directionalCards(row: LegacyCardProgress): CardProgress[] {
  return cardDirections.map(direction => ({ ...row, direction, presentations: 0 }));
}

const knownDays = [1, 2, 4, 8, 16, 32, 60];

export function scheduleCard(
  id: string, direction: CardDirection, rating: Rating, now: number, previous?: CardProgress, advance = true,
): CardProgress {
  const priorStreak = previous?.streak ?? 0;
  const streak = rating === 'unknown' ? 0 : priorStreak + Number(rating === 'known');
  const interval = rating === 'unknown' ? 600_000 : rating === 'hard' ? DAY : DAY * knownDays[Math.min(knownDays.length, streak) - 1];
  return { id, direction, rating, streak, last: now, due: now + interval, difficult: rating !== 'known',
    presentations: (previous?.presentations ?? 0) + Number(advance) };
}

function priority(row: CardProgress | undefined, now: number) {
  if (!row) return 3;
  if (row.due <= now) return row.difficult ? 0 : 1;
  return row.difficult ? 2 : 4;
}

export function eligibleCards<T extends { id: string }>(
  entries: T[], progress: CardProgress[], direction: CardDirection | 'mixed', filter: 'all' | 'due' | 'difficult', now: number,
) {
  const byDirection = new Map(progress.map(row => [`${row.id}:${row.direction}`, row]));
  return entries.flatMap((entry, index) => {
    const directions = direction === 'mixed' ? cardDirections : [direction];
    const candidates = directions.map(value => ({
      entry, direction: value, progress: byDirection.get(`${entry.id}:${value}`),
    })).filter(({ progress: row }) => filter === 'all' || (filter === 'due' ? !row || row.due <= now : row?.difficult));
    const selected = candidates.sort((a, b) => priority(a.progress, now) - priority(b.progress, now)
      || (a.progress?.last ?? 0) - (b.progress?.last ?? 0)
      || Number(b.direction === cardDirections[index % 2]) - Number(a.direction === cardDirections[index % 2]))[0];
    return selected ? [selected] : [];
  }).sort((a, b) => priority(a.progress, now) - priority(b.progress, now)
    || (a.progress?.due ?? 0) - (b.progress?.due ?? 0));
}
