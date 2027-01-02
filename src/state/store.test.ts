import { describe, it, expect, vi, afterEach } from 'vitest';
import { createPlannerStore } from './store';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { SyncEngine, SyncStatus } from '../sync/syncEngine';
import { DiskApiError } from '../sync/yandexDisk';
import { emptyPlannerData, PlannerData, Task } from '../domain/model';
import { formatLocalDate } from '../domain/dateUtils';

function fakeSyncEngine(): SyncEngine & { notifyLocalChange: ReturnType<typeof vi.fn> } {
  const status: SyncStatus = { state: 'idle', message: '', lastSyncedAt: null, pending: false };
  return {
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
    start: () => () => {}
  };
}

const TODAY = formatLocalDate(Date.now());

function setup(extra: Partial<Parameters<typeof createPlannerStore>[0]> = {}) {
  const syncEngine = fakeSyncEngine();
  const storage = window.localStorage;
  const localStore = createLocalStore(storage);
  let t = 10_000;
  const clock = createClock(() => ++t, 300_000);
  let uuidN = 0;
  const store = createPlannerStore({ localStore, clock, syncEngine, storage, makeUuid: () => `id-${++uuidN}`, ...extra });
  return { store, localStore, syncEngine, storage };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('planner store', () => {
  it('добавление задачи, переключение done и редактирование', () => {
    const { store, localStore } = setup();
    expect(store.addTask('   ')).toBe(false);
    expect(store.addTask('Купить молоко', 'Вечер')).toBe(true);
    const t = store.getState().data.tasks[0];
    expect(t.date).toBe(TODAY);
    expect(t.timeLabel).toBe('Вечер');
    store.toggleTask(t.id);
    expect(store.getState().data.tasks[0].done).toBe(true);
    expect(localStore.loadMeta().pendingChanges).toBe(true);
    store.editTask(t.id, 'Купить овсяное молоко', '');
    expect(store.getState().data.tasks[0].title).toBe('Купить овсяное молоко');
  });

  it('удаление задачи и отмена через undoDelete в течение 5 сек', () => {
    vi.useFakeTimers();
    const { store } = setup();
    store.addTask('Временная');
    const id = store.getState().data.tasks[0].id;
    store.deleteTask(id);
    expect(store.getState().data.tasks[0].deletedAt).not.toBeNull();
    expect(store.getState().undoTaskId).toBe(id);
    store.undoDelete();
    expect(store.getState().data.tasks[0].deletedAt).toBeNull();
    expect(store.getState().undoTaskId).toBeNull();

    store.deleteTask(id);
    vi.advanceTimersByTime(5100);
    expect(store.getState().undoTaskId).toBeNull(); // тост погашен
    expect(store.getState().data.tasks[0].deletedAt).not.toBeNull(); // но удаление в силе
  });

  it('уведомление фоновой синхронизации перечитывает подтянутые задачи из localStore', () => {
    let notifyCb: (() => void) | null = null;
    const syncEngine = fakeSyncEngine();
    syncEngine.subscribe = (fn: () => void) => {
      notifyCb = fn;
      return () => { notifyCb = null; };
    };
    const localStore = createLocalStore(window.localStorage);
    const store = createPlannerStore({ localStore, clock: createClock(), syncEngine, storage: window.localStorage });
    const cleanup = store.start();
    const pulledTask: Task = {
      id: 'pulled', date: TODAY, title: 'Подтянутая с Диска', timeLabel: '', done: false,
      doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null
    };

    localStore.saveLocalData({ ...emptyPlannerData(), tasks: [pulledTask] }, { markDirty: false });
    notifyCb!();

    expect(store.getState().data.tasks).toContainEqual(pulledTask);
    cleanup();
  });

  it('показывает и закрывает тост о повреждённых локальных данных, сохраняя резервную копию', () => {
    window.localStorage.setItem('dayplanner.data.v1', '{corrupted-json');
    const { store } = setup();

    expect(store.getState().toast).toMatch(/поврежд/i);
    store.dismissToast();
    expect(store.getState().toast).toBeNull();
    expect(Object.keys(window.localStorage).some((key) => key.startsWith('dayplanner.corrupted.'))).toBe(true);
  });

  it('цели: создание с валидацией, шаг с запятой через setGoalValue, архивирование', () => {
    const { store } = setup();
    expect(store.addGoalDef({ title: '', unit: 'л', target: 2, step: 0.25, activeWeekdays: [1], colorTag: 'blue' })).toBe(false);
    expect(store.addGoalDef({ title: 'Вода', unit: 'л', target: 2, step: 0.25, activeWeekdays: [1,2,3,4,5,6,7], colorTag: 'cyan' })).toBe(true);
    const g = store.getState().data.goalDefs[0];
    store.stepGoal(g.id, TODAY, 0.25);
    expect(store.getState().data.goalProgress[0].value).toBe(0.25);
    expect(store.setGoalValue(g.id, TODAY, '1,5')).toBe(true);
    expect(store.getState().data.goalProgress[0].value).toBe(1.5);
    expect(store.setGoalValue(g.id, TODAY, 'abc')).toBe(false);
    store.archiveGoalDef(g.id);
    expect(store.getState().data.goalDefs[0].deletedAt).not.toBeNull();
    store.restoreGoalDef(g.id);
    expect(store.getState().data.goalDefs[0].deletedAt).toBeNull();
  });

  it('перенос остатка возвращает счётчики и показывает тост с числом дублей', () => {
    const { store } = setup();
    const d = store.getState().selectedDate;
    store.addTask('Сделать отчёт');
    store.addTask('Выполненная задача');
    const doneTask = store.getState().data.tasks[1];
    store.toggleTask(doneTask.id);
    const res = store.carryOver();
    expect(res.moved).toBe(1);
    expect(res.skippedDuplicates).toBe(0);
    expect(store.getState().toast).toContain('Перенесено: 1');
    expect(store.getState().data.tasks.find((t) => t.title === 'Сделать отчёт')!.date).not.toBe(d);
    expect(store.getState().data.tasks.find((t) => t.title === 'Выполненная задача')!.date).toBe(d);
  });

  it('бэкап: prepareRestore с валидацией, merge и replace (с readRemote и tombstones)', async () => {
    const { store } = setup();
    store.addTask('Местная задача');
    const remoteData: PlannerData = { ...emptyPlannerData(), tasks: [{ id: 'r1', date: TODAY, title: 'С Диска', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] };

    expect(store.prepareRestore('{bad').ok).toBe(false);
    const backupObj = { ...emptyPlannerData(), tasks: [{ id: 'b1', date: TODAY, title: 'Из бэкапа', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null }] };
    const prep = store.prepareRestore(JSON.stringify(backupObj));
    expect(prep.ok).toBe(true);
    if (prep.ok) expect(prep.itemCount).toBe(1);

    // replace без авторизации на Диске отказывает и не меняет данные:
    const denied = await store.confirmRestore('replace');
    expect(denied.ok).toBe(false);
    expect(store.getState().data.tasks).toHaveLength(1);

    // merge объединяет:
    await store.confirmRestore('merge');
    expect(store.getState().data.tasks.map((t) => t.title).sort()).toEqual(['Из бэкапа', 'Местная задача']);

    // теперь replace с авторизацией и readRemote — превращает прежние записи в tombstones:
    const setup2 = setup({ readRemote: async () => remoteData });
    setup2.store.saveAuth('cid', 'my-token');
    setup2.store.prepareRestore(JSON.stringify(backupObj));
    const rep = await setup2.store.confirmRestore('replace');
    expect(rep.ok).toBe(true);
    expect(setup2.syncEngine.syncNow).toHaveBeenCalled();
    const alive = setup2.store.getState().data.tasks.filter((t) => t.deletedAt == null).map((t) => t.id);
    expect(alive).toEqual(['b1']);
    const r1 = setup2.store.getState().data.tasks.find((t) => t.id === 'r1')!;
    expect(r1.deletedAt).not.toBeNull();
  });

  it('saveAuth нормализует вставленный URL с access_token, exportJson не содержит токен', () => {
    const { store, localStore } = setup();
    store.saveAuth('client-1', 'https://oauth.yandex.ru/verification_code#access_token=tok%2D123&token_type=bearer');
    expect(localStore.loadAuth()).toEqual({ clientId: 'client-1', token: 'tok-123' });
    expect(store.exportJson()).not.toContain('tok-123');
  });

  it('setRelayUrl сохраняется в storage и отражается в state', () => {
    const { store, storage } = setup();
    store.setRelayUrl('https://my-relay.workers.dev/relay');
    expect(store.getState().relayUrl).toBe('https://my-relay.workers.dev/relay');
    expect(storage.getItem('dayplanner.relayUrl')).toBe('https://my-relay.workers.dev/relay');
  });

  it('saveAuth гасит rejected syncNow, а cleanup после start очищает toast и позволяет повторный start', async () => {
    vi.useFakeTimers();
    const syncEngine = fakeSyncEngine();
    syncEngine.syncNow = vi.fn(async () => { throw new Error('boom'); });
    const localStore = createLocalStore(window.localStorage);
    const store = createPlannerStore({ localStore, clock: createClock(), syncEngine, storage: window.localStorage });
    store.saveAuth('c', 'tok');
    await vi.advanceTimersByTimeAsync(10);

    store.addTask('Тост задача');
    const id = store.getState().data.tasks[0].id;
    store.deleteTask(id);
    expect(store.getState().toast).not.toBeNull();

    const cleanup1 = store.start();
    cleanup1();
    expect(store.getState().toast).toBeNull();
    expect(store.getState().undoTaskId).toBeNull();

    const cleanup2 = store.start();
    expect(typeof cleanup2).toBe('function');
    cleanup2();
  });
});
