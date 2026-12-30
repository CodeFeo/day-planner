import { describe, it, expect } from 'vitest';
import { createLocalStore, STORAGE_KEYS } from './localStore';
import { emptyPlannerData, Task } from '../domain/model';

const task: Task = { id: 't1', date: '2026-12-30', title: 'A', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 10, deletedAt: null };

describe('createLocalStore', () => {
  it('пустое хранилище даёт пустые данные, чистый meta и стабильный deviceId', () => {
    let uuidN = 0;
    const s = createLocalStore(window.localStorage, () => 1000, () => `uuid-${++uuidN}`);
    expect(s.loadData()).toEqual({ data: emptyPlannerData(), corrupted: false });
    expect(s.loadMeta()).toEqual({ pendingChanges: false, lastSyncedAt: null, changeCounter: 0 });
    expect(s.getDeviceId()).toBe('uuid-1');
    expect(s.getDeviceId()).toBe('uuid-1');
  });

  it('saveLocalData(markDirty: true) поднимает changeCounter и pendingChanges, markDirty:false не трогает meta', () => {
    const s = createLocalStore(window.localStorage);
    s.saveLocalData({ ...emptyPlannerData(), tasks: [task] }, { markDirty: true });
    expect(s.loadMeta().pendingChanges).toBe(true);
    expect(s.loadMeta().changeCounter).toBe(1);

    s.saveMeta({ pendingChanges: false, lastSyncedAt: 50, changeCounter: 1 });
    s.saveLocalData({ ...emptyPlannerData(), tasks: [task] }, { markDirty: false });
    expect(s.loadMeta()).toEqual({ pendingChanges: false, lastSyncedAt: 50, changeCounter: 1 });
    expect(s.loadData().data.tasks).toHaveLength(1);
  });

  it('битый JSON в localStorage не затирается, а копируется в ключ corrupted и возвращает пустые данные', () => {
    window.localStorage.setItem(STORAGE_KEYS.data, '{broken json');
    const s = createLocalStore(window.localStorage, () => 777);
    const loaded = s.loadData();
    expect(loaded.corrupted).toBe(true);
    expect(loaded.data.tasks).toHaveLength(0);
    expect(window.localStorage.getItem(STORAGE_KEYS.data)).toBe('{broken json');
    expect(window.localStorage.getItem('dayplanner.corrupted.777')).toBe('{broken json');
  });

  it('auth сохраняется отдельно от данных, токен не попадает в ключ data, clearAuth удаляет его', () => {
    const s = createLocalStore(window.localStorage);
    s.saveAuth({ clientId: 'cid', token: 'tok-secret' });
    expect(s.loadAuth()).toEqual({ clientId: 'cid', token: 'tok-secret' });
    expect(window.localStorage.getItem(STORAGE_KEYS.data) ?? '').not.toContain('tok-secret');
    s.clearAuth();
    expect(s.loadAuth()).toBeNull();
  });

  it('кэш workout-facts хранит tag для проверки изменений и null для очистки', () => {
    const s = createLocalStore(window.localStorage);
    expect(s.loadFactsCache()).toEqual({ facts: null, tag: '' });
    s.saveFactsCache({ format: 'WorkoutFacts', version: 1, exportedAt: 'x', reminders: [], recentWorkouts: [] }, 'tag1');
    expect(s.loadFactsCache().tag).toBe('tag1');
    s.saveFactsCache(null, '');
    expect(s.loadFactsCache()).toEqual({ facts: null, tag: '' });
  });

  it('markDirty: true при уже существующем meta сохраняет lastSyncedAt и увеличивает ненулевой changeCounter на 1', () => {
    const s = createLocalStore(window.localStorage);
    s.saveMeta({ pendingChanges: false, lastSyncedAt: 50, changeCounter: 7 });
    s.saveLocalData({ ...emptyPlannerData(), tasks: [task] }, { markDirty: true });
    expect(s.loadMeta()).toEqual({ pendingChanges: true, lastSyncedAt: 50, changeCounter: 8 });
  });
});
