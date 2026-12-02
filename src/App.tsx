import { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Paper, Stack, TextField, Typography,
} from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import East from '@mui/icons-material/East';
import MenuBook from '@mui/icons-material/MenuBook';
import Settings from '@mui/icons-material/Settings';
import Quiz, { type QuizQuestion } from './QuizScreen';
import PersonalVocabulary from './PersonalVocabulary';
import { construction as legacyLabel, scoped as legacyScoped } from './constructions';
import { createSession as createLegacySession, levels as legacyLevels } from './constructionQuiz';
import Flashcards from './Flashcards';
import VerbForms from './VerbForms';
import { db, makeBackup, validateBackup, isLegacyProgress, type Module } from './database';
import { createSession, levels, type Direction, type Length } from './quiz';
import { total, schedule, type Progress } from './review';
import { construction, datasetVersion, learningTranslations, scoped, scopes, type Scope } from './vocabulary';
import { useOffline } from './offline';
import { version } from '../package.json';

type Page = 'home' | 'quiz' | 'results' | 'dictionary' | 'flashcards' | 'mistakes' | 'settings' | 'trainer' | 'progress' | 'personal';
interface Session { level: number; questions: QuizQuestion[]; index: number; correct: number; incorrect: number; mistakes: boolean }
const descriptions = ['Переклад в обох напрямках', 'Форма для er/sie/es', 'Форма минулого часу для er/sie/es', 'Допоміжне дієслово та Partizip II', 'Переклад із самооцінкою', 'Змішані вправи та повторення'];
const legacyDescriptions = ['Переклад в обох напрямках', 'Вибір прийменника', 'Відмінки й займенники', 'Введення прийменника', 'Переклад із самооцінкою', 'Змішані вправи та повторення'];
const moduleLabels: Record<Module, string> = { irregular: 'Неправильні дієслова', constructions: 'Дієслова з прийменниками', flashcards: 'Словникові картки' };
const scopeLabels = { all: 'Усі', unclassified: 'Без рівня' };
const offlineLabels = {
  loading: 'Кешуються файли застосунку…', ready: 'Готово до роботи офлайн',
  update: 'Доступна нова версія', error: 'Не вдалося перевірити або оновити офлайн-кеш',
  unsupported: 'Офлайн-кеш доступний у production-збірці через HTTPS або localhost',
};

