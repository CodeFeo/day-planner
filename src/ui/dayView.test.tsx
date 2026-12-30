import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createPlannerStore, PlannerStore } from '../state/store';
import { PlannerProvider } from '../state/context';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { SyncEngine } from '../sync/syncEngine';
import { DayView, ToastHost } from './DayView';
import { formatNumberRu } from './formatters';
import { WorkoutFacts } from '../domain/model';
import { formatLocalDate } from '../domain/dateUtils';

function makeTestStore(facts: WorkoutFacts | null = null): PlannerStore {
  const idle = { state: 'idle' as const, message: '', lastSyncedAt: null, pending: false };
  const fakeSync: SyncEngine = {
    getStatus: () => idle,
    getWorkoutFacts: () => facts,
    subscribe: () => () => {},
    syncNow: async () => {},
    notifyLocalChange: () => {},
    resolveInitialChoice: async () => {},
    forceUploadLocal: async () => {},
    refreshWorkoutFacts: async () => {},
    start: () => () => {}
  };
  window.localStorage.clear();
  const localStore = createLocalStore(window.localStorage);
  return createPlannerStore({
    localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage, makeUuid: (() => { let n = 0; return () => `u-${++n}`; })()
  });
}

function renderDay(store: PlannerStore) {
  return render(<PlannerProvider store={store}><DayView /><ToastHost /></PlannerProvider>);
}

