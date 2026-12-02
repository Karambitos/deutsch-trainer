import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogTitle, Paper, Stack, TextField, Typography } from '@mui/material';
import { db } from './database';
import { personalExampleLimit, type PersonalWord } from './flashcardReview';

export default function PersonalVocabulary() {
  const [words, setWords] = useState<PersonalWord[]>([]);
  const [editing, setEditing] = useState<PersonalWord>();
  const [deleting, setDeleting] = useState<PersonalWord>();
  const [de, setDe] = useState('');
  const [uk, setUk] = useState('');
  const [exampleDe, setExampleDe] = useState('');
  const [exampleUk, setExampleUk] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void db.personal.toArray().then(setWords).catch(() => setError(true)); }, []);

  function edit(word?: PersonalWord) {
    setEditing(word);
    setDe(word?.de ?? '');
    setUk(word?.uk ?? '');
    setExampleDe(word?.example?.de ?? '');
    setExampleUk(word?.example?.uk ?? '');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !de.trim() || !uk.trim() || (!exampleDe.trim() && exampleUk.trim())) return;
    setBusy(true);
    setError(false);
    try {
      const word: PersonalWord = { id: editing?.id ?? `personal-${crypto.randomUUID()}`, de: de.trim(), uk: uk.trim() };
      if (exampleDe.trim()) word.example = { de: exampleDe.trim(), ...(exampleUk.trim() ? { uk: exampleUk.trim() } : {}) };
      await db.personal.put(word);
      setWords(rows => editing ? rows.map(row => row.id === word.id ? word : row) : [...rows, word]);
      edit();
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    setError(false);
    try {
      await db.deleteWord(deleting.id);
      setWords(rows => rows.filter(row => row.id !== deleting.id));
      if (editing?.id === deleting.id) edit();
      setDeleting(undefined);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return <Stack spacing={2}>
    {error && <Alert severity="error">Не вдалося виконати операцію зі словником.</Alert>}
    <Stack component="form" spacing={2} onSubmit={save}>
      <TextField label="Німецьке слово" value={de} onChange={event => setDe(event.target.value)} required slotProps={{ htmlInput: { maxLength: 200, lang: 'de' } }} />
      <TextField label="Український переклад" value={uk} onChange={event => setUk(event.target.value)} required slotProps={{ htmlInput: { maxLength: 200 } }} />
      <TextField label="Приклад німецькою" value={exampleDe} onChange={event => setExampleDe(event.target.value)} multiline
        required={Boolean(exampleUk.trim())} slotProps={{ htmlInput: { maxLength: personalExampleLimit, lang: 'de' } }} />
      <TextField label="Переклад прикладу" value={exampleUk} onChange={event => setExampleUk(event.target.value)} multiline
        slotProps={{ htmlInput: { maxLength: personalExampleLimit, lang: 'uk' } }} />
      <Button type="submit" variant="contained" disabled={busy}>{editing ? 'Зберегти зміни' : 'Додати слово'}</Button>
      {editing && <Button disabled={busy} onClick={() => edit()}>Скасувати редагування</Button>}
    </Stack>
    {words.map(word => <Paper key={word.id} variant="outlined" sx={{ p: 2 }}>
      <Typography lang="de" fontWeight={700}>{word.de}</Typography>
      <Typography>{word.uk}</Typography>
      {word.example && <Typography lang="de" sx={{ mt: 1 }}>{word.example.de}</Typography>}
      {word.example?.uk && <Typography color="text.secondary">{word.example.uk}</Typography>}
      <Button disabled={busy} onClick={() => edit(word)}>Редагувати</Button>
      <Button disabled={busy} color="error" onClick={() => setDeleting(word)}>Видалити</Button>
    </Paper>)}
    <Dialog open={Boolean(deleting)} onClose={() => { if (!busy) setDeleting(undefined); }}>
      <DialogTitle>Видалити «{deleting?.de}»?</DialogTitle>
      <DialogActions>
        <Button disabled={busy} onClick={() => setDeleting(undefined)}>Скасувати</Button>
        <Button disabled={busy} color="error" onClick={() => void remove()}>Видалити слово</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
