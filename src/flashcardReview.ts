import { DAY } from './review';

export const ratings = ['unknown', 'hard', 'known'] as const;
export type Rating = typeof ratings[number];
export type CardProgress = { id: string; last: number; due: number; streak: number; difficult: boolean; rating: Rating };
export type PersonalWord = { id: string; de: string; uk: string };
export const personalId = (id: string) => /^personal-[a-f\d-]{36}$/.test(id);

export function scheduleCard(id: string, rating: Rating, now: number, previous?: CardProgress): CardProgress {
  const streak = rating === 'known' ? (previous?.streak ?? 0) + 1 : 0;
  const interval = rating === 'unknown' ? 600_000 : rating === 'hard' ? DAY : DAY * Math.min(60, 2 ** Math.min(streak, 6));
  return { id, rating, streak, last: now, due: now + interval, difficult: rating !== 'known' };
}

export function eligibleCards<T extends { id: string }>(entries: T[], progress: CardProgress[], filter: 'all' | 'due' | 'difficult', now: number) {
  const cards = new Map(progress.map(row => [row.id, row]));
  return entries.filter(entry => {
    const row = cards.get(entry.id);
    return filter === 'all' || (filter === 'due' ? !row || row.due <= now : row?.difficult);
  });
}
