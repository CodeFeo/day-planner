import { LocalStore, AuthConfig } from '../storage/localStore';
import { SyncEngine, SyncStatus } from '../sync/syncEngine';
import { createDiskClient } from '../sync/yandexDisk';
import { createClock } from '../domain/clock';
import {
  PlannerData, WorkoutFacts, GarminFacts, ColorTag, GarminSource, emptyPlannerData, parsePlannerData, normalizeGarminSource
} from '../domain/model';
import {
  stepGoalProgress, upsertGoalProgress, round4, carryOverUnfinished
} from '../domain/dayLogic';
import { addDays, formatLocalDate, isValidDateStr } from '../domain/dateUtils';
import { applyBackupMerge, applyBackupReplace } from '../domain/backup';
import { extractAccessToken } from '../sync/tokenParser';

export const RELAY_KEY = 'dayplanner.relayUrl';
export const GARMIN_VISIBLE_KEY = 'dayplanner.garminVisible';
export type ScreenName = 'day' | 'week' | 'goals' | 'settings';

export interface GoalDefInput {
  title: string; unit: string; target: number; step: number; activeWeekdays: number[]; colorTag: ColorTag;
  garminSource?: GarminSource;
}

export interface PlannerUIState {
  data: PlannerData;
  facts: WorkoutFacts | null;
  garminFacts: GarminFacts | null;
  garminVisible: boolean;
  selectedDate: string;
  today: string;
  screen: ScreenName;
  sync: SyncStatus;
  toast: string | null;
  undoTaskId: string | null;
  relayUrl: string;
}

export interface PlannerStore {
  getState(): PlannerUIState;
  subscribe(fn: () => void): () => void;
  setScreen(screen: ScreenName): void;
  setSelectedDate(date: string): void;
  shiftDate(days: number): void;
  goToToday(): void;
  addTask(title: string, timeLabel?: string): boolean;
  toggleTask(id: string): void;
  editTask(id: string, title: string, timeLabel: string): void;
  deleteTask(id: string): void;
  undoDelete(): void;
  dismissToast(): void;
  addGoalDef(input: GoalDefInput): boolean;
  updateGoalDef(id: string, patch: Partial<GoalDefInput>): boolean;
  archiveGoalDef(id: string): void;
  restoreGoalDef(id: string): void;
  stepGoal(goalId: string, date: string, delta: number): void;
  setGoalValue(goalId: string, date: string, raw: string): boolean;
  carryOver(fromDate?: string): { moved: number; skippedDuplicates: number };
  syncNow(): Promise<void>;
  resolveInitialChoice(choice: 'merge' | 'keepDevice'): Promise<void>;
  forceUploadLocal(): Promise<void>;
  refreshFacts(): Promise<void>;
  refreshGarminFacts(): Promise<void>;
  setGarminVisible(v: boolean): void;
  saveAuth(clientId: string, token: string): void;
  clearAuth(): void;
  setRelayUrl(url: string): void;
  verifyConnection(): Promise<{ ok: boolean; message: string }>;
  exportJson(): string;
  prepareRestore(jsonText: string): { ok: true; itemCount: number } | { ok: false; error: string };
  confirmRestore(mode: 'merge' | 'replace'): Promise<{ ok: boolean; message: string }>;
  cancelRestore(): void;
  start(): () => void;
}

