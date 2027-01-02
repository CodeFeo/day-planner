import { describe, it, expect, vi, afterEach } from 'vitest';
import { createSyncEngine, PLANNER_FILE, GARMIN_FILE } from './syncEngine';
import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { DiskClient, DiskApiError } from './yandexDisk';
import { emptyPlannerData, PlannerData, Task } from '../domain/model';

const task = (id: string, title: string, upd = 100): Task => ({
  id, date: '2026-12-30', title, timeLabel: '', done: false, doneAt: null, createdAt: 50, updatedAt: upd, deletedAt: null
});
const dataWith = (tasks: Task[]): PlannerData => ({ ...emptyPlannerData(), tasks });

function setupClientMock() {
  const mock = {
    verifyToken: vi.fn(async () => undefined),
    getMetadata: vi.fn(async () => ({ exists: false })),
    readFileJson: vi.fn(async (_p: string): Promise<{ exists: boolean; data: unknown }> => ({ exists: false, data: null })),
    writeFileJson: vi.fn(async (_p: string, data: unknown) => ({ confirmed: true, remoteData: data }))
  };
  return mock;
}

function makeEngine(clientMock: DiskClient, opts: { online?: boolean; nowValue?: number } = {}) {
  const localStore = createLocalStore(window.localStorage, () => opts.nowValue ?? 10_000);
  const clock = createClock(() => opts.nowValue ?? 10_000);
  localStore.saveAuth({ clientId: 'cid', token: 'tok' });
  const engine = createSyncEngine({
    localStore,
    clock,
    makeDiskClient: () => clientMock,
    isOnline: () => opts.online ?? true,
    now: () => opts.nowValue ?? 10_000
  });
  return { engine, localStore };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('syncEngine', () => {
  it('без токена ничего не отправляет и остаётся в idle', async () => {
    const mock = setupClientMock();
    const localStore = createLocalStore(window.localStorage);
    const engine = createSyncEngine({ localStore, clock: createClock(), makeDiskClient: () => mock as unknown as DiskClient, isOnline: () => true });
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('idle');
    expect(mock.readFileJson).not.toHaveBeenCalled();
  });

  it('записывает локальную задачу на пустой Диск и сбрасывает pendingChanges только после confirm', async () => {
    const mock = setupClientMock();
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Купить хлеб')]), { markDirty: true });
    await engine.syncNow();
    expect(mock.writeFileJson).toHaveBeenCalledWith(PLANNER_FILE, expect.anything(), expect.anything());
    expect(localStore.loadMeta().pendingChanges).toBe(false);
    expect(engine.getStatus().state).toBe('synced');
  });

  it('пропускает PUT, когда merge совпадает с remote, и подтягивает чужие записи', async () => {
    const shared = task('shared', 'Общая');
    const remoteOnly = task('remoteOnly', 'Новая с другого устройства', 200);
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: dataWith([shared, remoteOnly]) }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([shared]), { markDirty: false });
    localStore.saveMeta({ pendingChanges: false, lastSyncedAt: 999, changeCounter: 0 });

    await engine.syncNow();

    expect(mock.writeFileJson).toHaveBeenCalledTimes(0);
    expect(engine.getStatus().state).toBe('synced');
    expect(engine.getStatus().lastSyncedAt).toBe(10_000);
    expect(localStore.loadMeta().lastSyncedAt).toBe(10_000);
    expect(localStore.loadData().data.tasks.map((t) => t.id).sort()).toEqual(['remoteOnly', 'shared']);
  });

  it('первое подключение при непустых данных с обеих сторон показывает needsChoice и не пишет до выбора; merge объединяет', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: dataWith([task('remote1', 'С телефона')]) }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('local1', 'С ПК')]), { markDirty: true });

    await engine.syncNow();
    expect(engine.getStatus().state).toBe('needsChoice');
    expect(mock.writeFileJson).not.toHaveBeenCalled();

    await engine.resolveInitialChoice('merge');
    expect(engine.getStatus().state).toBe('synced');
    const lastWritten = mock.writeFileJson.mock.calls.at(-1)![1] as PlannerData;
    expect(lastWritten.tasks.map((t) => t.id).sort()).toEqual(['local1', 'remote1']);
  });

  it('keepDevice помечает чужие записи Диска как удалённые tombstones, а не просто перезаписывает файл', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: dataWith([task('remoteOnly', 'Лишняя с Диска'), task('shared', 'Общая')]) }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('localOnly', 'Моя с устройства'), task('shared', 'Общая с ПК', 200)]), { markDirty: true });

    await engine.syncNow();
    expect(engine.getStatus().state).toBe('needsChoice');
    await engine.resolveInitialChoice('keepDevice');
    const written = mock.writeFileJson.mock.calls.at(-1)![1] as PlannerData;
    const byId = Object.fromEntries(written.tasks.map((t) => [t.id, t]));
    expect(byId['localOnly'].deletedAt).toBeNull();
    expect(byId['remoteOnly'].deletedAt).not.toBeNull();
    expect(byId['shared'].deletedAt).toBeNull();
  });

  it('правка, сделанная пользователем во время PUT, не затирается rebase и доезжает следующей итерацией', async () => {
    const mock = setupClientMock();
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Первая')]), { markDirty: true });

    let callNo = 0;
    mock.writeFileJson = vi.fn(async (_p: string, data: unknown) => {
      callNo++;
      if (callNo === 1) {
        localStore.saveLocalData(dataWith([task('t1', 'Первая'), task('t2', 'Добавлена во время PUT', 200)]), { markDirty: true });
      }
      return { confirmed: true, remoteData: data };
    });
    await engine.syncNow();
    expect(mock.writeFileJson.mock.calls.length).toBe(2);
    const lastSent = mock.writeFileJson.mock.calls[1][1] as PlannerData;
    expect(lastSent.tasks.map((t) => t.id).sort()).toEqual(['t1', 't2']);
    expect(localStore.loadData().data.tasks.map((t) => t.id).sort()).toEqual(['t1', 't2']);
    expect(localStore.loadMeta().pendingChanges).toBe(false);
  });

  it('при 401 выставляет статус reauth и не повторяет запросы в цикле', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => { throw new DiskApiError(401, 'Токен недействителен', 'unauthorized'); });
    const { engine } = makeEngine(mock as unknown as DiskClient);
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('reauth');
    expect(mock.readFileJson).toHaveBeenCalledTimes(1);
  });

  it('при повреждённом файле на Диске не перезаписывает его и ставит remoteCorrupted', async () => {
    const mock = setupClientMock();
    mock.readFileJson = vi.fn(async () => ({ exists: true, data: { schemaVersion: 999 } }));
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Целая')]), { markDirty: true });
    await engine.syncNow();
    expect(engine.getStatus().remoteCorrupted).toBe(true);
    expect(mock.writeFileJson).not.toHaveBeenCalled();
    expect(localStore.loadData().data.tasks[0].title).toBe('Целая');
  });

  it('notifyLocalChange запускает синхронизацию с задержкой debounce 2.5 с', async () => {
    vi.useFakeTimers();
    const mock = setupClientMock();
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Правка')]), { markDirty: true });
    engine.notifyLocalChange();
    expect(engine.getStatus().state).toBe('pending');
    await vi.advanceTimersByTimeAsync(2000);
    expect(mock.writeFileJson).not.toHaveBeenCalled();
    for (let i = 0; i < 20; i++) {
      await vi.advanceTimersByTimeAsync(50);
    }
    expect(mock.writeFileJson).toHaveBeenCalledTimes(1);
    expect(engine.getStatus().state).toBe('synced');
  });

  it('ошибка чтения workout-facts.json не мешает синхронизации планировщика', async () => {
    const mock = setupClientMock();
    mock.getMetadata = vi.fn(async () => { throw new DiskApiError(503, 'fail', 'http'); });
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Обычная')]), { markDirty: true });
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('synced');
  });

  it('читает garmin-facts.json с Диска в отдельный кэш и никогда не пишет его обратно на Диск', async () => {
    const mock = setupClientMock();
    const garminPayload = {
      format: 'GarminFacts', version: 1, exportedAt: '2027-01-02T09:15:00+07:00',
      days: { '2027-01-02': { date: '2027-01-02', steps: 7777, activities: [] } }
    };
    mock.getMetadata = vi.fn(async (p: string) => (p === GARMIN_FILE ? { exists: true, md5: 'gm1', modified: '2027-01-02' } : { exists: false }));
    mock.readFileJson = vi.fn(async (p: string) => (p === GARMIN_FILE ? { exists: true, data: garminPayload } : { exists: true, data: dataWith([]) }));

    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveMeta({ pendingChanges: false, lastSyncedAt: 999, changeCounter: 0 });
    await engine.syncNow();

    expect(engine.getStatus().state).toBe('synced');
    expect(engine.getGarminFacts()?.days['2027-01-02']?.steps).toBe(7777);
    expect(localStore.loadGarminCache().facts?.days['2027-01-02']?.steps).toBe(7777);
    expect(mock.writeFileJson.mock.calls.every((c) => c[0] !== GARMIN_FILE)).toBe(true);
    expect(mock.readFileJson.mock.calls.filter((c) => c[0] === GARMIN_FILE)).toHaveLength(1);

    await engine.refreshGarminFacts();
    expect(mock.readFileJson.mock.calls.filter((c) => c[0] === GARMIN_FILE)).toHaveLength(1);
  });

  it('отсутствие файла Garmin и ошибки чтения Garmin не ломают синхронизацию планировщика', async () => {
    const mock = setupClientMock();
    mock.getMetadata = vi.fn(async (p: string) => {
      if (p === GARMIN_FILE) throw new DiskApiError(503, 'garmin unavailable', 'http');
      return { exists: false };
    });
    const { engine, localStore } = makeEngine(mock as unknown as DiskClient);
    localStore.saveLocalData(dataWith([task('t1', 'Задача')]), { markDirty: true });
    await engine.syncNow();
    expect(engine.getStatus().state).toBe('synced');
    expect(engine.getGarminFacts()).toBeNull();
  });
});
