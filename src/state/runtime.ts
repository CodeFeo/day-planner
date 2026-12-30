import { createLocalStore } from '../storage/localStore';
import { createClock } from '../domain/clock';
import { createSyncEngine, PLANNER_FILE } from '../sync/syncEngine';
import { createDiskClient } from '../sync/yandexDisk';
import { parsePlannerData } from '../domain/model';
import { createPlannerStore, PlannerStore, RELAY_KEY } from './store';

export function createAppStore(): PlannerStore {
  const localStore = createLocalStore(window.localStorage);
  const clock = createClock();
  const syncEngine = createSyncEngine({
    localStore,
    clock,
    makeDiskClient: (token) => createDiskClient({ token, relayUrl: window.localStorage.getItem(RELAY_KEY) || undefined })
  });
  return createPlannerStore({
    localStore,
    clock,
    syncEngine,
    storage: window.localStorage,
    readRemote: async (token) => {
      const client = createDiskClient({ token, relayUrl: window.localStorage.getItem(RELAY_KEY) || undefined });
      const res = await client.readFileJson(PLANNER_FILE);
      return res.exists && res.data != null ? parsePlannerData(res.data) : null;
    }
  });
}
