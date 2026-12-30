import { describe, it, expect } from 'vitest';
import { GoalDef, GoalProgress, Task } from './model';
import { weekStrip, currentStreak, heatmapData, goalSeries28 } from './stats';

const localMs = (date: string) => new Date(`${date}T09:00:00`).getTime();
const goal = (p: Partial<GoalDef> = {}): GoalDef => ({
  id: 'g1', title: 'Чтение', unit: 'мин', target: 10, step: 5, activeWeekdays: [1, 2, 3, 4, 5, 6, 7],
  colorTag: 'blue', sortOrder: 0, createdAt: localMs('2026-11-01'), updatedAt: 1, deletedAt: null, ...p
});
const gp = (date: string, value: number): GoalProgress => ({
  id: `p-${date}-${value}`, goalId: 'g1', date, value, createdAt: 1, updatedAt: 1, deletedAt: null
});

describe('stats', () => {
  it('weekStrip показывает процент для прошлых/сегодня и скрывает для будущих (кроме выбранной)', () => {
    const cells = weekStrip([goal()], [], [gp('2026-12-28', 10)], '2026-12-30', '2026-12-30', null);
    expect(cells).toHaveLength(7);
    expect(cells[0]).toMatchObject({ date: '2026-12-28', percent: 100, showPercent: true });
    expect(cells[2]).toMatchObject({ date: '2026-12-30', percent: 0, showPercent: true });
    expect(cells[3].showPercent).toBe(false);
  });

  it('currentStreak: порог 70%, незавершённое сегодня не рвёт серию', () => {
    const goals = [goal()];
    const progress = [gp('2026-12-27', 10), gp('2026-12-28', 10), gp('2026-12-29', 10), gp('2026-12-30', 0)];
    expect(currentStreak(goals, [], progress, '2026-12-30', null)).toBe(3);
    const progress4 = [...progress, gp('2026-12-26', 10), gp('2026-12-25', 10)];
    expect(currentStreak(goals, [], progress4, '2026-12-30', null)).toBe(5);
  });

  it('heatmapData возвращает 28 ячеек с правильными порогами level и будущими серыми', () => {
    const today = '2026-12-30';
    const t = (id: string, date: string, done: boolean): Task => ({
      id, date, title: id, timeLabel: '', done, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null
    });
    const tasks: Task[] = [
      t('a1', '2026-12-28', true), t('a2', '2026-12-28', false),
      t('b1', '2026-12-29', true), t('b2', '2026-12-29', false), t('b3', '2026-12-29', false),
      ...Array.from({ length: 10 }, (_, i) => t(`c${i}`, '2026-12-27', i < 7)),
      t('d1', '2026-12-30', true),
      t('f1', '2026-12-31', true)
    ];
    const cells = heatmapData([], tasks, [], today, null);
    expect(cells).toHaveLength(28);
    const byDate = Object.fromEntries(cells.map((c) => [c.date, c]));
    expect(cells[0].date).toBe('2026-12-07');
    expect(byDate['2026-12-27'].percent).toBe(70);
    expect(byDate['2026-12-27'].level).toBe(3);
    expect(byDate['2026-12-28'].percent).toBe(50);
    expect(byDate['2026-12-28'].level).toBe(2);
    expect(byDate['2026-12-29'].percent).toBe(33);
    expect(byDate['2026-12-29'].level).toBe(1);
    expect(byDate['2026-12-30'].percent).toBe(100);
    expect(byDate['2026-12-30'].level).toBe(4);
    expect(byDate['2026-12-26'].level).toBe(0);
    expect(byDate['2026-12-31'].percent).toBe(100);
    expect(byDate['2026-12-31'].level).toBe(0);
  });

  it('goalSeries28 возвращает 28 точек с последней датой today', () => {
    const s = goalSeries28([gp('2026-12-30', 7)], 'g1', '2026-12-30');
    expect(s).toHaveLength(28);
    expect(s[0].date).toBe('2026-12-03');
    expect(s[27]).toEqual({ date: '2026-12-30', value: 7 });
  });

  it('граничные значения level тепловой карты точно на порогах 1/39/40/69/70/89/90', () => {
    const today = '2026-12-30';
    const t = (id: string, date: string, done: boolean): Task => ({
      id, date, title: id, timeLabel: '', done, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null
    });
    const cases: [string, number, number, 0 | 1 | 2 | 3 | 4][] = [
      ['2026-12-21', 1, 1, 1],
      ['2026-12-22', 39, 39, 1],
      ['2026-12-23', 40, 40, 2],
      ['2026-12-24', 69, 69, 2],
      ['2026-12-25', 70, 70, 3],
      ['2026-12-26', 89, 89, 3],
      ['2026-12-27', 90, 90, 4]
    ];
    const tasks: Task[] = [];
    for (const [date, , doneCount] of cases) {
      for (let i = 0; i < 100; i++) tasks.push(t(`${date}-${i}`, date, i < doneCount));
    }
    const cells = heatmapData([], tasks, [], today, null);
    const byDate = Object.fromEntries(cells.map((c) => [c.date, c]));
    for (const [date, pct, , expectedLevel] of cases) {
      expect(byDate[date].percent).toBe(pct);
      expect(byDate[date].level).toBe(expectedLevel);
    }
  });

  it('границы weekStrip для будущей выбранной даты и серии на пороге 70%', () => {
    const strip = weekStrip([], [], [], '2027-01-05', '2026-12-30', null);
    expect(strip).toHaveLength(7);
    const byDate = Object.fromEntries(strip.map((c) => [c.date, c]));
    expect(byDate['2027-01-05'].showPercent).toBe(true);
    expect(byDate['2027-01-04'].showPercent).toBe(false);

    const t = (id: string, date: string, done: boolean): Task => ({
      id, date, title: id, timeLabel: '', done, doneAt: null, createdAt: 1, updatedAt: 1, deletedAt: null
    });
    const tasks = [
      ...Array.from({ length: 10 }, (_, i) => t(`a${i}`, '2026-12-29', i < 7)),
      ...Array.from({ length: 10 }, (_, i) => t(`b${i}`, '2026-12-28', i < 6))
    ];
    expect(currentStreak([], tasks, [], '2026-12-30', null)).toBe(1);
    expect(currentStreak([], [], [], '2026-12-30', null, 0)).toBe(0);
  });
});
