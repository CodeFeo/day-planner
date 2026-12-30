import { describe, it, expect } from 'vitest';
import { PlannerData, Task } from './model';
import { applyBackupMerge, applyBackupReplace } from './backup';
import { mergePlannerData } from './merge';

const t = (id: string, upd: number, title = id): Task => ({
  id, date: '2026-12-30', title, timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: upd, deletedAt: null
});
const wrap = (tasks: Task[]): PlannerData => ({ schemaVersion: 1, exportedAt: 0, originDeviceId: '', goalDefs: [], goalProgress: [], tasks });

describe('backup restore', () => {
  it('merge объединяет без удаления существующих записей (LWW)', () => {
    const local = wrap([t('keep', 10), t('both', 20, 'local-new')]);
    const backup = wrap([t('both', 5, 'backup-old'), t('fromBackup', 3)]);
    const res = applyBackupMerge(local, backup);
    expect(res.tasks.map((x) => x.id).sort()).toEqual(['both', 'fromBackup', 'keep']);
    expect(res.tasks.find((x) => x.id === 'both')!.title).toBe('local-new');
  });

  it('replace ставит tombstones всем записям вне бэкапа, и второе устройство не возвращает их при merge', () => {
    const local = wrap([t('keep', 10), t('extraLocal', 10)]);
    const remote = wrap([t('keep', 20, 'remoteTitle'), t('extraRemote', 30), t('keepOldTask', 40, 'Должна умереть')]);
    const backup = wrap([t('keep', 1, 'Версия из бэкапа')]);
    const stamp = 99999;

    const replaced = applyBackupReplace(local, remote, backup, stamp);
    const keep = replaced.tasks.find((x) => x.id === 'keep')!;
    expect(keep.title).toBe('Версия из бэкапа');
    expect(keep.updatedAt).toBe(stamp);
    for (const id of ['extraLocal', 'extraRemote', 'keepOldTask']) {
      expect(replaced.tasks.find((x) => x.id === id)!.deletedAt).toBe(stamp);
    }

    const secondDeviceLocal = wrap([t('extraRemote', 30), t('keepOldTask', 40), t('brandNewOnSecond', 50)]);
    const mergedAgain = mergePlannerData(secondDeviceLocal, replaced);
    expect(mergedAgain.tasks.find((x) => x.id === 'extraRemote')!.deletedAt).toBe(stamp);
    expect(mergedAgain.tasks.find((x) => x.id === 'keepOldTask')!.deletedAt).toBe(stamp);
    expect(mergedAgain.tasks.find((x) => x.id === 'keep')!.title).toBe('Версия из бэкапа');
    expect(mergedAgain.tasks.find((x) => x.id === 'brandNewOnSecond')).toBeDefined();
  });

  it('replace сохраняет tombstone внутри бэкапа (не воскрешает) и штампует все три коллекции', () => {
    const local: PlannerData = {
      schemaVersion: 1, exportedAt: 0, originDeviceId: '',
      goalDefs: [{ id: 'g1', title: 'Цель', unit: 'раз', target: 5, step: 1, activeWeekdays: [1], colorTag: 'blue', sortOrder: 0, createdAt: 1, updatedAt: 10, deletedAt: null }],
      goalProgress: [{ id: 'gp1', goalId: 'gX', date: '2026-12-30', value: 2, createdAt: 1, updatedAt: 10, deletedAt: null }],
      tasks: [t('inBackupAlive', 10), t('delInBackup', 10, 'живая снаружи')]
    };
    const stamp = 5000;
    const backup: PlannerData = {
      ...wrap([]),
      tasks: [
        t('inBackupAlive', 20, 'живая из бэкапа'),
        { ...t('delInBackup', 50, 'удалённая в бэкапе'), deletedAt: 500 }
      ]
    };
    const res = applyBackupReplace(local, wrap([]), backup, stamp);
    const byId = Object.fromEntries(res.tasks.map((x) => [x.id, x]));
    expect(byId['inBackupAlive'].title).toBe('живая из бэкапа');
    expect(byId['inBackupAlive'].updatedAt).toBe(stamp);
    expect(byId['delInBackup'].deletedAt).toBe(500);
    expect(byId['delInBackup'].updatedAt).toBe(stamp);
    expect(byId['delInBackup'].title).toBe('удалённая в бэкапе');
    expect(res.goalDefs[0].deletedAt).toBe(stamp);
    expect(res.goalDefs[0].updatedAt).toBe(stamp);
    expect(res.goalProgress[0].deletedAt).toBe(stamp);
    expect(res.goalProgress[0].updatedAt).toBe(stamp);

    const secondDevice = { ...local, tasks: [t('delInBackup', 500, 'старое живое на втором'), t('inBackupAlive', 10)] };
    const mergedAgain = mergePlannerData(secondDevice, res);
    const after = Object.fromEntries(mergedAgain.tasks.map((x) => [x.id, x]));
    expect(after['delInBackup'].deletedAt).toBe(500);
    expect(after['inBackupAlive'].title).toBe('живая из бэкапа');
  });
});