export default function App() {
  const [page, setPage] = useState<Page>('home');
  const [trainer, setTrainer] = useState<'irregular' | 'constructions'>('irregular');
  const [constructionScope, setConstructionScope] = useState<'priority' | 'all'>('priority');
  const [dictionaryBack, setDictionaryBack] = useState<'home' | 'trainer'>('home');
  const [resetModule, setResetModule] = useState<Module>('irregular');
  const [cardCount, setCardCount] = useState(0);
  const legacyMode = trainer === 'constructions';
  const activeLevels = legacyMode ? legacyLevels : levels;
  const [scope, setScope] = useState<Scope>('all');
  const [direction, setDirection] = useState<Direction>('mixed');
  const [length, setLength] = useState<Length>(10);
  const [session, setSession] = useState<Session>();
  const [progress, setProgress] = useState<Progress[]>([]);
  const [storageFailed, setStorageFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [dialog, setDialog] = useState<'reset' | 'import'>();
  const [backup, setBackup] = useState<unknown>();
  const [search, setSearch] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const offline = useOffline();
  const pool = scoped(scope);
  const legacyPool = legacyScoped(constructionScope);
  const visibleIds = new Set((legacyMode ? legacyPool : pool).map(entry => entry.id));
  const stats = total(progress.filter(row => visibleIds.has(row.id)));
  const legacyStats = total(progress.filter(isLegacyProgress));
  const irregularStats = total(progress.filter(row => !isLegacyProgress(row)));
  const examplesCount = pool.reduce((count, entry) => count + entry.examples.length, 0);
  const activePool = legacyMode ? legacyPool : pool;
  const difficult = activePool.filter(entry => progress.some(row => row.id === entry.id && row.priority > 0 && row.incorrect > 0));
  const current = session?.questions[session.index];

  useEffect(() => {
    let active = true;
    void Promise.all([db.load(), db.settings.get('constructionScope')]).then(([saved, original]) => {
      if (active) {
        setScope(saved.scope);
        setProgress(saved.progress);
        setConstructionScope(original?.value === 'all' ? 'all' : 'priority');
      }
    }).catch(() => { if (active) setStorageFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function go(destination: Page) {
    if (destination === 'dictionary') setDictionaryBack(page === 'trainer' ? 'trainer' : 'home');
    setPage(destination);
    if (destination === 'progress') void db.cardReviews.orderBy('id').uniqueKeys().then(ids => setCardCount(ids.length)).catch(() => setStorageFailed(true));
    setMessage(undefined);
    window.scrollTo(0, 0);
  }

  function start(level: number, mistakes = false) {
    const count = level !== 1 && length === 'both' ? 'all' : length;
    const questions: QuizQuestion[] = legacyMode
      ? createLegacySession(legacyPool, level, direction, count, progress, Date.now(), Math.random, mistakes)
        .map(({ answer, ...question }) => ({ ...question, answers: [answer] }))
      : createSession(pool, level, direction, count, progress, Date.now(), Math.random, mistakes);
    if (!questions.length) {
      if (page === 'results' && session?.mistakes && mistakes) {
        setSession({ ...session, index: 0, correct: 0, incorrect: 0 });
        go('quiz');
        return;
      }
      setMessage({ text: 'У вибраному наборі немає матеріалу для цієї вправи.' });
      return;
    }
    setSession({ level, questions, index: 0, correct: 0, incorrect: 0, mistakes });
    go('quiz');
  }

  async function changeScope(next: Scope) {
    setScope(next);
    try { await db.settings.put({ key: 'scope', value: next }); }
    catch { setStorageFailed(true); }
  }

  async function record(ok: boolean) {
    if (!current) return;
    setBusy(true);
    const { id } = current.entry;
    const exercise = current.type;
    let row: Progress;
    try {
      row = await db.record(id, exercise, ok);
    } catch {
      setStorageFailed(true);
      row = schedule(id, exercise, ok, Date.now(), progress.find(item => item.id === id && item.exercise === exercise));
    } finally {
      setBusy(false);
    }
    setProgress(previous => [...previous.filter(item => item.id !== id || item.exercise !== exercise), row]);
    setSession(previous => previous && ({
      ...previous, correct: previous.correct + Number(ok), incorrect: previous.incorrect + Number(!ok),
    }));
  }

  function next() {
    if (!session) return;
    if (session.index + 1 === session.questions.length) go('results');
    else {
      setSession({ ...session, index: session.index + 1 });
      window.scrollTo(0, 0);
    }
  }

  async function download() {
    let payload: ReturnType<typeof makeBackup>;
    try {
      const [cards, personal] = await Promise.all([db.cardReviews.toArray(), db.personal.toArray()]);
      payload = makeBackup(progress, scope, { constructionScope, cards, personal });
    } catch {
      setMessage({ text: 'Не вдалося прочитати дані для експорту.', error: true });
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'deutsch-trainer-progress.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function readFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 1_048_576) throw new Error('Файл перевищує 1 МБ.');
      const input: unknown = JSON.parse(await file.text());
      validateBackup(input);
      setBackup(input);
      setDialog('import');
    } catch (error) {
      setMessage({ text: error instanceof SyntaxError ? 'Не вдалося прочитати JSON.' : (error as Error).message, error: true });
    }
  }

  async function confirm() {
    setBusy(true);
    try {
      if (dialog === 'import') {
        const imported = await db.importBackup(backup);
        setProgress(imported.progress);
        setScope(imported.scope);
        setConstructionScope((await db.settings.get('constructionScope'))?.value === 'all' ? 'all' : 'priority');
      } else {
        await db.reset(resetModule);
        if (resetModule !== 'flashcards') {
          setProgress(rows => rows.filter(row => isLegacyProgress(row) !== (resetModule === 'constructions')));
        }
      }
      setStorageFailed(false);
      setMessage({ text: dialog === 'import' ? 'Прогрес імпортовано.' : 'Прогрес скинуто.' });
    } catch {
      setStorageFailed(true);
      setMessage({ text: 'Змінити збережений прогрес не вдалося.', error: true });
    } finally {
      setBusy(false);
      setDialog(undefined);
      setBackup(undefined);
    }
  }

  const filter = (
    <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center">
      {legacyMode ? <TextField select size="small" label="Набір конструкцій" value={constructionScope} sx={{ minWidth: 160 }}
        onChange={event => {
          const value = event.target.value as 'priority' | 'all';
          setConstructionScope(value);
          void db.settings.put({ key: 'constructionScope', value }).catch(() => setStorageFailed(true));
        }}>
        <MenuItem value="priority">Пріоритетні</MenuItem><MenuItem value="all">Усі</MenuItem>
      </TextField> : <TextField select size="small" label="Рівень словника" value={scope} sx={{ minWidth: 160 }}
        onChange={event => void changeScope(event.target.value as Scope)}>
        {scopes.map(value => <MenuItem key={value} value={value}>{value === 'all' || value === 'unclassified' ? scopeLabels[value] : value}</MenuItem>)}
      </TextField>}
      <Chip label={`Слів: ${activePool.length}`} />
    </Stack>
  );

  return (
    <Box className="shell">
      <Stack component="header" direction="row" alignItems="center" spacing={1} sx={{ mb: 3, minHeight: 46 }}>
        {page === 'home' ? <>
          <MenuBook color="primary" />
          <Typography fontWeight={800} sx={{ flex: 1 }}>Deutsch Trainer</Typography>
          <Button aria-label="Налаштування" sx={{ minWidth: 46, px: 0 }} onClick={() => go('settings')}><Settings /></Button>
        </> : <Button startIcon={<ArrowBack />} disabled={busy} onClick={() => go(session?.mistakes && (page === 'quiz' || page === 'results') ? 'mistakes' : ['quiz', 'results', 'mistakes'].includes(page) ? 'trainer' : page === 'dictionary' ? dictionaryBack : 'home')}>Назад</Button>}
      </Stack>
      <Stack component="main" spacing={2.5}>
        {storageFailed && <Alert severity="warning">Локальне сховище недоступне. Зміни можуть зникнути після закриття. За потреби експортуй прогрес.</Alert>}
        {message && <Alert severity={message.error ? 'error' : 'info'}>{message.text}</Alert>}
        {loading ? <Typography role="status">Завантаження прогресу…</Typography> : page === 'home' && <>
          <Typography component="h1" variant="h3" fontWeight={800}>Німецька щодня</Typography>
          <Stack spacing={1.5}>
            <Button variant="outlined" endIcon={<East />} onClick={() => go('flashcards')}>{moduleLabels.flashcards}</Button>
            {(['irregular', 'constructions'] as const).map(module => <Button key={module} variant="outlined" endIcon={<East />}
              onClick={() => { setTrainer(module); go('trainer'); }}>{moduleLabels[module]}</Button>)}
          </Stack>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button startIcon={<MenuBook />} onClick={() => go('dictionary')}>Словник</Button>
            <Button onClick={() => go('personal')}>Особистий словник</Button>
            <Button onClick={() => go('progress')}>Прогрес</Button>
          </Stack>
        </>}
        {page === 'trainer' && <>
          <Stack spacing={1.5} sx={{ pb: 1 }}>
            <Typography variant="h3" component="h1" fontWeight={800} sx={{ fontSize: { xs: '2.35rem', sm: '3.4rem' }, letterSpacing: '-.045em' }}>{moduleLabels[trainer]}</Typography>
            {filter}
          </Stack>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField select fullWidth label="Напрям перекладу" value={direction} onChange={e => setDirection(e.target.value as Direction)}>
                <MenuItem value="mixed">Змішаний</MenuItem><MenuItem value="de-uk">Deutsch → Українська</MenuItem><MenuItem value="uk-de">Українська → Deutsch</MenuItem>
              </TextField>
              <TextField select fullWidth label="Довжина сесії" value={length}
                onChange={e => setLength(['all', 'both'].includes(e.target.value) ? e.target.value as Length : Number(e.target.value) as Length)}>
                <MenuItem value={5}>5 запитань</MenuItem><MenuItem value={10}>10 запитань</MenuItem><MenuItem value={20}>20 запитань</MenuItem>
                <MenuItem value="all">Усі запитання для набору</MenuItem><MenuItem value="both">Обидва напрями (рівень 1)</MenuItem>
              </TextField>
            </Stack>
          </Paper>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.25 }}>
            {activeLevels.map((name, index) => <Button key={name} variant="outlined" endIcon={<East />}
              sx={{ justifyContent: 'space-between', textAlign: 'left', py: 1.4, px: 2, bgcolor: 'background.paper' }}
              disabled={!legacyMode && index === 4 && !examplesCount} onClick={() => start(index + 1)}>
              <Box><Typography component="span" display="block" color="text.primary" fontWeight={750}>{index + 1}. {name}</Typography>
                <Typography component="span" variant="body2" color="text.secondary">{legacyMode ? legacyDescriptions[index] : index === 4 ? (examplesCount ? `${descriptions[index]} · ${examplesCount}` : 'У цьому наборі поки немає прикладів') : descriptions[index]}</Typography></Box>
            </Button>)}
          </Box>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography component="h2" variant="h6">Мій прогрес</Typography>
            <Typography color="text.secondary">Правильно {stats.correct} · Помилок {stats.incorrect} · Повторити {difficult.length}</Typography>
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 1 }}>
              <Button startIcon={<MenuBook />} onClick={() => go('dictionary')}>Словник</Button>
              <Button onClick={() => go('mistakes')}>Мої помилки</Button>
            </Stack>
          </Paper>
        </>}
        {page === 'quiz' && session && current && <Quiz key={session.index} question={current} index={session.index}
          count={session.questions.length} title={session.mistakes ? 'Мої помилки' : activeLevels[session.level - 1]} save={record} next={next} />}
        {page === 'results' && session && <Paper variant="outlined" sx={{ p: 3 }}>
          <Stack spacing={2}>
            <Typography component="h1" variant="h4">Підсумок сесії</Typography>
            <Typography variant="h3" color="primary">{Math.round(100 * session.correct / session.questions.length)}%</Typography>
            <Typography>Правильно {session.correct} · Помилок {session.incorrect}</Typography>
            <Typography color="text.secondary">{session.incorrect ? 'Повтори складні слова в розділі «Мої помилки».' : 'Спробуй «Автоматизм», щоб застосувати конструкції в різних вправах.'}</Typography>
            <Button variant="contained" onClick={() => start(session.level, session.mistakes)}>Почати знову</Button>
            <Button onClick={() => go('home')}>На головну</Button>
          </Stack>
        </Paper>}
        {page === 'flashcards' && <>
          <Typography component="h1" variant="h4">Словникові картки</Typography>
          <Flashcards />
        </>}
        {page === 'personal' && <>
          <Typography component="h1" variant="h4">Особистий словник</Typography>
          <PersonalVocabulary />
        </>}
        {page === 'progress' && <>
          <Typography component="h1" variant="h4">Прогрес</Typography>
          <Typography>{moduleLabels.irregular} · Правильно {irregularStats.correct} · Помилок {irregularStats.incorrect}</Typography>
          <Typography>{moduleLabels.constructions} · Правильно {legacyStats.correct} · Помилок {legacyStats.incorrect}</Typography>
          <Typography>{moduleLabels.flashcards} · Оцінено слів {cardCount}</Typography>
        </>}
        {(page === 'dictionary' || page === 'mistakes') && <>
          <Typography component="h1" variant="h4">{page === 'dictionary' ? 'Словник' : 'Мої помилки'}</Typography>
          {filter}
          {page === 'dictionary' && <TextField select label="Словник модуля" value={trainer}
            onChange={event => setTrainer(event.target.value as typeof trainer)}>
            <MenuItem value="irregular">{moduleLabels.irregular}</MenuItem>
            <MenuItem value="constructions">{moduleLabels.constructions}</MenuItem>
          </TextField>}
          {page === 'dictionary' ? <TextField label="Пошук німецькою або українською" value={search} onChange={e => setSearch(e.target.value)} />
            : <Button variant="contained" disabled={!difficult.length} onClick={() => start(6, true)}>Повторити складні слова</Button>}
          {(() => {
            const query = search.trim().toLowerCase();
            const entries = page === 'mistakes' ? difficult : activePool.filter(entry =>
              ('forms' in entry
                ? [construction(entry), ...learningTranslations(entry), ...entry.examples.flatMap(example => [example.de, example.uk])]
                : [legacyLabel(entry), entry.translationUk, entry.exampleDe, entry.exampleUk]).some(value => value.toLowerCase().includes(query)));
            if (!entries.length) return <Alert severity="info">{page === 'mistakes' ? 'У цьому наборі поки немає слів для повторення.' : 'Слів за цим запитом не знайдено.'}</Alert>;
            return entries.map(entry => {
              const rows = progress.filter(row => row.id === entry.id);
              const counts = total(rows);
              return <Paper key={entry.id} variant="outlined" sx={{ p: 2 }}>
                {'forms' in entry ? <>
                <Typography component="h2" variant="h6" lang="de">{construction(entry)}</Typography>
                <Typography>{learningTranslations(entry).join(' · ')}</Typography>
                <Typography variant="body2" color="text.secondary">{entry.level ?? 'Без рівня'}</Typography>
                <VerbForms entry={entry} />
                {entry.separablePrefix && <Typography variant="body2">Відокремлюваний префікс · {entry.separablePrefix}</Typography>}
                {entry.reflexive === 'required' && <Typography variant="body2">Зворотне дієслово</Typography>}
                {entry.examples.map(example => <Box key={example.id} sx={{ mt: 1 }}>
                  <Typography lang="de" color="primary">{example.de}</Typography>
                  <Typography color="text.secondary">{example.uk}</Typography>
                </Box>)}
                {entry.needsReview && <Typography variant="body2" color="warning.main">В оригіналі є позначка для перевірки. У вправах використано уточнений переклад.</Typography>}
                <Box component="details" sx={{ my: 1 }}>
                  <Typography component="summary" variant="body2">Джерело · сторінки {entry.source.pages.join(', ')}</Typography>
                  {entry.translations.source.length > 0 && <Typography variant="body2">Запис у джерелі · {entry.translations.source.join(' · ')}</Typography>}
                  <Typography variant="body2">{entry.source.rawIds.join(' · ')}</Typography>
                </Box>
                </> : <>
                  <Typography component="h2" variant="h6" lang="de">{legacyLabel(entry)}</Typography>
                  <Typography>{entry.translationUk}</Typography>
                  <Typography lang="de" color="primary">{entry.exampleDe}</Typography>
                  <Typography color="text.secondary">{entry.exampleUk}</Typography>
                  {entry.reflexiveCase && <Typography variant="body2">Зворотний займенник · {entry.reflexiveCase}</Typography>}
                </>}
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Правильно {counts.correct} · Помилок {counts.incorrect}</Typography>
                {rows.some(row => row.priority > 0) && <Typography variant="body2" color="text.secondary">
                  Наступне повторення · {new Date(Math.min(...rows.filter(row => row.priority > 0).map(row => row.due))).toLocaleString('uk-UA')}
                </Typography>}
              </Paper>;
            });
          })()}
        </>}
        {page === 'settings' && <>
          <Typography component="h1" variant="h4">Налаштування</Typography>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1}>
              <Typography component="h2" variant="h6">Офлайн-доступ</Typography>
              <Typography role="status">{offlineLabels[offline.status]}</Typography>
              {offline.status === 'update' && <Button variant="contained" onClick={() => void offline.applyUpdate()}>Оновити</Button>}
              {offline.status === 'error' && <Button onClick={() => window.location.reload()}>Перевірити знову</Button>}
              <Typography color="text.secondary">Версія {version} · Словник {datasetVersion}</Typography>
            </Stack>
          </Paper>
          <Button variant="outlined" onClick={() => void download()}>Експортувати прогрес</Button>
          <Button variant="outlined" onClick={() => fileInput.current?.click()}>Імпортувати прогрес</Button>
          <input ref={fileInput} type="file" hidden accept=".json,application/json" onChange={event => {
            void readFile(event.target.files?.[0]); event.target.value = '';
          }} />
          <TextField select label="Модуль для скидання" value={resetModule} onChange={event => setResetModule(event.target.value as Module)}>
            {(Object.keys(moduleLabels) as Module[]).map(module => <MenuItem key={module} value={module}>{moduleLabels[module]}</MenuItem>)}
          </TextField>
          <Button color="error" variant="outlined" onClick={() => setDialog('reset')}>Скинути прогрес</Button>
        </>}
      </Stack>
      <Dialog open={Boolean(dialog)} onClose={() => { if (!busy) { setDialog(undefined); setBackup(undefined); } }}>
        <DialogTitle>{dialog === 'import' ? 'Імпортувати прогрес?' : 'Скинути прогрес?'}</DialogTitle>
        <DialogContent>{dialog === 'import' ? 'Дані з файлу буде додано. Якщо запис уже є, буде використано версію з файлу.' : `Прогрес модуля «${moduleLabels[resetModule]}» буде видалено з цього пристрою.`}</DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => { setDialog(undefined); setBackup(undefined); }}>Скасувати</Button>
          <Button disabled={busy} color={dialog === 'reset' ? 'error' : 'primary'} onClick={() => void confirm()}>
            {dialog === 'import' ? 'Імпортувати' : 'Скинути'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