describe('DayView UI', () => {
  it('добавляет задачу, отмечает её и переключается на другой день стрелками', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.type(screen.getByLabelText('Новая задача'), 'Позвонить маме');
    await user.click(screen.getByRole('button', { name: 'Добавить' }));
    expect(screen.getByText('Позвонить маме')).toBeInTheDocument();

    const before = store.getState().selectedDate;
    await user.click(screen.getByLabelText('Следующий день'));
    expect(screen.queryByText('Позвонить маме')).toBeNull(); // на завтра этой задачи нет
    await user.click(screen.getByLabelText('Предыдущий день'));
    expect(store.getState().selectedDate).toBe(before);

    await user.click(screen.getByRole('button', { name: 'Задача Позвонить маме' }));
    expect(store.getState().data.tasks[0].done).toBe(true);
  });

  it('удаление задачи показывает тост с Отменить, который возвращает задачу', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.type(screen.getByLabelText('Новая задача'), 'Удаляемая');
    await user.click(screen.getByRole('button', { name: 'Добавить' }));
    await user.click(screen.getByRole('button', { name: 'Удалить Удаляемая' }));
    expect(screen.queryByText('Удаляемая')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Отменить' }));
    expect(screen.getByText('Удаляемая')).toBeInTheDocument();
  });

  it('создаёт цель с прогрессом через форму, меняет прогресс кнопкой шага и вводом с запятой', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.click(screen.getByRole('button', { name: '+ Добавить цель с прогрессом' }));
    await user.clear(screen.getByLabelText('Название цели'));
    await user.type(screen.getByLabelText('Название цели'), 'Вода');
    await user.clear(screen.getByLabelText('Целевое значение'));
    await user.type(screen.getByLabelText('Целевое значение'), '2');
    await user.clear(screen.getByLabelText('Единица измерения'));
    await user.type(screen.getByLabelText('Единица измерения'), 'л');
    await user.clear(screen.getByLabelText('Шаг кнопки'));
    await user.type(screen.getByLabelText('Шаг кнопки'), '0,25');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));

    expect(screen.getByText('Вода')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Увеличить Вода' }));
    expect(store.getState().data.goalProgress[0].value).toBe(0.25);

    await user.click(screen.getByTitle('Ввести точное значение'));
    const input = screen.getByLabelText('Точное значение: Вода');
    await user.clear(input);
    await user.type(input, '1,5');
    await user.click(screen.getByRole('button', { name: 'ОК' }));
    expect(store.getState().data.goalProgress[0].value).toBe(1.5);
  });

  it('блокирует сохранение невалидной цели (цель 0) и показывает ошибку', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.click(screen.getByRole('button', { name: '+ Добавить цель с прогрессом' }));
    await user.type(screen.getByLabelText('Название цели'), 'Нулевая');
    await user.clear(screen.getByLabelText('Целевое значение'));
    await user.type(screen.getByLabelText('Целевое значение'), '0');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));
    expect(screen.getByText(/Проверьте название, цель/)).toBeInTheDocument();
    expect(store.getState().data.goalDefs).toHaveLength(0);
  });

  it('карточка тренировки: план по расписанию, факт и кнопка открытия только на Android', async () => {
    const origUa = navigator.userAgent;
    try {
      const store = makeTestStore(null);
      const today = formatLocalDate(Date.now());
      const dow = ((new Date(today).getDay() + 6) % 7) + 1;
      const factsPlan: WorkoutFacts = {
        format: 'WorkoutFacts', version: 1, exportedAt: 'x',
        reminders: [{ dayOfWeek: dow, hour: 18, minute: 30, enabled: true }], recentWorkouts: []
      };
      const s1 = makeTestStore(factsPlan);
      Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Windows NT 10.0) Chrome', configurable: true });
      const r1 = renderDay(s1);
      expect(screen.getByText('План 18:30')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Открыть в приложении/ })).toBeNull();
      r1.unmount();

      Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 13) Huawei', configurable: true });
      const factsDone: WorkoutFacts = {
        ...factsPlan,
        recentWorkouts: [{ id: 1, title: 'Верх', templateName: 'Верх', date: today, startedAt: null, finishedAt: null, durationSec: 3240, tonnageKg: 6240, recordsCount: 1, doneSets: 18, exerciseCount: 5 }]
      };
      const s2 = makeTestStore(factsDone);
      renderDay(s2);
      expect(screen.getByText('✓ Засчитана автоматически')).toBeInTheDocument();
      expect(screen.getByText('Верх')).toBeInTheDocument();
      expect(screen.getByText('6 240 кг')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Открыть в приложении/ }).getAttribute('href')).toBe('workoutapp://open');
    } finally {
      Object.defineProperty(navigator, 'userAgent', { value: origUa, configurable: true });
    }
  });

  it('formatNumberRu форматирует тысячи и дроби по-русски', () => {
    expect(formatNumberRu(6240)).toBe('6 240');
    expect(formatNumberRu(0.25)).toBe('0,25');
  });

  it('перенос остатка требует подтверждения: Отмена не переносит, Перенести — переносит', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.type(screen.getByLabelText('Новая задача'), 'Перенести меня');
    await user.click(screen.getByRole('button', { name: 'Добавить' }));

    const origDate = store.getState().selectedDate;
    await user.click(screen.getByRole('button', { name: /Перенести остаток/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/Перенести на .* 1 задач/);

    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(store.getState().data.tasks.find((t) => t.title === 'Перенести меня')!.date).toBe(origDate);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Перенести остаток/ }));
    await user.click(screen.getByRole('button', { name: 'Перенести' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.getState().data.tasks.find((t) => t.title === 'Перенести меня')!.date).not.toBe(origDate);
  });

  it('клик по названию задачи переключает done, а клик по кнопке чекбокса не переключает дважды', async () => {
    const user = userEvent.setup();
    const store = makeTestStore();
    renderDay(store);
    await user.type(screen.getByLabelText('Новая задача'), 'Клик по строке');
    await user.click(screen.getByRole('button', { name: 'Добавить' }));

    await user.click(screen.getByText('Клик по строке'));
    expect(store.getState().data.tasks[0].done).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Задача Клик по строке' }));
    expect(store.getState().data.tasks[0].done).toBe(false);
  });

  it('карточка тренировки на сегодня выбирает ближайшее будущее напоминание (6.5)', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 11, 30, 10, 0, 0));
      const facts: WorkoutFacts = {
        format: 'WorkoutFacts', version: 1, exportedAt: 'x',
        reminders: [{ dayOfWeek: 3, hour: 7, minute: 0, enabled: true }, { dayOfWeek: 3, hour: 18, minute: 30, enabled: true }],
        recentWorkouts: []
      };
      const s = makeTestStore(facts);
      renderDay(s);
      expect(screen.getByText('План 18:30')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
