import { describe, it, expect } from 'vitest';
import { GoalDef, GoalProgress, Task, WorkoutFacts, GarminFacts } from './model';
import {
  activeGoalsForDate, visibleTasks, getGoalValue, effectiveGoalValue, isGoalDone, stepGoalProgress,
  dayProgress, carryOverUnfinished, workoutReminderForDate
} from './dayLogic';

const localMs = (date: string, hour = 9) => new Date(`${date}T00:00:00`).setHours(hour, 0, 0, 0);
let seq = 1;
const uid = () => `gen-${seq++}`;

function goal(p: Partial<GoalDef> = {}): GoalDef {
  return { id: 'g1', title: 'Чтение', unit: 'мин', target: 20, step: 5, activeWeekdays: [1, 2, 3, 4, 5, 6, 7], colorTag: 'blue', sortOrder: 0, createdAt: localMs('2026-12-01'), updatedAt: 100, deletedAt: null, ...p };
}
function task(p: Partial<Task> = {}): Task {
  return { id: 't1', date: '2026-12-30', title: 'Задача', timeLabel: '', done: false, doneAt: null, createdAt: localMs('2026-12-29'), updatedAt: 100, deletedAt: null, ...p };
}

describe('видимость целей и задач', () => {
  it('созданная сегодня цель не появляется во вчерашнем дне, но есть сегодня', () => {
    const g = goal({ createdAt: localMs('2026-12-30', 9) });
    expect(activeGoalsForDate([g], '2026-12-29')).toHaveLength(0);
    expect(activeGoalsForDate([g], '2026-12-30')).toHaveLength(1);
  });

  it('архивированная сегодня цель остаётся вчера, но отсутствует сегодня', () => {
    const g = goal({ deletedAt: localMs('2026-12-30', 15) });
    expect(activeGoalsForDate([g], '2026-12-29')).toHaveLength(1);
    expect(activeGoalsForDate([g], '2026-12-30')).toHaveLength(0);
  });

  it('activeWeekdays учитывается (понедельник = 1)', () => {
    const g = goal({ activeWeekdays: [1] });
    expect(activeGoalsForDate([g], '2026-12-28')).toHaveLength(1);
    expect(activeGoalsForDate([g], '2026-12-29')).toHaveLength(0);
  });

  it('видимые задачи исключают tombstone и сортируются стабильно', () => {
    const list = [task({ id: 'b', createdAt: 20 }), task({ id: 'a', createdAt: 10 }), task({ id: 'c', createdAt: 5, deletedAt: 50 }), task({ id: 'd', date: '2026-12-29', createdAt: 1 })];
    expect(visibleTasks(list, '2026-12-30').map((t) => t.id)).toEqual(['a', 'b']);
  });
});

describe('прогресс цели', () => {
  it('дробные шаги без ошибки плавающей точки и с нижним пределом 0', () => {
    let p: GoalProgress[] = [];
    p = stepGoalProgress(p, 'g1', '2026-12-30', 0.1, 100, uid);
    p = stepGoalProgress(p, 'g1', '2026-12-30', 0.2, 101, uid);
    expect(getGoalValue(p, 'g1', '2026-12-30')).toBe(0.3);
    p = stepGoalProgress(p, 'g1', '2026-12-30', -10, 102, uid);
    expect(getGoalValue(p, 'g1', '2026-12-30')).toBe(0);
  });

  it('upsert обновляет существующую запись, сохраняя id и снимая tombstone', () => {
    const old: GoalProgress = { id: 'keep-id', goalId: 'g1', date: '2026-12-30', value: 5, createdAt: 10, updatedAt: 20, deletedAt: 30 };
    const next = stepGoalProgress([old], 'g1', '2026-12-30', 5, 100, uid);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe('keep-id');
    expect(next[0].deletedAt).toBeNull();
    expect(next[0].value).toBe(5);
  });

  it('порог выполнения с эпсилон-допуском', () => {
    const g = goal({ target: 0.3 });
    expect(isGoalDone(g, 0.2999999999)).toBe(true);
    expect(isGoalDone(g, 0.29)).toBe(false);
  });
});

describe('перенос остатка', () => {
  it('переносит только невыполненные на дату+1, пропускает дубли по названию и не трогает их', () => {
    const tasks: Task[] = [
      task({ id: 'done', title: 'Уже сделано', done: true }),
      task({ id: 'm1', title: '  Купить   воду ', timeLabel: 'Вечер', createdAt: 10 }),
      task({ id: 'm2', title: 'Позвонить' }),
      task({ id: 'dup', title: 'Купить воду', timeLabel: 'Другое', createdAt: 20 }),
      task({ id: 'targetExisting', date: '2026-12-31', title: 'Другое дело' })
    ];
    const res = carryOverUnfinished(tasks, '2026-12-30', 500);
    expect(res.moved).toBe(2);
    expect(res.skippedDuplicates).toBe(1);
    const byId = Object.fromEntries(res.tasks.map((t) => [t.id, t]));
    expect(byId['m1'].date).toBe('2026-12-31');
    expect(byId['m1'].updatedAt).toBe(500);
    expect(byId['m1'].timeLabel).toBe('Вечер');
    expect(byId['m2'].date).toBe('2026-12-31');
    expect(byId['dup'].date).toBe('2026-12-30');
    expect(byId['done'].date).toBe('2026-12-30');
    expect(byId['targetExisting'].title).toBe('Другое дело');
  });

  it('две одинаковые задачи на исходной дате не создают два дубля на завтра', () => {
    const tasks = [task({ id: 'a', title: 'Зарядка' }), task({ id: 'b', title: 'зарядка' })];
    const res = carryOverUnfinished(tasks, '2026-12-30', 600);
    expect(res.moved).toBe(1);
    expect(res.skippedDuplicates).toBe(1);
    expect(res.tasks.filter((t) => t.date === '2026-12-31')).toHaveLength(1);
  });
});

