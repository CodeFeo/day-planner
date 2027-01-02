import { GoalDef, GoalProgress, Task, WorkoutFacts, GarminFacts } from './model';
import { addDays, mondayOfWeek } from './dateUtils';
import { dayProgress, effectiveGoalValue, getGoalValue } from './dayLogic';

export function weekStrip(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], selectedDate: string, today: string, facts: WorkoutFacts | null,
  garminFacts: GarminFacts | null = null
): { date: string; percent: number; showPercent: boolean }[] {
  const mon = mondayOfWeek(selectedDate);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i);
    const p = dayProgress(goalDefs, tasks, goalProgress, d, facts, garminFacts).percent;
    return { date: d, percent: p, showPercent: d <= today || d === selectedDate };
  });
}

export function currentStreak(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], today: string, facts: WorkoutFacts | null, threshold = 70,
  garminFacts: GarminFacts | null = null
): number {
  const ok = (date: string) => {
    const p = dayProgress(goalDefs, tasks, goalProgress, date, facts, garminFacts);
    return p.total > 0 && p.percent >= threshold;
  };
  let cursor = ok(today) ? today : addDays(today, -1);
  let count = 0;
  while (count < 3650 && ok(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function heatmapData(
  goalDefs: GoalDef[], tasks: Task[], goalProgress: GoalProgress[], today: string, facts: WorkoutFacts | null,
  garminFacts: GarminFacts | null = null
): { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[] {
  const startMonday = mondayOfWeek(addDays(today, -21));
  const out: { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[] = [];
  for (let i = 0; i < 28; i++) {
    const d = addDays(startMonday, i);
    const percent = dayProgress(goalDefs, tasks, goalProgress, d, facts, garminFacts).percent;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (d <= today && percent > 0) {
      if (percent < 40) level = 1;
      else if (percent < 70) level = 2;
      else if (percent < 90) level = 3;
      else level = 4;
    }
    out.push({ date: d, percent, level });
  }
  return out;
}

export function goalSeries28(
  goalProgress: GoalProgress[], goalId: string, today: string,
  goalDef?: GoalDef | null, garminFacts: GarminFacts | null = null
): { date: string; value: number }[] {
  const def = goalDef && goalDef.id === goalId ? goalDef : null;
  return Array.from({ length: 28 }, (_, i) => {
    const date = addDays(today, -27 + i);
    return { date, value: def ? effectiveGoalValue(goalProgress, def, date, garminFacts) : getGoalValue(goalProgress, goalId, date) };
  });
}
