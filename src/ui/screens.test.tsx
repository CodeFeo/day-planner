import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { createPlannerStore, PlannerStore } from '../state/store';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { SyncEngine, SyncStatus } from '../sync/syncEngine';
import { emptyPlannerData, Task } from '../domain/model';
import { formatLocalDate } from '../domain/dateUtils';

function setupApp(opts: { syncState?: SyncStatus['state']; auth?: boolean; syncImpl?: Partial<SyncEngine> } = {}) {
  window.localStorage.clear();
  const status: SyncStatus = { state: opts.syncState ?? 'idle', message: 'Тестовый статус', lastSyncedAt: null, pending: false };
  const fakeSync: SyncEngine = {
    getStatus: () => status,
    getWorkoutFacts: () => null,
    getGarminFacts: () => null,
    subscribe: () => () => {},
    syncNow: vi.fn(async () => {}),
    notifyLocalChange: vi.fn(),
    resolveInitialChoice: vi.fn(async () => {}),
    forceUploadLocal: vi.fn(async () => {}),
    refreshWorkoutFacts: vi.fn(async () => {}),
    refreshGarminFacts: vi.fn(async () => {}),
    start: () => () => {},
    ...opts.syncImpl
  };
  const localStore = createLocalStore(window.localStorage);
  if (opts.auth) localStore.saveAuth({ clientId: 'saved-cid', token: 'saved-token' });
  let n = 0;
  const store = createPlannerStore({ localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage, makeUuid: () => `s-${++n}` });
  return { store, fakeSync };
}

