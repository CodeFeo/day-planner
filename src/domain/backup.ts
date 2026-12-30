import { PlannerData, BaseRecord } from './model';
import { mergePlannerData } from './merge';

export function applyBackupMerge(local: PlannerData, backup: PlannerData): PlannerData {
  return mergePlannerData(local, backup);
}

export function applyBackupReplace(local: PlannerData, remote: PlannerData, backup: PlannerData, stamp: number): PlannerData {
  const existing = mergePlannerData(local, remote);
  const backupIds = new Set<string>([
    ...backup.goalDefs.map((r) => r.id),
    ...backup.goalProgress.map((r) => r.id),
    ...backup.tasks.map((r) => r.id)
  ]);
  const tombstoneIfMissing = <T extends BaseRecord>(r: T): T =>
    backupIds.has(r.id) ? r : { ...r, deletedAt: stamp, updatedAt: stamp };
  const existingStamped: PlannerData = {
    ...existing,
    goalDefs: existing.goalDefs.map(tombstoneIfMissing),
    goalProgress: existing.goalProgress.map(tombstoneIfMissing),
    tasks: existing.tasks.map(tombstoneIfMissing)
  };
  const stampList = <T extends BaseRecord>(r: T): T => ({ ...r, updatedAt: stamp });
  const stampedBackup: PlannerData = {
    ...backup,
    goalDefs: backup.goalDefs.map(stampList),
    goalProgress: backup.goalProgress.map(stampList),
    tasks: backup.tasks.map(stampList)
  };
  return mergePlannerData(existingStamped, stampedBackup);
}
