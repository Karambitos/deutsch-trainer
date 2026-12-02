// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
});
afterEach(cleanup);

it('persists the selected CEFR scope and returns from dictionary and quiz', async () => {
  const view = render(<App />);
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Рівень словника' }));
  fireEvent.click(await screen.findByRole('option', { name: 'C1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Словник' }));
  expect(screen.getByText(`Слів: ${scoped('C1').length}`)).toBeTruthy();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'rinnen' } });
  expect(screen.getByRole('heading', { name: 'rinnen' })).toBeTruthy();
  expect(within(screen.getByLabelText('Форми дієслова')).getByText('ist geronnen')).toBeTruthy();
  expect(screen.getByText('струменіти · текти · точитися')).toBeTruthy();
  expect(screen.getByText('В оригіналі є позначка для перевірки. У вправах використано уточнений переклад.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  expect((screen.getByRole('button', { name: /5\. Реальні речення/ }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: /1\. Значення/ }));
  expect(screen.getByRole('progressbar')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }));
  view.unmount();
  render(<App />);
  expect((await screen.findByRole('combobox', { name: 'Рівень словника' })).textContent).toBe('C1');
});

it('records self-assessment only after seeing the source example and confirming', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /5\. Реальні речення/ }));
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
  fireEvent.click(await screen.findByRole('button', { name: 'Картки' }));
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Показати відповідь' }));
  const forms = within(screen.getByLabelText('Форми дієслова'));
  for (const word of ['beginnen', 'begann', 'hat begonnen', 'beginnt']) expect(forms.getByText(word)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Наступна картка' }));
  expect(screen.getByRole('heading', { name: 'bleiben' })).toBeTruthy();
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
});

it.each([true, false])('shows variant forms only after a form exercise is answered (correct: %s)', async correct => {
  const entry = scoped('all').find(item => item.id === 'verb-erschrecken')!;
  const save = vi.fn(async (_ok: boolean) => {});
  render(<Quiz question={{
    entry, type: 'perfect', prompt: entry.de, answers: ['sein erschrocken', 'haben erschreckt'],
  }} index={0} count={1} title="Perfekt" save={save} next={vi.fn()} />);
  expect(screen.queryByLabelText('Форми дієслова')).toBeNull();
  expect(screen.queryByText(/erschrocken/)).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Твоя відповідь' }), {
    target: { value: correct ? 'sein erschrocken' : 'haben erschrocken' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Перевірити' }));
  const forms = within(await screen.findByLabelText('Форми дієслова'));
  expect(forms.getByText('ist erschrocken / hat erschreckt')).toBeTruthy();
  expect(forms.getByText('Präsens (er/sie/es)')).toBeTruthy();
  expect(save).toHaveBeenCalledWith(correct);
});