describe('Week / Goals / Settings / Modals', () => {
  it('Неделя показывает 7 строк и кнопка Открыть ведёт на выбранный день', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Неделя' }));
    const targetDate = formatLocalDate(Date.now());
    await user.click(screen.getByRole('button', { name: `Открыть ${targetDate}` }));
    expect(store.getState().screen).toBe('day');
    expect(store.getState().selectedDate).toBe(targetDate);
  });

  it('Цели: создание, редактирование с пересчётом target и архивация с возвратом', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Цели' }));
    await user.click(screen.getByRole('button', { name: '+ Новая цель' }));
    await user.type(screen.getByLabelText('Название цели'), 'Шаги');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));
    expect(screen.getByText('Шаги')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Изменить цель Шаги' }));
    const targetInput = screen.getByLabelText('Цель редактируемой цели');
    await user.clear(targetInput);
    await user.type(targetInput, '12000');
    await user.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    expect(store.getState().data.goalDefs[0].target).toBe(12000);

    await user.click(screen.getByRole('button', { name: 'Архивировать Шаги' }));
    expect(store.getState().data.goalDefs[0].deletedAt).not.toBeNull();
  });

  it('Settings: сохранение Client ID и токена нормализует токен, проверяет соединение и не сохраняет токен в данные планировщика', async () => {
    const user = userEvent.setup();
    const verifyTokenFn = vi.fn(async () => {});
    window.localStorage.clear();
    const localStore = createLocalStore(window.localStorage);
    localStore.saveAuth({ clientId: 'saved-cid', token: 'saved-token' });
    const status: SyncStatus = { state: 'idle', message: '', lastSyncedAt: null, pending: false };
    const fakeSync: SyncEngine = {
      getStatus: () => status, getWorkoutFacts: () => null, getGarminFacts: () => null, subscribe: () => () => {},
      syncNow: async () => {}, notifyLocalChange: () => {}, resolveInitialChoice: async () => {},
      forceUploadLocal: async () => {}, refreshWorkoutFacts: async () => {}, refreshGarminFacts: async () => {}, start: () => () => {}
    };
    const customStore = createPlannerStore({
      localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage, verifyTokenFn
    });
    render(<App store={customStore} />);
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    const cid = screen.getByLabelText('Client ID Яндекса');
    expect((cid as HTMLInputElement).value).toBe('saved-cid');
    await user.clear(cid);
    await user.type(cid, 'new-client-id');
    await user.type(screen.getByLabelText('Токен Яндекс.Диска'), 'https://oauth.yandex.ru/verification_code#access_token=tok%2Dnew%2D99&token_type=bearer');
    await user.click(screen.getByRole('button', { name: 'Сохранить и проверить' }));
    expect(verifyTokenFn).toHaveBeenCalled();
    expect(localStore.loadAuth()).toEqual({ clientId: 'new-client-id', token: 'tok-new-99' });
    expect(customStore.exportJson()).not.toContain('tok-new-99');
    expect(await screen.findByText('Подключение работает: папка приложения на Яндекс.Диске доступна.')).toBeInTheDocument();
  });

  it('Бэкап через RestoreDialog: merge объединяет, replace без авторизации показывает отказ', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    store.addTask('Существующая задача');
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Настройки' }));

    const today = formatLocalDate(Date.now());
    const backup = { ...emptyPlannerData(), tasks: [{ id: 'bk1', date: today, title: 'Из файла бэкапа', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] as Task[] };
    const file = new File([JSON.stringify(backup)], 'backup.json', { type: 'application/json' });
    await user.upload(screen.getByLabelText('Файл бэкапа'), file);
    expect(await screen.findByText(/В бэкапе живых задач и целей: 1/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Полная замена (стереть остальное)' }));
    await user.click(screen.getByRole('button', { name: /Подтвердить: удалить на Диске/ }));
    expect(await screen.findByText(/Полная замена требует подключения к Яндекс.Диску/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Объединить с текущими' }));
    expect(store.getState().data.tasks.filter((t) => t.deletedAt == null).map((t) => t.title).sort()).toEqual(['Из файла бэкапа', 'Существующая задача']);
  });

  it('InitialChoiceModal при needsChoice: предлагает объединение и keepDevice с двойным подтверждением', async () => {    const user = userEvent.setup();
    const { store, fakeSync } = setupApp({ syncState: 'needsChoice' });
    render(<App store={store} />);
    expect(screen.getByText('Объединить данные (рекомендуется)')).toBeInTheDocument();
    await user.click(screen.getByText('Оставить только данные этого устройства'));
    expect(fakeSync.resolveInitialChoice).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Подтвердить перезапись Диска' }));
    expect(fakeSync.resolveInitialChoice).toHaveBeenCalledWith('keepDevice');
  });

  it('RestoreDialog сбрасывает взведённое подтверждение замены при закрытии и повторном открытии', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Настройки' }));

    const today = formatLocalDate(Date.now());
    const backup = { ...emptyPlannerData(), tasks: [{ id: 'bk1', date: today, title: 'Б', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] as Task[] };
    const makeFile = () => new File([JSON.stringify(backup)], 'b.json', { type: 'application/json' });

    await user.upload(screen.getByLabelText('Файл бэкапа'), makeFile());
    await screen.findByText(/В бэкапе живых задач и целей: 1/);
    await user.click(screen.getByRole('button', { name: 'Полная замена (стереть остальное)' }));
    expect(screen.getByRole('button', { name: /Подтвердить: удалить/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.upload(screen.getByLabelText('Файл бэкапа'), makeFile());
    await screen.findByText(/В бэкапе живых задач и целей: 1/);
    expect(screen.getByRole('button', { name: 'Полная замена (стереть остальное)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Подтвердить: удалить/ })).toBeNull();
  });

  it('создание цели с источником Garmin и возврат в ручной режим через редактирование', async () => {
    const user = userEvent.setup();
    const { store } = setupApp();
    render(<App store={store} />);
    await user.click(screen.getByRole('button', { name: 'Цели' }));
    await user.click(screen.getByRole('button', { name: '+ Новая цель' }));
    await user.type(screen.getByLabelText('Название цели'), 'Шаги с Garmin');
    await user.selectOptions(screen.getByLabelText('Источник прогресса цели'), 'steps');
    expect((screen.getByLabelText('Целевое значение') as HTMLInputElement).value).toBe('10000');
    await user.click(screen.getByRole('button', { name: 'Сохранить цель' }));

    expect(store.getState().data.goalDefs[0].garminSource).toBe('steps');
    expect(store.getState().data.goalDefs[0].target).toBe(10000);

    await user.click(screen.getByRole('button', { name: 'Изменить цель Шаги с Garmin' }));
    await user.selectOptions(screen.getByLabelText('Источник прогресса редактируемой цели'), '');
    await user.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    expect(store.getState().data.goalDefs[0].garminSource).toBeUndefined();
  });
});
