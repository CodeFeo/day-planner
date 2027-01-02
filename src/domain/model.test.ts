import { describe, it, expect } from 'vitest';
import { emptyPlannerData, parsePlannerData, parseWorkoutFacts, parseGarminFacts, isEmptyPlannerData } from './model';

describe('model validation', () => {
  it('emptyPlannerData валиден и пуст', () => {
    const d = emptyPlannerData();
    expect(d.schemaVersion).toBe(1);
    expect(isEmptyPlannerData(d)).toBe(true);
    expect(() => parsePlannerData(JSON.parse(JSON.stringify(d)))).not.toThrow();
  });

  it('отклоняет чужую схему и не-объекты', () => {
    expect(() => parsePlannerData(null)).toThrow();
    expect(() => parsePlannerData({ schemaVersion: 2, goalDefs: [], goalProgress: [], tasks: [] })).toThrow();
    expect(() => parsePlannerData({ schemaVersion: 1, goalDefs: null })).toThrow();
  });

  it('пропускает невалидные элементы внутри массивов, сохраняя валидные', () => {
    const d = parsePlannerData({
      schemaVersion: 1,
      exportedAt: 10,
      originDeviceId: 'dev1',
      goalDefs: [{ id: 'g1', title: 'Чтение', unit: 'мин', target: 20, step: 5, activeWeekdays: [1, 2], colorTag: 'blue', sortOrder: 0, createdAt: 1, updatedAt: 2, deletedAt: null }, { bad: true }],
      goalProgress: [],
      tasks: [{ id: 't1', date: '2026-12-30', title: 'Купить воду', timeLabel: '', done: false, doneAt: null, createdAt: 1, updatedAt: 2, deletedAt: null }]
    });
    expect(d.goalDefs).toHaveLength(1);
    expect(d.tasks).toHaveLength(1);
    expect(isEmptyPlannerData(d)).toBe(false);
  });

  it('parseWorkoutFacts требует format WorkoutFacts и фильтрует записи', () => {
    expect(parseWorkoutFacts({ format: 'Other' })).toBeNull();
    const f = parseWorkoutFacts({
      format: 'WorkoutFacts', version: 1, exportedAt: '2026-12-30T19:05:00+07:00',
      reminders: [{ dayOfWeek: 3, hour: 18, minute: 0, enabled: true }, { dayOfWeek: 99 }],
      recentWorkouts: [{ id: 5, title: 'Верх', templateName: null, date: '2026-12-30', startedAt: null, finishedAt: '2026-12-30T18:56:00+07:00', durationSec: 3240, tonnageKg: 6240, recordsCount: 1, doneSets: 18, exerciseCount: 5 }]
    });
    expect(f).not.toBeNull();
    expect(f!.reminders).toHaveLength(1);
    expect(f!.recentWorkouts[0].title).toBe('Верх');
  });

  it('parseGarminFacts проверяет формат, нормализует активности и сохраняет null-метрики', () => {
    expect(parseGarminFacts({ format: 'Other' })).toBeNull();
    expect(parseGarminFacts({ format: 'GarminFacts', days: [] })).toBeNull();
    const f = parseGarminFacts({
      format: 'GarminFacts', version: 1, exportedAt: '2027-01-02T09:15:00+07:00',
      days: {
        '2027-01-01': { steps: 9000, trainingReadiness: null, activities: [{ id: 1, kind: 'running', title: 'Бег', startTimeLocal: '2027-01-01T08:00:00', durationSec: 1800, distanceMeters: 5000 }, { bad: true }] },
        'wrong-date': { steps: 5 }
      }
    });
    expect(f).not.toBeNull();
    expect(Object.keys(f!.days)).toEqual(['2027-01-01']);
    expect(f!.days['2027-01-01'].steps).toBe(9000);
    expect(f!.days['2027-01-01'].trainingReadiness).toBeNull();
    expect(f!.days['2027-01-01'].activities).toHaveLength(1);
    expect(f!.days['2027-01-01'].activities[0].avgHeartRate).toBeNull();
  });

  it('parsePlannerData сохраняет валидный garminSource у цели и отбрасывает неизвестный', () => {
    const base = { unit: 'шаг.', target: 10000, step: 1000, activeWeekdays: [1, 2, 3], colorTag: 'blue', sortOrder: 0, createdAt: 1, updatedAt: 2, deletedAt: null };
    const d = parsePlannerData({
      schemaVersion: 1, exportedAt: 0, originDeviceId: '',
      goalDefs: [{ ...base, id: 'g1', title: 'Шаги', garminSource: 'steps' }, { ...base, id: 'g2', title: 'Плохой', garminSource: 'unknown-src' }, { ...base, id: 'g3', title: 'Ручная' }],
      goalProgress: [], tasks: []
    });
    expect(d.goalDefs.find((g) => g.id === 'g1')?.garminSource).toBe('steps');
    expect(d.goalDefs.find((g) => g.id === 'g2')?.garminSource).toBeUndefined();
    expect(d.goalDefs.find((g) => g.id === 'g3')?.garminSource).toBeUndefined();
  });
});
