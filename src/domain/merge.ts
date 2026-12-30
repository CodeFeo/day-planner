import { PlannerData, GoalDef, GoalProgress, Task } from './model';

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJson).join(',') + ']';
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort(cmpStr);
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export function compareVersions(a: { updatedAt: number }, b: { updatedAt: number }): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt - b.updatedAt;
  return cmpStr(canonicalJson(a), canonicalJson(b));
}

function pickById<T extends { id: string; updatedAt: number }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const it of items) {
    const prev = map.get(it.id);
    if (!prev || compareVersions(it, prev) > 0) map.set(it.id, it);
  }
  return [...map.values()].sort((a, b) => cmpStr(a.id, b.id));
}

export function mergePlannerData(local: PlannerData, remote: PlannerData): PlannerData {
  const goalDefs = pickById<GoalDef>([...local.goalDefs, ...remote.goalDefs]);
  const tasks = pickById<Task>([...local.tasks, ...remote.tasks]);

  const byIdSurvivors = pickById<GoalProgress>([...local.goalProgress, ...remote.goalProgress]);
  const byPair = new Map<string, GoalProgress>();
  for (const p of byIdSurvivors) {
    const key = `${p.goalId}\u0000${p.date}`;
    const prev = byPair.get(key);
    if (!prev || compareVersions(p, prev) > 0) byPair.set(key, p);
  }
  const goalProgress = [...byPair.values()].sort((a, b) => cmpStr(a.id, b.id));

  return {
    schemaVersion: 1,
    exportedAt: Math.max(local.exportedAt, remote.exportedAt),
    originDeviceId: local.exportedAt >= remote.exportedAt ? local.originDeviceId : remote.originDeviceId,
    goalDefs,
    goalProgress,
    tasks
  };
}

export function canonicalDataJson(d: PlannerData): string {
  return canonicalJson({
    schemaVersion: 1,
    goalDefs: [...d.goalDefs].sort((a, b) => cmpStr(a.id, b.id)),
    goalProgress: [...d.goalProgress].sort((a, b) => cmpStr(a.id, b.id)),
    tasks: [...d.tasks].sort((a, b) => cmpStr(a.id, b.id))
  });
}

export function isMergedInto(subset: PlannerData, superset: PlannerData): boolean {
  return canonicalDataJson(mergePlannerData(subset, superset)) === canonicalDataJson(superset);
}

export function pruneTombstones(data: PlannerData, now: number, maxAgeMs = 60 * 24 * 3600 * 1000): PlannerData {
  const keep = (r: { deletedAt: number | null }) => r.deletedAt == null || now - r.deletedAt <= maxAgeMs;
  return {
    ...data,
    goalDefs: data.goalDefs.filter(keep),
    goalProgress: data.goalProgress.filter(keep),
    tasks: data.tasks.filter(keep)
  };
}
