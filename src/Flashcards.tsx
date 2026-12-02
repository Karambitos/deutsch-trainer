import { useState } from 'react';
import { Button, Paper, Stack, Typography } from '@mui/material';
import { learningTranslations, type Entry } from './vocabulary';
import VerbForms from './VerbForms';

export default function Flashcards({ entries }: { entries: Entry[] }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const entry = entries[index];
  if (!entry) return <Typography>У цьому наборі поки немає слів.</Typography>;

  function next() {
    setIndex((index + 1) % entries.length);
    setRevealed(false);
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack spacing={2}>
        <Typography color="text.secondary">{index + 1} / {entries.length}</Typography>
        <Typography component="h2" variant="h5" lang="de">{entry.de}</Typography>
        {revealed && <div>
          <Typography>{learningTranslations(entry).join(' · ')}</Typography>
          <VerbForms entry={entry} />
        </div>}
        {revealed
          ? <Button variant="contained" onClick={next}>{index + 1 === entries.length ? 'Почати знову' : 'Наступна картка'}</Button>
          : <Button variant="contained" onClick={() => setRevealed(true)}>Показати відповідь</Button>}
      </Stack>
    </Paper>
  );
}
