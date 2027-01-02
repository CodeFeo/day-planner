import { GoalDef, GoalProgress, Task, WorkoutFacts, WorkoutFactItem, WorkoutReminder, GarminFacts } from './model';
import { addDays, dayOfWeekISO, formatLocalDate } from './dateUtils';

export const round4 = (n: number): number => Math.round(n * 10000) / 10000;
const byIdCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const normTitle = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function visibleTasks(tasks: Task[], date: string): Task[] {
  return tasks
    .filter((t) => t.deletedAt == null && t.date === date)
    .sort((a, b) => a.createdAt - b.createdAt || byIdCode(a.id, b.id));
}

export function activeGoalsForDate(goalDefs: GoalDef[], date: string): GoalDef[] {
  return goalDefs
    .filter((g) => {
      const from = formatLocalDate(g.createdAt) <= date;
      const alive = g.deletedAt == null || formatLocalDate(g.deletedAt) > date;
      return from && alive && g.activeWeekdays.includes(dayOfWeekISO(date));
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt || byIdCode(a.id, b.id));
}

export function goalRecordFor(progress: GoalProgress[], goalId: string, date: string): GoalProgress | undefined {
  let best: GoalProgress | undefined;
  for (const p of progress) {
    if (p.goalId !== goalId || p.date !== date) continue;
    if (!best || p.updatedAt > best.updatedAt || (p.updatedAt === best.updatedAt && byIdCode(p.id, best.id) > 0)) best = p;
  }
  return best;
}

export function getGoalValue(progress: GoalProgress[], goalId: string, date: string): number {
  const rec = goalRecordFor(progress, goalId, date);
  return rec && rec.deletedAt == null ? rec.value : 0;
}

const CARDIO_KINDS = new Set(['running', 'walking', 'cycling']);

export function effectiveGoalValue(progress: GoalProgress[], goal: GoalDef, date: string, garminFacts: GarminFacts | null = null): number {
  if (!goal.garminSource) return getGoalValue(progress, goal.id, date);
  const day = garminFacts?.days?.[date];
  if (!day) return 0;
  if (goal.garminSource === 'steps') return day.steps ?? 0;
  const cardio = day.activities.filter((a) => CARDIO_KINDS.has(a.kind));
  if (goal.garminSource === 'cardioMinutes') {
    const sec = cardio.reduce((s, a) => s + a.durationSec, 0);
    return Math.floor(sec / 60);
  }
  const meters = cardio.reduce((s, a) => s + a.distanceMeters, 0);
  return Math.round((meters / 1000) * 10) / 10;
}

export function isGoalDone(def: GoalDef, value: number): boolean {
  return value >= def.target - 1e-9;
}

export function upsertGoalProgress(
  progress: GoalProgress[], goalId: string, date: string, value: number, updatedAt: number, makeId: () => string
): GoalProgress[] {
  const rec = goalRecordFor(progress, goalId, date);
  if (rec) {
    return progress.map((p) => (p.id === rec.id ? { ...p, value, updatedAt, deletedAt: null } : p));
  }
  return [...progress, { id: makeId(), goalId, date, value, createdAt: updatedAt, updatedAt, deletedAt: null }];
}

export function stepGoalProgress(
  progress: GoalProgress[], goalId: string, date: string, delta: number, updatedAt: number, makeId: () => string
): GoalProgress[] {
  const next = Math.max(0, round4(getGoalValue(progress, goalId, date) + delta));
  return upsertGoalProgress(progress, goalId, date, next, updatedAt, makeId);
}

export function workoutsOnDate(facts: WorkoutFacts | null, date: string): WorkoutFactItem[] {
  if (!facts) return [];
  return facts.recentWorkouts
    .filter((w) => w.date === date)
    .sort((a, b) => ((a.finishedAt ?? '') < (b.finishedAt ?? '') ? -1 : (a.finishedAt ?? '') > (b.finishedAt ?? '') ? 1 : 0));
}

export function workoutReminderForDate(facts: WorkoutFacts | null, date: string, nowMinutes?: number): WorkoutReminder | null {
  if (!facts) return null;
  const list = facts.reminders.filter((r) => r.enabled && r.dayOfWeek === dayOfWeekISO(date));
  if (list.length === 0) return null;
  const sorted = [...list].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  if (nowMinutes !== undefined) {
    const upcoming = sorted.filter((r) => r.hour * 60 + r.minute >= nowMinutes);
    if (upcoming.length > 0) return upcoming[0];
  }
  return sorted[0];
}

export function hasWorkoutItem(facts: WorkoutFacts | null, date: string): boolean {
  if (!facts) return false;
  return facts.reminders.some((r) => r.enabled && r.dayOfWeek === dayOfWeekISO(date));
}

export function dayProgress(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], date: string, facts: WorkoutFacts | null,
  garminFacts: GarminFacts | null = null
): { total: number; done: number; percent: number } {
  const vTasks = visibleTasks(tasks, date);
  const vGoals = activeGoalsForDate(goalDefs, date);
  const factDone = workoutsOnDate(facts, date).length > 0;
  const hasW = hasWorkoutItem(facts, date) || factDone;
  const total = vTasks.length + vGoals.length + (hasW ? 1 : 0);
  const done = vTasks.filter((t) => t.done).length + vGoals.filter((g) => isGoalDone(g, effectiveGoalValue(goalProgress, g, date, garminFacts))).length + (factDone ? 1 : 0);
  const percent = total === 0 ? 0 : Math.round((100 * done) / total);
  return { total, done, percent };
}

export function carryOverUnfinished(
  tasks: Task[], fromDate: string, nowStamp: number
): { tasks: Task[]; moved: number; skippedDuplicates: number } {
  const targetDate = addDays(fromDate, 1);
  const namesOnTarget = new Set<string>();
  for (const t of tasks) {
    if (t.deletedAt == null && t.date === targetDate) namesOnTarget.add(normTitle(t.title));
  }
  const candidates = visibleTasks(tasks, fromDate).filter((t) => !t.done);
  const moveIds = new Set<string>();
  let skippedDuplicates = 0;
  for (const t of candidates) {
    const key = normTitle(t.title);
    if (namesOnTarget.has(key)) {
      skippedDuplicates++;
    } else {
      namesOnTarget.add(key);
      moveIds.add(t.id);
    }
  }
  if (moveIds.size === 0) return { tasks, moved: 0, skippedDuplicates };
  const next = tasks.map((t) => (moveIds.has(t.id) ? { ...t, date: targetDate, updatedAt: nowStamp } : t));
  return { tasks: next, moved: moveIds.size, skippedDuplicates };
}