export function createPlannerStore(deps: {
  localStore: LocalStore;
  clock: ReturnType<typeof createClock>;
  syncEngine: SyncEngine;
  storage: Storage;
  readRemote?: (token: string) => Promise<PlannerData | null>;
  verifyTokenFn?: (auth: AuthConfig) => Promise<void>;
  makeUuid?: () => string;
  now?: () => number;
}): PlannerStore {
  const { localStore, clock, syncEngine, storage } = deps;
  const makeUuid = deps.makeUuid ?? (() => crypto.randomUUID());
  const now = deps.now ?? (() => Date.now());
  const todayInit = formatLocalDate(now());
  const initialLoad = localStore.loadData();

  let state: PlannerUIState = {
    data: initialLoad.data,
    facts: syncEngine.getWorkoutFacts(),
    garminFacts: syncEngine.getGarminFacts(),
    garminVisible: storage.getItem(GARMIN_VISIBLE_KEY) !== '0',
    selectedDate: todayInit,
    today: todayInit,
    screen: 'day',
    sync: syncEngine.getStatus(),
    toast: initialLoad.corrupted ? 'Локальные данные были повреждены и сохранены в резервную копию на устройстве. Синхронизируйте с Яндекс.Диском или восстановите данные из бэкапа в Настройках.' : null,
    undoTaskId: null,
    relayUrl: storage.getItem(RELAY_KEY) ?? ''
  };

  const listeners = new Set<() => void>();
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingBackup: PlannerData | null = null;
  let startedCleanup: (() => void) | null = null;

  function notify() {
    listeners.forEach((fn) => fn());
  }
  function emit() {
    state = { ...state, sync: syncEngine.getStatus(), facts: syncEngine.getWorkoutFacts(), garminFacts: syncEngine.getGarminFacts(), data: localStore.loadData().data };
    notify();
  }
  function commitData(next: PlannerData) {
    localStore.saveLocalData(next, { markDirty: true });
    state = { ...state, data: next };
    syncEngine.notifyLocalChange();
    emit();
  }
  function showToast(text: string, undoTaskId: string | null, ms = 4000) {
    if (toastTimer !== null) clearTimeout(toastTimer);
    state = { ...state, toast: text, undoTaskId };
    notify();
    toastTimer = setTimeout(() => {
      toastTimer = null;
      state = { ...state, toast: null, undoTaskId: null };
      notify();
    }, ms);
  }

  function validateGoalInput(g: GoalDefInput): GoalDefInput | null {
    const title = g.title.trim();
    const activeWeekdays = [...new Set(g.activeWeekdays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
    if (!title || !Number.isFinite(g.target) || g.target <= 0 || !Number.isFinite(g.step) || g.step <= 0 || activeWeekdays.length === 0) return null;
    const colorTag: ColorTag = g.colorTag === 'cyan' || g.colorTag === 'green' ? g.colorTag : 'blue';
    const garminSource = normalizeGarminSource(g.garminSource);
    return { title, unit: (g.unit ?? '').trim(), target: g.target, step: g.step, activeWeekdays, colorTag, garminSource };
  }

  const api: PlannerStore = {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setScreen(screen) {
      state = { ...state, screen };
      notify();
    },
    setSelectedDate(date) {
      if (!isValidDateStr(date)) return;
      state = { ...state, selectedDate: date };
      notify();
    },
    shiftDate(days) {
      api.setSelectedDate(addDays(state.selectedDate, days));
    },
    goToToday() {
      state = { ...state, today: formatLocalDate(now()), selectedDate: formatLocalDate(now()) };
      notify();
    },
    addTask(title, timeLabel = '') {
      const clean = title.trim();
      if (!clean) return false;
      const stamp = clock.nowStamp();
      const next: PlannerData = {
        ...state.data,
        tasks: [...state.data.tasks, { id: makeUuid(), date: state.selectedDate, title: clean, timeLabel: timeLabel.trim(), done: false, doneAt: null, createdAt: stamp, updatedAt: stamp, deletedAt: null }]
      };
      commitData(next);
      return true;
    },
    toggleTask(id) {
      const stamp = clock.nowStamp();
      const next = {
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === id && t.deletedAt == null ? { ...t, done: !t.done, doneAt: !t.done ? stamp : null, updatedAt: stamp } : t))
      };
      commitData(next);
    },
    editTask(id, title, timeLabel) {
      const clean = title.trim();
      if (!clean) return;
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === id ? { ...t, title: clean, timeLabel: timeLabel.trim(), updatedAt: stamp } : t))
      });
    },
    deleteTask(id) {
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === id ? { ...t, deletedAt: stamp, updatedAt: stamp } : t))
      });
      showToast('Задача удалена', id, 5000);
    },
    undoDelete() {
      const uid = state.undoTaskId;
      if (!uid) return;
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        tasks: state.data.tasks.map((t) => (t.id === uid ? { ...t, deletedAt: null, updatedAt: stamp } : t))
      });
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
      state = { ...state, toast: null, undoTaskId: null };
      notify();
    },
    dismissToast() {
      if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
      state = { ...state, toast: null, undoTaskId: null };
      notify();
    },
    addGoalDef(input) {
      const valid = validateGoalInput(input);
      if (!valid) return false;
      const stamp = clock.nowStamp();
      const sortOrder = state.data.goalDefs.reduce((m, g) => Math.max(m, g.sortOrder), 0) + 1;
      commitData({
        ...state.data,
        goalDefs: [...state.data.goalDefs, { ...valid, id: makeUuid(), sortOrder, createdAt: stamp, updatedAt: stamp, deletedAt: null }]
      });
      return true;
    },
    updateGoalDef(id, patch) {
      const existing = state.data.goalDefs.find((g) => g.id === id);
      if (!existing) return false;
      const merged = { ...existing, ...patch };
      const valid = validateGoalInput(merged);
      if (!valid) return false;
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        goalDefs: state.data.goalDefs.map((g) => (g.id === id ? { ...g, ...valid, updatedAt: stamp } : g))
      });
      return true;
    },
    archiveGoalDef(id) {
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        goalDefs: state.data.goalDefs.map((g) => (g.id === id ? { ...g, deletedAt: stamp, updatedAt: stamp } : g))
      });
    },
    restoreGoalDef(id) {
      const stamp = clock.nowStamp();
      commitData({
        ...state.data,
        goalDefs: state.data.goalDefs.map((g) => (g.id === id ? { ...g, deletedAt: null, updatedAt: stamp } : g))
      });
    },
    stepGoal(goalId, date, delta) {
      commitData({
        ...state.data,
        goalProgress: stepGoalProgress(state.data.goalProgress, goalId, date, delta, clock.nowStamp(), makeUuid)
      });
    },
    setGoalValue(goalId, date, raw) {
      if (!raw.trim()) return false;
      const v = Number(raw.trim().replace(',', '.'));
      if (!Number.isFinite(v)) return false;
      const value = Math.max(0, round4(v));
      commitData({
        ...state.data,
        goalProgress: upsertGoalProgress(state.data.goalProgress, goalId, date, value, clock.nowStamp(), makeUuid)
      });
      return true;
    },
    carryOver(fromDate) {
      const from = fromDate ?? state.selectedDate;
      const res = carryOverUnfinished(state.data.tasks, from, clock.nowStamp());
      if (res.moved > 0) {
        commitData({ ...state.data, tasks: res.tasks });
      }
      const text = res.moved === 0
        ? 'Нет задач для переноса (все либо выполнены, либо уже есть на следующем дне)'
        : `Перенесено: ${res.moved}${res.skippedDuplicates > 0 ? `, пропущено дублей: ${res.skippedDuplicates}` : ''}`;
      showToast(text, null, 4000);
      return { moved: res.moved, skippedDuplicates: res.skippedDuplicates };
    },
    syncNow: () => syncEngine.syncNow(),
    resolveInitialChoice: (choice) => syncEngine.resolveInitialChoice(choice),
    forceUploadLocal: () => syncEngine.forceUploadLocal(),
    refreshFacts: () => syncEngine.refreshWorkoutFacts(),
    refreshGarminFacts: () => syncEngine.refreshGarminFacts(),
    setGarminVisible(v) {
      storage.setItem(GARMIN_VISIBLE_KEY, v ? '1' : '0');
      state = { ...state, garminVisible: v };
      notify();
    },
    saveAuth(clientId, token) {
      localStore.saveAuth({ clientId: clientId.trim(), token: extractAccessToken(token) });
      emit();
      void syncEngine.syncNow().catch(() => {});
    },
    clearAuth() {
      localStore.clearAuth();
      emit();
    },
    setRelayUrl(url) {
      const clean = url.trim();
      if (clean) storage.setItem(RELAY_KEY, clean);
      else storage.removeItem(RELAY_KEY);
      state = { ...state, relayUrl: clean };
      notify();
    },
    async verifyConnection() {
      const auth = localStore.loadAuth();
      if (!auth || !auth.token || !auth.clientId) {
        return { ok: false, message: 'Сначала введите Client ID и токен и нажмите «Сохранить и подключить».' };
      }
      const verify = deps.verifyTokenFn ?? ((a: AuthConfig) => createDiskClient({ token: a.token }).verifyToken());
      try {
        await verify(auth);
        return { ok: true, message: 'Подключение работает: папка приложения на Яндекс.Диске доступна.' };
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Не удалось проверить подключение.';
        return { ok: false, message: msg };
      }
    },
    exportJson() {
      return JSON.stringify({ ...state.data, exportedAt: Date.now() }, null, 2);
    },
    prepareRestore(jsonText) {
      try {
        const parsed = parsePlannerData(JSON.parse(jsonText));
        pendingBackup = parsed;
        const itemCount = parsed.tasks.filter((t) => t.deletedAt == null).length + parsed.goalDefs.filter((g) => g.deletedAt == null).length;
        return { ok: true, itemCount };
      } catch (e) {
        pendingBackup = null;
        return { ok: false, error: 'Файл не является резервной копией планировщика (неверный JSON или версия схемы).' };
      }
    },
    async confirmRestore(mode) {
      if (!pendingBackup) return { ok: false, message: 'Файл бэкапа не выбран или не прошёл проверку.' };
      const backup = pendingBackup;
      if (mode === 'merge') {
        commitData(applyBackupMerge(state.data, backup));
        pendingBackup = null;
        showToast('Бэкап объединён с текущими данными', null, 4000);
        return { ok: true, message: 'Бэкап объединён с текущими данными.' };
      }
      const auth = localStore.loadAuth();
      if (!auth || !auth.token) {
        return { ok: false, message: 'Полная замена требует подключения к Яндекс.Диску (защита от возврата старых записей с другого устройства). Выберите «Объединить» или подключите Диск.' };
      }
      let remote: PlannerData | null = null;
      try {
        remote = deps.readRemote ? await deps.readRemote(auth.token) : null;
      } catch {
        return { ok: false, message: 'Не удалось прочитать Диск — полная замена отменена. Повторите при хорошей сети или выберите «Объединить».' };
      }
      localStore.saveBackupBeforeRestore(state.data);
      const replaced = applyBackupReplace(state.data, remote ?? emptyPlannerData(), backup, clock.nowStamp());
      commitData(replaced);
      pendingBackup = null;
      await syncEngine.syncNow();
      emit();
      return { ok: true, message: 'Данные заменены из бэкапа и отправлены на синхронизацию.' };
    },
    cancelRestore() {
      pendingBackup = null;
    },
    start() {
      if (startedCleanup) return startedCleanup;
      const unsubSync = syncEngine.subscribe(() => emit());
      const stopSync = syncEngine.start();
      const dayTimer = setInterval(() => {
        const curToday = formatLocalDate(now());
        if (curToday !== state.today) {
          const selectedWasToday = state.selectedDate === state.today;
          state = { ...state, today: curToday, selectedDate: selectedWasToday ? curToday : state.selectedDate };
          emit();
        }
      }, 30_000);
      startedCleanup = () => {
        unsubSync();
        stopSync();
        clearInterval(dayTimer);
        if (toastTimer !== null) { clearTimeout(toastTimer); toastTimer = null; }
        state = { ...state, toast: null, undoTaskId: null };
        startedCleanup = null;
      };
      return startedCleanup;
    }
  };

  return api;
}
