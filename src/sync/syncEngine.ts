import { LocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { DiskClient, DiskApiError } from './yandexDisk';
import { mergePlannerData, pruneTombstones, isMergedInto, canonicalDataJson } from '../domain/merge';
import {
  PlannerData, WorkoutFacts, GarminFacts, parsePlannerData, emptyPlannerData, isEmptyPlannerData, parseWorkoutFacts, parseGarminFacts
} from '../domain/model';

export const PLANNER_FILE = 'app:/planner-data.json';
export const FACTS_FILE = 'app:/workout-facts.json';
export const GARMIN_FILE = 'app:/garmin-facts.json';

export type SyncStateKind = 'idle' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error' | 'reauth' | 'needsChoice';

export interface SyncStatus {
  state: SyncStateKind;
  message: string;
  lastSyncedAt: number | null;
  pending: boolean;
  remoteCorrupted?: boolean;
}

export interface SyncEngine {
  getStatus(): SyncStatus;
  getWorkoutFacts(): WorkoutFacts | null;
  getGarminFacts(): GarminFacts | null;
  subscribe(fn: () => void): () => void;
  syncNow(): Promise<void>;
  notifyLocalChange(): void;
  resolveInitialChoice(choice: 'merge' | 'keepDevice'): Promise<void>;
  forceUploadLocal(): Promise<void>;
  refreshWorkoutFacts(): Promise<void>;
  refreshGarminFacts(): Promise<void>;
  start(): () => void;
}

export function createSyncEngine(deps: {
  localStore: LocalStore;
  clock: ReturnType<typeof createClock>;
  makeDiskClient: (token: string) => DiskClient;
  isOnline?: () => boolean;
  now?: () => number;
}): SyncEngine {
  const { localStore, clock } = deps;
  const isOnline = deps.isOnline ?? (() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const now = deps.now ?? (() => Date.now());

  let status: SyncStatus = {
    state: 'idle',
    message: 'Синхронизация ещё не запускалась',
    lastSyncedAt: localStore.loadMeta().lastSyncedAt,
    pending: localStore.loadMeta().pendingChanges
  };
  let facts: WorkoutFacts | null = localStore.loadFactsCache().facts;
  let garminFacts: GarminFacts | null = localStore.loadGarminCache().facts;
  const listeners = new Set<() => void>();

  function setStatus(next: SyncStatus) {
    status = next;
    listeners.forEach((fn) => { try { fn(); } catch { /* слушатель UI не должен ронять синхронизацию */ } });
  }
  function emit() {
    listeners.forEach((fn) => { try { fn(); } catch { /* слушатель UI не должен ронять синхронизацию */ } });
  }

  function makeKeepLocalWithTombstones(local: PlannerData, remote: PlannerData, stamp: number): PlannerData {
    const goalIds = new Set(local.goalDefs.map((r) => r.id));
    const progressIds = new Set(local.goalProgress.map((r) => r.id));
    const taskIds = new Set(local.tasks.map((r) => r.id));
    return {
      ...local,
      goalDefs: [...local.goalDefs, ...remote.goalDefs.filter((r) => !goalIds.has(r.id)).map((r) => ({ ...r, deletedAt: stamp, updatedAt: stamp }))],
      goalProgress: [...local.goalProgress, ...remote.goalProgress.filter((r) => !progressIds.has(r.id)).map((r) => ({ ...r, deletedAt: stamp, updatedAt: stamp }))],
      tasks: [...local.tasks, ...remote.tasks.filter((r) => !taskIds.has(r.id)).map((r) => ({ ...r, deletedAt: stamp, updatedAt: stamp }))]
    };
  }

  function collectStamps(d: PlannerData): number[] {
    return [...d.goalDefs, ...d.goalProgress, ...d.tasks].map((r) => r.updatedAt);
  }

  function tryParse(d: unknown): PlannerData | null {
    try { return parsePlannerData(d); } catch { return null; }
  }

  async function refreshFactsInner(client: DiskClient): Promise<void> {
    try {
      const meta = await client.getMetadata(FACTS_FILE);
      if (!meta.exists) {
        if (facts !== null || localStore.loadFactsCache().tag !== '') {
          facts = null;
          localStore.saveFactsCache(null, '');
          emit();
        }
        return;
      }
      const tag = `${meta.md5 ?? ''}:${meta.modified ?? ''}`;
      const cached = localStore.loadFactsCache();
      if (tag !== ':' && cached.tag === tag && cached.facts) return;
      const res = await client.readFileJson(FACTS_FILE);
      if (!res.exists) {
        facts = null;
        localStore.saveFactsCache(null, '');
      } else {
        const parsed = parseWorkoutFacts(res.data);
        facts = parsed;
        localStore.saveFactsCache(parsed, parsed ? tag : '');
      }
      emit();
    } catch {
      // Сводка тренировок вспомогательна: её сбой чтения не ломает синхронизацию планировщика
    }
  }

  async function refreshGarminInner(client: DiskClient): Promise<void> {
    try {
      const meta = await client.getMetadata(GARMIN_FILE);
      if (!meta.exists) {
        if (garminFacts !== null || localStore.loadGarminCache().tag !== '') {
          garminFacts = null;
          localStore.saveGarminCache(null, '');
          emit();
        }
        return;
      }
      const tag = `${meta.md5 ?? ''}:${meta.modified ?? ''}`;
      const cached = localStore.loadGarminCache();
      if (tag !== ':' && cached.tag === tag && cached.facts) return;
      const res = await client.readFileJson(GARMIN_FILE);
      if (!res.exists) {
        garminFacts = null;
        localStore.saveGarminCache(null, '');
      } else {
        const parsed = parseGarminFacts(res.data);
        garminFacts = parsed;
        localStore.saveGarminCache(parsed, parsed ? tag : '');
      }
      emit();
    } catch {
      // Сводка Garmin вспомогательна: её сбой чтения не ломает синхронизацию планировщика
    }
  }

  async function writeLoop(client: DiskClient, initialRemote: PlannerData, firstLocalOverride?: PlannerData): Promise<void> {
    let remote = initialRemote;
    for (let iter = 0; iter < 3; iter++) {
      const localNow = iter === 0 && firstLocalOverride ? firstLocalOverride : localStore.loadData().data;
      const counterBefore = localStore.loadMeta().changeCounter;
      const merged = pruneTombstones(mergePlannerData(localNow, remote), now());
      if (canonicalDataJson(merged) === canonicalDataJson(remote)) {
        const rebasedSame = mergePlannerData(localStore.loadData().data, remote);
        localStore.saveLocalData(rebasedSame, { markDirty: false });
        clock.observe(collectStamps(rebasedSame));
        if (localStore.loadMeta().changeCounter === counterBefore) {
          localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: false, lastSyncedAt: now() });
          setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
          return;
        }
        continue;
      }
      const stamped: PlannerData = { ...merged, exportedAt: clock.nowStamp(), originDeviceId: localStore.getDeviceId() };

      const wres = await client.writeFileJson(PLANNER_FILE, stamped, {
        confirm: (d: unknown) => {
          try {
            return isMergedInto(stamped, parsePlannerData(d));
          } catch {
            return false;
          }
        }
      });

      const parsedRemoteAfter = wres.remoteData != null ? tryParse(wres.remoteData) : null;
      const afterRemote = wres.confirmed && parsedRemoteAfter ? parsedRemoteAfter : remote;
      const rebased = mergePlannerData(localStore.loadData().data, afterRemote);
      localStore.saveLocalData(rebased, { markDirty: false });
      clock.observe(collectStamps(rebased));

      const counterNow = localStore.loadMeta().changeCounter;
      if (wres.confirmed && isMergedInto(rebased, afterRemote) && counterNow === counterBefore) {
        localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: false, lastSyncedAt: now() });
        setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
        return;
      }
      remote = afterRemote;
    }
    localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: true });
    setStatus({ state: 'pending', message: 'Изменения сохранены на устройстве, отправка продолжится', lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
  }

  async function runCycle(opts?: { initialChoice?: 'merge' | 'keepDevice' }): Promise<void> {
    const auth = localStore.loadAuth();
    const meta0 = localStore.loadMeta();
    if (!auth || !auth.token.trim()) {
      setStatus({ state: 'idle', message: 'Яндекс.Диск не подключён — синхронизация выключена', lastSyncedAt: meta0.lastSyncedAt, pending: meta0.pendingChanges });
      return;
    }
    if (!isOnline()) {
      setStatus({ state: 'offline', message: 'Офлайн · изменения сохранены на устройстве', lastSyncedAt: meta0.lastSyncedAt, pending: meta0.pendingChanges });
      return;
    }

    const client = deps.makeDiskClient(auth.token);
    setStatus({ state: 'syncing', message: 'Синхронизация…', lastSyncedAt: meta0.lastSyncedAt, pending: meta0.pendingChanges });
    try {
      await refreshFactsInner(client);
      await refreshGarminInner(client);
      const read = await client.readFileJson(PLANNER_FILE);
      const meta = localStore.loadMeta();
      const local = localStore.loadData().data;

      if (!read.exists) {
        if (!meta.pendingChanges && isEmptyPlannerData(local)) {
          localStore.saveMeta({ ...meta, lastSyncedAt: now() });
          setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
          return;
        }
        await writeLoop(client, emptyPlannerData());
        return;
      }

      const remote = tryParse(read.data);
      if (!remote) {
        setStatus({
          state: 'error',
          message: 'Файл на Диске повреждён. Данные на устройстве целы — не перезаписаны.',
          lastSyncedAt: meta.lastSyncedAt,
          pending: meta.pendingChanges,
          remoteCorrupted: true
        });
        return;
      }

      if (!opts?.initialChoice && meta.lastSyncedAt === null && !isEmptyPlannerData(local) && !isEmptyPlannerData(remote)) {
        setStatus({
          state: 'needsChoice',
          message: 'На Диске и на устройстве есть данные. Объединить их или оставить только данные устройства?',
          lastSyncedAt: meta.lastSyncedAt,
          pending: meta.pendingChanges
        });
        return;
      }

      if (opts?.initialChoice === 'keepDevice') {
        const keepLocal = makeKeepLocalWithTombstones(local, remote, clock.nowStamp());
        localStore.saveLocalData(keepLocal, { markDirty: true });
        await writeLoop(client, remote, keepLocal);
      } else {
        await writeLoop(client, remote);
      }
    } catch (e) {
      const meta = localStore.loadMeta();
      if (e instanceof DiskApiError && e.kind === 'unauthorized') {
        setStatus({ state: 'reauth', message: 'Токен истёк или отозван — получите новый токен в Настройках.', lastSyncedAt: meta.lastSyncedAt, pending: meta.pendingChanges });
      } else if (e instanceof DiskApiError && e.kind === 'invalidData') {
        setStatus({ state: 'error', message: e.message + ' Автозапись отключена для защиты данных.', lastSyncedAt: meta.lastSyncedAt, pending: meta.pendingChanges, remoteCorrupted: true });
      } else {
        const msg = e instanceof Error ? e.message : 'Неизвестная ошибка синхронизации';
        setStatus({ state: meta.pendingChanges ? 'pending' : 'error', message: msg, lastSyncedAt: meta.lastSyncedAt, pending: meta.pendingChanges });
      }
    }
  }

  let queue: Promise<void> = Promise.resolve();
  const enqueue = (job: () => Promise<void>): Promise<void> => {
    const next = queue.then(job, job);
    queue = next.catch(() => {});
    return next;
  };

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let started = false;
  let cleanupRef: (() => void) | null = null;
  let lastRunStartedAt = 0;

  const api: SyncEngine = {
    getStatus: () => status,
    getWorkoutFacts: () => facts,
    getGarminFacts: () => garminFacts,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    syncNow() {
      lastRunStartedAt = Date.now();
      return enqueue(() => runCycle());
    },
    notifyLocalChange() {
      const online = isOnline();
      setStatus({
        state: online ? 'pending' : 'offline',
        message: online ? 'Есть изменения — отправка через пару секунд' : 'Офлайн · изменения сохранены на устройстве',
        lastSyncedAt: localStore.loadMeta().lastSyncedAt,
        pending: true
      });
      if (debounceTimer !== null) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        void api.syncNow().catch(() => {});
      }, 2500);
    },
    resolveInitialChoice(choice) {
      return enqueue(() => runCycle({ initialChoice: choice }));
    },
    forceUploadLocal() {
      return enqueue(async () => {
        const auth = localStore.loadAuth();
        if (!auth || !auth.token.trim()) return;
        const local = localStore.loadData().data;
        localStore.saveBackupBeforeRestore(local);
        const client = deps.makeDiskClient(auth.token);
        setStatus({ state: 'syncing', message: 'Перезапись файла на Диске данными устройства…', lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
        try {
          const wres = await client.writeFileJson(PLANNER_FILE, local);
          if (wres.confirmed) {
            localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: false, lastSyncedAt: now() });
            setStatus({ state: 'synced', message: 'Синхронизировано с Яндекс.Диском', lastSyncedAt: now(), pending: false });
          } else {
            localStore.saveMeta({ ...localStore.loadMeta(), pendingChanges: true });
            setStatus({ state: 'pending', message: 'Файл на Диске пока не подтвердил запись — повторите синхронизацию.', lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Ошибка записи';
          setStatus({ state: 'error', message: msg, lastSyncedAt: localStore.loadMeta().lastSyncedAt, pending: true });
        }
      });
    },
    refreshWorkoutFacts() {
      return enqueue(async () => {
        const auth = localStore.loadAuth();
        if (!auth || !auth.token.trim() || !isOnline()) return;
        await refreshFactsInner(deps.makeDiskClient(auth.token));
      });
    },
    refreshGarminFacts() {
      return enqueue(async () => {
        const auth = localStore.loadAuth();
        if (!auth || !auth.token.trim() || !isOnline()) return;
        await refreshGarminInner(deps.makeDiskClient(auth.token));
      });
    },
    start() {
      if (started && cleanupRef) return cleanupRef;
      started = true;
      lastRunStartedAt = Date.now();
      void api.syncNow().catch(() => {});

      const interval = setInterval(() => {
        if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void api.syncNow().catch(() => {});
      }, 60_000);

      const onOnline = () => { void api.syncNow().catch(() => {}); };
      const onVis = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible' && Date.now() - lastRunStartedAt >= 20_000) {
          lastRunStartedAt = Date.now();
          void api.syncNow().catch(() => {});
        }
      };
      if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);

      cleanupRef = () => {
        started = false;
        cleanupRef = null;
        clearInterval(interval);
        if (debounceTimer !== null) { clearTimeout(debounceTimer); debounceTimer = null; }
        if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
        if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      };
      return cleanupRef;
    }
  };

  return api;
}
