import { PlannerData, WorkoutFacts, GarminFacts, emptyPlannerData, parsePlannerData, parseWorkoutFacts, parseGarminFacts } from '../domain/model';

export const STORAGE_KEYS = {
  data: 'dayplanner.data.v1',
  meta: 'dayplanner.syncMeta.v1',
  auth: 'dayplanner.auth.v1',
  facts: 'dayplanner.workoutFacts.v1',
  factsTag: 'dayplanner.workoutFacts.tag',
  garminFacts: 'dayplanner.garminFacts.v1',
  garminTag: 'dayplanner.garminFacts.tag',
  deviceId: 'dayplanner.deviceId'
} as const;

export interface SyncMeta { pendingChanges: boolean; lastSyncedAt: number | null; changeCounter: number; }
export interface AuthConfig { clientId: string; token: string; }

export function createLocalStore(storage: Storage, now: () => number = () => Date.now(), makeUuid: () => string = () => crypto.randomUUID()) {
  const defaultMeta = (): SyncMeta => ({ pendingChanges: false, lastSyncedAt: null, changeCounter: 0 });

  function loadMeta(): SyncMeta {
    const raw = storage.getItem(STORAGE_KEYS.meta);
    if (!raw) return defaultMeta();
    try {
      const o = JSON.parse(raw);
      return {
        pendingChanges: Boolean(o?.pendingChanges),
        lastSyncedAt: typeof o?.lastSyncedAt === 'number' ? o.lastSyncedAt : null,
        changeCounter: typeof o?.changeCounter === 'number' ? o.changeCounter : 0
      };
    } catch {
      return defaultMeta();
    }
  }
  function saveMeta(meta: SyncMeta): void {
    storage.setItem(STORAGE_KEYS.meta, JSON.stringify(meta));
  }

  return {
    loadData(): { data: PlannerData; corrupted: boolean } {
      const raw = storage.getItem(STORAGE_KEYS.data);
      if (!raw) return { data: emptyPlannerData(), corrupted: false };
      try {
        return { data: parsePlannerData(JSON.parse(raw)), corrupted: false };
      } catch {
        try {
          storage.setItem(`dayplanner.corrupted.${now()}`, raw);
        } catch { /* не перезаписываем исходный ключ */ }
        return { data: emptyPlannerData(), corrupted: true };
      }
    },
    saveLocalData(data: PlannerData, opts: { markDirty: boolean }): void {
      storage.setItem(STORAGE_KEYS.data, JSON.stringify(data));
      if (opts.markDirty) {
        const meta = loadMeta();
        saveMeta({ ...meta, pendingChanges: true, changeCounter: meta.changeCounter + 1 });
      }
    },
    loadMeta,
    saveMeta,
    getDeviceId(): string {
      const existing = storage.getItem(STORAGE_KEYS.deviceId);
      if (existing) return existing;
      const id = makeUuid();
      storage.setItem(STORAGE_KEYS.deviceId, id);
      return id;
    },
    loadAuth(): AuthConfig | null {
      const raw = storage.getItem(STORAGE_KEYS.auth);
      if (!raw) return null;
      try {
        const o = JSON.parse(raw);
        if (typeof o?.clientId === 'string' && typeof o?.token === 'string') return { clientId: o.clientId, token: o.token };
      } catch { /* fallthrough */ }
      return null;
    },
    saveAuth(auth: AuthConfig): void {
      storage.setItem(STORAGE_KEYS.auth, JSON.stringify({ clientId: auth.clientId, token: auth.token }));
    },
    clearAuth(): void {
      storage.removeItem(STORAGE_KEYS.auth);
    },
    saveFactsCache(facts: WorkoutFacts | null, tag: string): void {
      if (!facts) {
        storage.removeItem(STORAGE_KEYS.facts);
        storage.setItem(STORAGE_KEYS.factsTag, tag);
        return;
      }
      storage.setItem(STORAGE_KEYS.facts, JSON.stringify(facts));
      storage.setItem(STORAGE_KEYS.factsTag, tag);
    },
    loadFactsCache(): { facts: WorkoutFacts | null; tag: string } {
      const raw = storage.getItem(STORAGE_KEYS.facts);
      const tag = storage.getItem(STORAGE_KEYS.factsTag) ?? '';
      if (!raw) return { facts: null, tag };
      try {
        return { facts: parseWorkoutFacts(JSON.parse(raw)), tag };
      } catch {
        return { facts: null, tag };
      }
    },
    saveGarminCache(facts: GarminFacts | null, tag: string): void {
      if (!facts) {
        storage.removeItem(STORAGE_KEYS.garminFacts);
        storage.setItem(STORAGE_KEYS.garminTag, tag);
        return;
      }
      storage.setItem(STORAGE_KEYS.garminFacts, JSON.stringify(facts));
      storage.setItem(STORAGE_KEYS.garminTag, tag);
    },
    loadGarminCache(): { facts: GarminFacts | null; tag: string } {
      const raw = storage.getItem(STORAGE_KEYS.garminFacts);
      const tag = storage.getItem(STORAGE_KEYS.garminTag) ?? '';
      if (!raw) return { facts: null, tag };
      try {
        return { facts: parseGarminFacts(JSON.parse(raw)), tag };
      } catch {
        return { facts: null, tag };
      }
    },
    saveBackupBeforeRestore(data: PlannerData): string {
      const key = `dayplanner.beforeRestore.${now()}`;
      storage.setItem(key, JSON.stringify(data));
      return key;
    }
  };
}

export type LocalStore = ReturnType<typeof createLocalStore>;
