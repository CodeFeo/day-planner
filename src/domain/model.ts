export type ColorTag = 'blue' | 'cyan' | 'green';

export interface BaseRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}
export interface GoalDef extends BaseRecord {
  title: string;
  unit: string;
  target: number;
  step: number;
  activeWeekdays: number[];
  colorTag: ColorTag;
  sortOrder: number;
}
export interface GoalProgress extends BaseRecord {
  goalId: string;
  date: string;
  value: number;
}
export interface Task extends BaseRecord {
  date: string;
  title: string;
  timeLabel: string;
  done: boolean;
  doneAt: number | null;
}
export interface PlannerData {
  schemaVersion: 1;
  exportedAt: number;
  originDeviceId: string;
  goalDefs: GoalDef[];
  goalProgress: GoalProgress[];
  tasks: Task[];
}
export interface WorkoutReminder { dayOfWeek: number; hour: number; minute: number; enabled: boolean; }
export interface WorkoutFactItem {
  id: number; title: string; templateName: string | null; date: string;
  startedAt: string | null; finishedAt: string | null;
  durationSec: number; tonnageKg: number; recordsCount: number; doneSets: number; exerciseCount: number;
}
export interface WorkoutFacts {
  format: 'WorkoutFacts'; version: number; exportedAt: string;
  reminders: WorkoutReminder[]; recentWorkouts: WorkoutFactItem[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);

function isGoalDef(v: unknown): v is GoalDef {
  if (!isObj(v)) return false;
  return isStr(v.id) && isStr(v.title) && isStr(v.unit) && isNum(v.target) && isNum(v.step)
    && Array.isArray(v.activeWeekdays) && v.activeWeekdays.every((d) => isNum(d) && d >= 1 && d <= 7)
    && isStr(v.colorTag) && isNum(v.sortOrder) && isNum(v.createdAt) && isNum(v.updatedAt);
}
function isGoalProgress(v: unknown): v is GoalProgress {
  if (!isObj(v)) return false;
  return isStr(v.id) && isStr(v.goalId) && isStr(v.date) && isNum(v.value) && isNum(v.createdAt) && isNum(v.updatedAt);
}
function isTask(v: unknown): v is Task {
  if (!isObj(v)) return false;
  return isStr(v.id) && isStr(v.date) && isStr(v.title) && typeof v.done === 'boolean' && isNum(v.createdAt) && isNum(v.updatedAt);
}

export function emptyPlannerData(): PlannerData {
  return { schemaVersion: 1, exportedAt: 0, originDeviceId: '', goalDefs: [], goalProgress: [], tasks: [] };
}

export function isEmptyPlannerData(d: PlannerData): boolean {
  return d.goalDefs.length === 0 && d.goalProgress.length === 0 && d.tasks.length === 0;
}

export function parsePlannerData(raw: unknown): PlannerData {
  if (!isObj(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.goalDefs) || !Array.isArray(raw.goalProgress) || !Array.isArray(raw.tasks)) {
    throw new Error('Неверный формат данных планировщика (ожидается schemaVersion = 1 и три массива)');
  }
  const colorTag = (c: unknown): ColorTag => (c === 'cyan' || c === 'green' ? c : 'blue');
  return {
    schemaVersion: 1,
    exportedAt: isNum(raw.exportedAt) ? raw.exportedAt : 0,
    originDeviceId: isStr(raw.originDeviceId) ? raw.originDeviceId : '',
    goalDefs: raw.goalDefs.filter(isGoalDef).map((g) => ({ ...g, deletedAt: numOrNull(g.deletedAt), colorTag: colorTag(g.colorTag) })),
    goalProgress: raw.goalProgress.filter(isGoalProgress).map((g) => ({ ...g, deletedAt: numOrNull(g.deletedAt) })),
    tasks: raw.tasks.filter(isTask).map((t) => ({ ...t, deletedAt: numOrNull(t.deletedAt), timeLabel: isStr(t.timeLabel) ? t.timeLabel : '', doneAt: numOrNull(t.doneAt) }))
  };
}

export function parseWorkoutFacts(raw: unknown): WorkoutFacts | null {
  if (!isObj(raw) || raw.format !== 'WorkoutFacts') return null;
  const reminders: WorkoutReminder[] = (Array.isArray(raw.reminders) ? raw.reminders : []).filter((r: unknown): r is WorkoutReminder =>
    isObj(r) && isNum(r.dayOfWeek) && r.dayOfWeek >= 1 && r.dayOfWeek <= 7 && isNum(r.hour) && isNum(r.minute)
  ).map((r) => ({ dayOfWeek: r.dayOfWeek, hour: r.hour, minute: r.minute, enabled: Boolean(r.enabled) }));
  const recentWorkouts: WorkoutFactItem[] = (Array.isArray(raw.recentWorkouts) ? raw.recentWorkouts : []).filter((w: unknown): w is Record<string, unknown> =>
    isObj(w) && isNum(w.id) && isStr(w.title) && isStr(w.date)
  ).map((w) => ({
    id: w.id as number,
    title: w.title as string,
    templateName: isStr(w.templateName) ? w.templateName : null,
    date: w.date as string,
    startedAt: isStr(w.startedAt) ? w.startedAt : null,
    finishedAt: isStr(w.finishedAt) ? w.finishedAt : null,
    durationSec: isNum(w.durationSec) ? w.durationSec : 0,
    tonnageKg: isNum(w.tonnageKg) ? w.tonnageKg : 0,
    recordsCount: isNum(w.recordsCount) ? w.recordsCount : 0,
    doneSets: isNum(w.doneSets) ? w.doneSets : 0,
    exerciseCount: isNum(w.exerciseCount) ? w.exerciseCount : 0
  }));
  return {
    format: 'WorkoutFacts',
    version: isNum(raw.version) ? raw.version : 1,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    reminders,
    recentWorkouts
  };
}
