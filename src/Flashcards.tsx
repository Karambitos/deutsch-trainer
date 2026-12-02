import { useEffect, useState } from 'react';
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { db } from './database';
import { eligibleCards, type CardProgress, type PersonalWord, type Rating } from './flashcardReview';
import { learningTranslations, scoped, scopes, type Scope } from './vocabulary';
import VerbForms from './VerbForms';
import type { Direction } from './quiz';

type Card = { entry: ReturnType<typeof scoped>[number] | PersonalWord; reverse: boolean; retry?: boolean };
const labels = { unknown: 'Не знаю', hard: 'Важко', known: 'Знаю' };
const emptyCounts = { unknown: 0, hard: 0, known: 0 };

export default function Flashcards() {
  const [scope, setScope] = useState<Scope | 'personal'>('all');
  const [direction, setDirection] = useState<Direction>('mixed');
  const [length, setLength] = useState('10');
  const [filter, setFilter] = useState<'all' | 'due' | 'difficult'>('all');
  const [personal, setPersonal] = useState<PersonalWord[]>([]);
  const [progress, setProgress] = useState<CardProgress[]>([]);
  const [queue, setQueue] = useState<Card[]>();
  const [counts, setCounts] = useState(emptyCounts);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    void Promise.all([db.personal.toArray(), db.cards.toArray()]).then(([words, rows]) => {
      setPersonal(words);
      setProgress(rows);
    }).catch(() => setError('Не вдалося завантажити прогрес карток.')).finally(() => setLoading(false));
  }, []);

  const available = eligibleCards(
    [...(scope === 'personal' ? [] : scoped(scope)), ...(scope === 'all' || scope === 'personal' ? personal : [])],
    progress, filter, Date.now(),
  );
  const card = queue?.[index];

  function start() {
    const lastReviewed = new Map(progress.map(row => [row.id, row.last]));
    const ordered = [...available].sort((a, b) => (lastReviewed.get(a.id) ?? 0) - (lastReviewed.get(b.id) ?? 0));
    const selected = length === 'all' ? ordered : ordered.slice(0, Number(length));
    setQueue(selected.map((entry, position) => ({ entry, reverse: direction === 'uk-de' || (direction === 'mixed' && position % 2 === 1) })));
    setCounts(emptyCounts);
    setIndex(0);
    setRevealed(false);
    setError('');
  }

  async function rate(rating: Rating) {
    if (!card || !queue || busy) return;
    setBusy(true);
    setError('');
    try {
      const row = await db.rateCard(card.entry.id, rating);
      setProgress(rows => [...rows.filter(item => item.id !== row.id), row]);
      if (rating === 'unknown' && !card.retry) setQueue([...queue, { ...card, retry: true }]);
      setCounts(previous => ({ ...previous, [rating]: previous[rating] + 1 }));
      setIndex(index + 1);
      setRevealed(false);
    } catch {
      setError('Не вдалося зберегти оцінку. Спробуй ще раз.');
    } finally { setBusy(false); }
  }

  if (card && queue) {
    const { entry, reverse } = card;
    const ukrainian = 'uk' in entry ? entry.uk : learningTranslations(entry).join(' · ');
    return <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack spacing={2}>
        {error && <Alert severity="error">{error}</Alert>}
        <Typography color="text.secondary">{index + 1} / {queue.length}{card.retry && ' · Повторення'}</Typography>
        <Typography component="h2" variant="h5" lang={reverse ? 'uk' : 'de'}>{reverse ? ukrainian : entry.de}</Typography>
        {revealed ? <>
          <Typography lang={reverse ? 'de' : 'uk'}>{reverse ? entry.de : ukrainian}</Typography>
          {'forms' in entry && <VerbForms entry={entry} />}
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {Object.entries(labels).map(([rating, label]) => <Button key={rating} variant="outlined" disabled={busy}
              onClick={() => void rate(rating as Rating)}>{label}</Button>)}
          </Stack>
        </> : <Button variant="contained" onClick={() => setRevealed(true)}>Показати відповідь</Button>}
      </Stack>
    </Paper>;
  }

  if (queue) {
    return <Stack spacing={2}>
      <Typography component="h2" variant="h5">Підсумок карток</Typography>
      <Typography>Оцінок {index} · Не знаю {counts.unknown} · Важко {counts.hard} · Знаю {counts.known}</Typography>
      <Button variant="contained" onClick={() => setQueue(undefined)}>Нова сесія</Button>
    </Stack>;
  }

  return <Stack spacing={2}>
    {error && <Alert severity="error">{error}</Alert>}
    <TextField select label="Набір карток" value={scope} onChange={event => setScope(event.target.value as typeof scope)}>
      {[...scopes, 'personal'].map(value => <MenuItem key={value} value={value}>{({ all: 'Усі', unclassified: 'Без рівня', personal: 'Особисті слова' } as Record<string, string>)[value] ?? value}</MenuItem>)}
    </TextField>
    <TextField select label="Напрям карток" value={direction} onChange={event => setDirection(event.target.value as Direction)}>
      <MenuItem value="mixed">Змішаний</MenuItem><MenuItem value="de-uk">Deutsch → Українська</MenuItem>
      <MenuItem value="uk-de">Українська → Deutsch</MenuItem>
    </TextField>
    <TextField select label="Довжина сесії" value={length} onChange={event => setLength(event.target.value)}>
      {[5, 10, 20, 'all'].map(value => <MenuItem key={value} value={String(value)}>{value === 'all' ? 'Усі' : value}</MenuItem>)}
    </TextField>
    <TextField select label="Повторення карток" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
      <MenuItem value="all">Усі картки</MenuItem><MenuItem value="due">Пора повторити</MenuItem><MenuItem value="difficult">Складні</MenuItem>
    </TextField>
    <Typography color="text.secondary">Доступно {available.length}</Typography>
    <Button variant="contained" disabled={loading || !available.length} onClick={start}>Почати картки</Button>
  </Stack>;
}
