import { useState, type FormEvent } from 'react';
import { Alert, Button, LinearProgress, Paper, Stack, TextField, Typography } from '@mui/material';
import VerbForms from './VerbForms';
import type { Entry as Construction } from './constructions';
import { acceptsAnswer, type Question } from './quiz';

export type QuizQuestion = Omit<Question, 'entry'> & { entry: Question['entry'] | Construction; hint?: string };

interface Props {
  question: QuizQuestion;
  index: number;
  count: number;
  title: string;
  save: (ok: boolean) => Promise<void>;
  next: () => void;
}
export default function Quiz({ question, index, count, title, save, next }: Props) {
  const [value, setValue] = useState('');
  const [assessment, setAssessment] = useState(false);
  const [correct, setCorrect] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const done = correct !== undefined;
  const self = question.type === 'sentence';
  const hints: Partial<Record<Question['type'], string>> = {
    sentence: 'Напиши переклад німецькою та звір його зі зразком.',
    'de-uk': 'Обери відповідний переклад.',
    'uk-de': question.answers.length > 1 ? 'Обери будь-який із відповідних німецьких варіантів.' : 'Обери відповідне німецьке дієслово.',
    present: 'Напиши форму Präsens для er/sie/es. Для відокремлюваних дієслів пиши префікс окремо.',
    preterite: 'Напиши форму Präteritum для er/sie/es. Для відокремлюваних дієслів пиши префікс окремо.',
    perfect: 'Напиши haben або sein, а потім Partizip II.',
    reflexive: 'Впиши зворотний займенник.',
    case: question.prompt.includes('___') ? 'Заповни пропуск.' : 'Обери відмінок додатка.',
    'prep-choice': 'Обери прийменник.',
    'prep-input': 'Напиши прийменник.',
  };
  const hint = hints[question.type] ?? 'Заповни пропуск.';

  async function record(ok: boolean) {
    if (done || saving) return;
    setSaving(true);
    try {
      await save(ok);
      setCorrect(ok);
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!value.trim() || done || assessment) return;
    if (self) setAssessment(true);
    else void record(acceptsAnswer(question, value));
  }

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography component="h1" variant="h6">{title}</Typography>
        <Typography color="text.secondary">{index + 1} / {count}</Typography>
      </Stack>
      <LinearProgress aria-label="Прогрес сесії" variant="determinate" value={(index + Number(done)) * 100 / count} />
      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 } }}>
        <Stack spacing={2}>
          <Typography color="text.secondary">{hint}</Typography>
          <Typography component="h2" variant="h5" lang={self || question.type === 'uk-de' ? 'uk' : 'de'}>
            {question.prompt}
          </Typography>
          {question.hint && <Typography color="text.secondary">{question.hint}</Typography>}
          {question.options ? question.options.map(option => (
            <Button key={option} lang={question.type === 'de-uk' ? 'uk' : 'de'} variant="outlined"
              color={done && acceptsAnswer(question, option) ? 'success' : done && option === value ? 'error' : 'primary'}
              disabled={saving || (done && option !== value && !acceptsAnswer(question, option))}
              aria-disabled={done || undefined} sx={{ justifyContent: 'flex-start', textAlign: 'left' }}
              onClick={() => { if (!done) { setValue(option); void record(acceptsAnswer(question, option)); } }}>{option}</Button>
          )) : (
            <Stack component="form" spacing={2} onSubmit={submit}>
              <TextField label={self ? 'Твій переклад' : 'Твоя відповідь'} value={value}
                onChange={event => setValue(event.target.value)} multiline={self} minRows={self ? 3 : undefined}
                disabled={done || assessment || saving} slotProps={{ htmlInput: { lang: 'de', autoCapitalize: self ? 'sentences' : 'none', autoCorrect: 'off', spellCheck: false } }} />
              {!done && !assessment && <Button variant="contained" type="submit" disabled={!value.trim() || saving}>
                {self ? 'Показати зразок' : 'Перевірити'}
              </Button>}
            </Stack>
          )}
          {assessment && !done && <Alert severity="info">
            <Typography lang="de">{question.answers[0]}</Typography>
            Порівняй зміст, порядок слів і граматику. Можливі інші правильні формулювання.
          </Alert>}
          {assessment && !done && <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
            <Button variant="outlined" disabled={saving} onClick={() => void record(true)}>Мій варіант підходить</Button>
            <Button variant="outlined" disabled={saving} onClick={() => void record(false)}>Хочу повторити</Button>
          </Stack>}
          {done && <Alert severity={correct ? 'success' : 'warning'} role="status">
            {self ? (correct ? 'Зараховано за самооцінкою.' : 'Позначено для повторення.')
              : correct ? 'Правильно!' : `Відповідь: ${question.answers.join(' / ')}`}
            {!correct && question.rule && <Typography>{question.rule}</Typography>}
            {!self && question.answers.length > 1 && correct && <Typography>{question.answers.join(' / ')}</Typography>}
            {question.example ? <>
              <Typography lang="de">{question.example.de}</Typography>
              <Typography>{question.example.uk}</Typography>
            </> : !('forms' in question.entry) && <>
              <Typography lang="de">{self ? question.answers[0] : question.entry.exampleDe}</Typography>
              <Typography>{self ? question.prompt : question.entry.exampleUk}</Typography>
            </>}
            {'forms' in question.entry && <VerbForms entry={question.entry} />}
          </Alert>}
          {done && <Button variant="contained" onClick={next}>{index + 1 === count ? 'Підсумок' : 'Далі'}</Button>}
        </Stack>
      </Paper>
    </Stack>
  );
}
