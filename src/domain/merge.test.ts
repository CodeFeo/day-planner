import { describe, it, expect } from 'vitest';
import { PlannerData, GoalDef, Task } from './model';
import { canonicalJson, mergePlannerData, canonicalDataJson, isMergedInto, pruneTombstones } from './merge';

const baseTime = new Date('2026-12-20T12:00:00').getTime();

function makeTask(p: Partial<Task> = {}): Task {
  return { id: 't1', date: '2026-12-30', title: 'A', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 100, deletedAt: null, ...p };
}
function wrap(tasks: Task[], goals: GoalDef[] = [], progress: PlannerData['goalProgress'] = []): PlannerData {
  return { schemaVersion: 1, exportedAt: 1, originDeviceId: 'd', goalDefs: goals, goalProgress: progress, tasks };
}

describe('mergePlannerData', () => {
  it('коммутативен и идемпотентен в каноническом виде (разный порядок ключей и массивов не влияет)', () => {
    const a = wrap([makeTask({ id: 'b', updatedAt: 100 }), makeTask({ id: 'a', updatedAt: 200, title: 'x' })]);
    const b = wrap([{ title: 'y', id: 'a', updatedAt: 200, done: false, date: '2026-12-30', timeLabel: '', doneAt: null, createdAt: 1, deletedAt: null }]);
    expect(canonicalDataJson(mergePlannerData(a, b))).toBe(canonicalDataJson(mergePlannerData(b, a)));
    expect(canonicalDataJson(mergePlannerData(a, a))).toBe(canonicalDataJson(a));
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
  });

  it('LWW по updatedAt и детерминированный tie-break при равном updatedAt', () => {
    const older = makeTask({ id: 't1', updatedAt: 100, title: 'старая' });
    const newer = makeTask({ id: 't1', updatedAt: 150, title: 'новая' });
    expect(mergePlannerData(wrap([older]), wrap([newer])).tasks[0].title).toBe('новая');
    const tieA = makeTask({ id: 't1', updatedAt: 150, title: 'ААА' });
    const tieB = makeTask({ id: 't1', updatedAt: 150, title: 'ЯЯЯ' });
    expect(mergePlannerData(wrap([tieA]), wrap([tieB])).tasks[0]).toEqual(mergePlannerData(wrap([tieB]), wrap([tieA])).tasks[0]);
  });

  it('tombstone позже правки удаляет, старый tombstone не перекрывает новую правку', () => {
    expect(mergePlannerData(wrap([makeTask({ id: 't1', updatedAt: 100 })]), wrap([makeTask({ id: 't1', updatedAt: 200, deletedAt: 200 })])).tasks[0].deletedAt).toBe(200);
    expect(mergePlannerData(wrap([makeTask({ id: 't1', updatedAt: 50, deletedAt: 50 })]), wrap([makeTask({ id: 't1', updatedAt: 300, deletedAt: null })])).tasks[0].deletedAt).toBeNull();
  });

  it('goalProgress оставляет ровно одну запись на (goalId, date) при коллизии разных id', () => {
    const p1 = { id: 'pA', goalId: 'g1', date: '2026-12-30', value: 5, createdAt: 1, updatedAt: 100, deletedAt: null };
    const p2 = { id: 'pB', goalId: 'g1', date: '2026-12-30', value: 9, createdAt: 1, updatedAt: 120, deletedAt: null };
    const m = mergePlannerData({ ...wrap([]), goalProgress: [p1] }, { ...wrap([]), goalProgress: [p2] });
    expect(m.goalProgress).toHaveLength(1);
    expect(m.goalProgress[0].value).toBe(9);
    expect(m.goalProgress[0].id).toBe('pB');
  });

  it('isMergedInto: true только когда superset покрывает subset', () => {
    const base = wrap([makeTask({ id: 't1', updatedAt: 100 })]);
    const updated = wrap([makeTask({ id: 't1', updatedAt: 200, done: true }), makeTask({ id: 't2', updatedAt: 10 })]);
    expect(isMergedInto(base, updated)).toBe(true);
    expect(isMergedInto(updated, base)).toBe(false);
    expect(isMergedInto(updated, updated)).toBe(true);
  });

  it('pruneTombstones удаляет только tombstones старше 60 дней', () => {
    const now = baseTime + 70 * 24 * 3600 * 1000;
    const oldDel = makeTask({ id: 'old', deletedAt: now - 61 * 24 * 3600 * 1000, updatedAt: now - 61 * 24 * 3600 * 1000 });
    const freshDel = makeTask({ id: 'fresh', deletedAt: now - 10 * 24 * 3600 * 1000, updatedAt: now });
    const live = makeTask({ id: 'live', deletedAt: null });
    const pruned = pruneTombstones(wrap([oldDel, freshDel, live]), now);
    expect(pruned.tasks.map((t) => t.id).sort()).toEqual(['fresh', 'live']);
  });
});
