// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import Quiz from '../src/QuizScreen';
import { db } from '../src/database';
import { scoped } from '../src/vocabulary';

vi.mock('../src/offline', () => ({ useOffline: () => ({ status: 'unsupported', applyUpdate: vi.fn() }) }));
beforeEach(async () => {
  window.scrollTo = vi.fn();
  await db.settings.clear();
  await db.progress.clear();
  await db.cardReviews.clear();
  await db.personal.clear();
});
afterEach(cleanup);

it('persists the selected CEFR scope and returns from dictionary and quiz', async () => {
  const view = render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Неправильні дієслова' }));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Рівень словника' }));
  fireEvent.click(await screen.findByRole('option', { name: 'C1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Словник' }));
  expect(screen.getByText(`Слів: ${scoped('C1').length}`)).toBeTruthy();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'rinnen' } });
  expect(screen.getByRole('heading', { name: 'rinnen' })).toBeTruthy();
  expect(within(screen.getByLabelText('Форми дієслова')).getByText('ist geronnen')).toBeTruthy();
  expect(screen.getByText('струменіти · текти · точитися')).toBeTruthy();
  expect(screen.getByText('В оригіналі є позначка для перевірки. У вправах використано уточнений переклад.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  expect((screen.getByRole('button', { name: /5\. Реальні речення/ }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /1\. Значення/ }));
  expect(screen.getByRole('progressbar')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  view.unmount();
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Неправильні дієслова' }));
  expect((await screen.findByRole('combobox', { name: 'Рівень словника' })).textContent).toBe('C1');
});

it('records self-assessment only after seeing the source example and confirming', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Неправильні дієслова' }));
  fireEvent.click(screen.getByRole('button', { name: /5\. Реальні речення/ }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Твій переклад' }), { target: { value: 'Mein Versuch.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Показати зразок' }));
  expect(await db.progress.count()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Хочу повторити' }));
  await screen.findByText('Позначено для повторення.');
  expect((await db.progress.toArray())[0]).toMatchObject({ incorrect: 1, exercise: 'sentence' });
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  fireEvent.click(screen.getByRole('button', { name: 'Мої помилки' }));
  expect(screen.getByLabelText('Форми дієслова')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Повторити складні слова' }));
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
  expect(screen.getByRole('textbox', { name: 'Твій переклад' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Мої помилки' })).toBeTruthy();
});

it('reveals all forms on a flashcard and conceals them on the next card', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Словникові картки' }));
  await screen.findByText('Доступно 189');
  await waitFor(() => expect((screen.getByRole('button', { name: 'Почати картки' }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole('button', { name: 'Почати картки' }));
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Показати відповідь' }));
  const forms = within(screen.getByLabelText('Форми дієслова'));
  for (const word of ['beginnen', 'begann', 'hat begonnen', 'beginnt']) expect(forms.getByText(word)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Знаю' }));
  expect(await screen.findByRole('heading', { name: 'залишатися' })).toBeTruthy();
  expect(await db.cardReviews.get(['verb-beginnen', 'de-uk'])).toMatchObject({ rating: 'known' });
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
});

it.each([true, false])('shows variant forms only after a form exercise is answered (correct: %s)', async correct => {
  const entry = scoped('all').find(item => item.id === 'verb-erschrecken')!;
  const save = vi.fn(async (_ok: boolean) => {});
  const example = entry.examples[0];
  render(<Quiz question={{
    entry, example, type: 'perfect', prompt: entry.de, answers: ['sein erschrocken', 'haben erschreckt'],
  }} index={0} count={1} title="Perfekt" save={save} next={vi.fn()} />);
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
  expect(screen.queryByText(/erschrocken/)).toBeNull();
  expect(screen.queryByText(example.de)).toBeNull();
  expect(screen.queryByText(example.uk)).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Твоя відповідь' }), {
    target: { value: correct ? 'sein erschrocken' : 'haben erschrocken' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Перевірити' }));
  const forms = within(await screen.findByLabelText('Форми дієслова'));
  expect(forms.getByText('ist erschrocken / hat erschreckt')).toBeTruthy();
  expect(forms.getByText('Präsens (er/sie/es)')).toBeTruthy();
  expect(screen.getByText(example.de)).toBeTruthy();
  expect(screen.getByText(example.uk)).toBeTruthy();
  expect(save).toHaveBeenCalledWith(correct);
});

it('edits a personal card, limits its retry, and confirms deletion', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Особистий словник' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Німецьке слово' }), { target: { value: 'der Termin' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Український переклад' }), { target: { value: 'запис' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Приклад німецькою' }), { target: { value: 'Der Termin ist morgen.' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Переклад прикладу' }), { target: { value: 'Зустріч завтра.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Додати слово' }));
  await screen.findByText('der Termin');
  fireEvent.click(await screen.findByRole('button', { name: 'Редагувати' }));
  expect((screen.getByRole('textbox', { name: 'Приклад німецькою' }) as HTMLTextAreaElement).value).toBe('Der Termin ist morgen.');
  fireEvent.change(screen.getByRole('textbox', { name: 'Переклад прикладу' }), { target: { value: 'Завтра зустріч.' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Український переклад' }), { target: { value: 'зустріч' } });
  fireEvent.click(screen.getByRole('button', { name: 'Зберегти зміни' }));
  await screen.findByText('зустріч');
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  fireEvent.click(screen.getByRole('button', { name: 'Словникові картки' }));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Набір карток' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Особисті слова' }));
  await screen.findByText('Доступно 1');
  fireEvent.click(screen.getByRole('button', { name: 'Почати картки' }));
  for (let attempt = 0; attempt < 2; attempt++) {
    fireEvent.click(await screen.findByRole('button', { name: 'Показати відповідь' }));
    expect(screen.getByText('зустріч')).toBeTruthy();
    expect(screen.getByText('Der Termin ist morgen.')).toBeTruthy();
    expect(screen.getByText('Завтра зустріч.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Не знаю' }));
  }
  await screen.findByRole('heading', { name: 'Підсумок карток' });
  expect(screen.getByText('Оцінок 2 · Не знаю 2 · Важко 0 · Знаю 0')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  fireEvent.click(screen.getByRole('button', { name: 'Особистий словник' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Видалити' }));
  expect(await db.personal.count()).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Видалити слово' }));
  await waitFor(async () => expect(await db.personal.count()).toBe(0));
});

it('opens the restored trainer with its dictionary, priority filter, and saved mistakes', async () => {
  await db.record('bitten-um-A', 'prep-choice', false);
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Дієслова з прийменниками' }));
  expect(screen.getByText('Слів: 31')).toBeTruthy();
  expect(screen.getByRole('button', { name: /4\. Напиши прийменник/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Словник' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'bitten um' } });
  expect(screen.getByRole('heading', { name: 'bitten um + Akkusativ' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  fireEvent.click(screen.getByRole('button', { name: 'Мої помилки' }));
  expect(screen.getByRole('heading', { name: 'bitten um + Akkusativ' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Повторити складні слова' }));
  expect(screen.getByRole('button', { name: 'um' })).toBeTruthy();
});

it('interpolates the selected module in the reset confirmation', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Налаштування' }));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Модуль для скидання' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Словникові картки' }));
  fireEvent.click(screen.getByRole('button', { name: 'Скинути прогрес' }));
  expect(within(screen.getByRole('dialog')).getByText('Прогрес модуля «Словникові картки» буде видалено з цього пристрою.')).toBeTruthy();
});

it('rotates reverse prompts and original and authored examples across sessions', async () => {
  await db.rateCard('verb-spielen', 'uk-de', 'hard', 0, false);
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Словникові картки' }));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Напрям карток' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Українська → Deutsch' }));
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Повторення карток' }));
  fireEvent.click(await screen.findByRole('option', { name: 'Складні' }));
  await screen.findByText('Доступно 1');
  const entry = scoped('all').find(item => item.id === 'verb-spielen')!;
  const prompts = [entry.translations.primary, entry.translations.alternatives[0]];
  expect(prompts[1]).toBeTruthy();
  expect(entry.examples).toHaveLength(5);
  for (const [index, example] of entry.examples.entries()) {
    fireEvent.click(screen.getByRole('button', { name: 'Почати картки' }));
    expect(screen.getByRole('heading', { name: prompts[index % prompts.length] })).toBeTruthy();
    expect(screen.queryByText(example.de)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Показати відповідь' }));
    expect(screen.getByText(example.de)).toBeTruthy();
    expect(screen.getByText(example.uk)).toBeTruthy();
    for (const other of entry.examples.filter(item => item.id !== example.id)) expect(screen.queryByText(other.de)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Важко' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Нова сесія' }));
  }
});