describe('тренировка и процент дня', () => {
  const facts: WorkoutFacts = {
    format: 'WorkoutFacts', version: 1, exportedAt: '2026-12-30T19:00:00+07:00',
    reminders: [{ dayOfWeek: 3, hour: 18, minute: 0, enabled: true }],
    recentWorkouts: []
  };

  it('выбор напоминания дня: ближайшее будущее, иначе самое раннее, и null для другого дня', () => {
    const multi: WorkoutFacts = { ...facts, reminders: [{ dayOfWeek: 3, hour: 7, minute: 0, enabled: true }, { dayOfWeek: 3, hour: 18, minute: 30, enabled: true }] };
    expect(workoutReminderForDate(multi, '2026-12-30', 9 * 60)?.hour).toBe(18);
    expect(workoutReminderForDate(multi, '2026-12-30', 20 * 60)?.hour).toBe(7);
    expect(workoutReminderForDate(multi, '2026-12-29', 9 * 60)).toBeNull();
  });

  it('формула 5.3: задачи + цели + пункт тренировки', () => {
    const tasks = [task({ done: true }), task({ id: 't2', done: false })];
    const gs = [goal(), goal({ id: 'g2', title: 'Вода' })];
    const gp = stepGoalProgress([], 'g1', '2026-12-30', 20, 100, uid);
    expect(dayProgress(gs, tasks, gp, '2026-12-30', facts)).toEqual({ total: 5, done: 2, percent: 40 });

    const factsTue: WorkoutFacts = { ...facts, recentWorkouts: [{ id: 1, title: 'Ноги', templateName: null, date: '2026-12-29', startedAt: null, finishedAt: null, durationSec: 100, tonnageKg: 10, recordsCount: 0, doneSets: 1, exerciseCount: 1 }] };
    expect(dayProgress([], [], [], '2026-12-29', factsTue)).toEqual({ total: 1, done: 1, percent: 100 });
    expect(dayProgress([], [], [], '2026-12-29', facts)).toEqual({ total: 0, done: 0, percent: 0 });
  });
});

describe('Garmin автозасчёт целей (effectiveGoalValue)', () => {
  const gf: GarminFacts = {
    format: 'GarminFacts', version: 1, exportedAt: '2027-01-02T09:15:00+07:00',
    days: {
      '2027-01-02': {
        date: '2027-01-02', steps: 10500, stepGoal: 10000, sleepSeconds: 27000, sleepScore: 80,
        restingHeartRate: 52, avgStress: 25, bodyBatteryHigh: 85, bodyBatteryLow: 30, trainingReadiness: null,
        activities: [
          { id: 1, kind: 'running', typeKey: 'running', title: 'Бег', startTimeLocal: '2027-01-02T08:00:00', durationSec: 1500, distanceMeters: 4300, avgHeartRate: 135, calories: 300 },
          { id: 2, kind: 'walking', typeKey: 'walking', title: 'Прогулка', startTimeLocal: '2027-01-02T12:00:00', durationSec: 900, distanceMeters: 1200, avgHeartRate: 95, calories: 80 },
          { id: 3, kind: 'strength', typeKey: 'strength_training', title: 'Зал', startTimeLocal: '2027-01-02T18:00:00', durationSec: 3600, distanceMeters: 0, avgHeartRate: 100, calories: 250 }
        ]
      }
    }
  };

  it('для ручной цели берёт ручной прогресс, а для привязанных источников — только данные Garmin и только кардио', () => {
    const manual = goal({ garminSource: undefined });
    expect(effectiveGoalValue([], manual, '2027-01-02', gf)).toBe(0);

    const stepsGoal = goal({ target: 10000, unit: 'шаг.', garminSource: 'steps' });
    const manualProgress = stepGoalProgress([], stepsGoal.id, '2027-01-02', 9999, 100, uid);
    expect(effectiveGoalValue(manualProgress, stepsGoal, '2027-01-02', gf)).toBe(10500);

    const minGoal = goal({ target: 40, unit: 'мин', garminSource: 'cardioMinutes' });
    expect(effectiveGoalValue([], minGoal, '2027-01-02', gf)).toBe(40);

    const kmGoal = goal({ target: 5, unit: 'км', garminSource: 'cardioDistanceKm' });
    expect(effectiveGoalValue([], kmGoal, '2027-01-02', gf)).toBe(5.5);

    expect(effectiveGoalValue([], stepsGoal, '2027-01-03', gf)).toBe(0);
    expect(effectiveGoalValue([], stepsGoal, '2027-01-02', null)).toBe(0);
  });

  it('dayProgress засчитывает привязанную цель по шагам Garmin и меняет процент дня', () => {
    const g = goal({ id: 'gs', target: 10000, garminSource: 'steps' });
    const manualProgress = stepGoalProgress([], 'gs', '2027-01-02', 5000, 100, uid);
    expect(dayProgress([g], [], manualProgress, '2027-01-02', null, gf)).toEqual({ total: 1, done: 1, percent: 100 });
    expect(dayProgress([g], [], manualProgress, '2027-01-02', null, null)).toEqual({ total: 1, done: 0, percent: 0 });
  });
});
