import { useState } from 'react';
import { usePlanner } from '../state/context';
import { addDays, mondayOfWeek } from '../domain/dateUtils';
import { dayProgress, visibleTasks, activeGoalsForDate, effectiveGoalValue, isGoalDone, workoutsOnDate, hasWorkoutItem } from '../domain/dayLogic';
import { heatmapData, currentStreak, goalSeries28 } from '../domain/stats';
import { formatDateRuLong, weekdayRuFull, formatNumberRu } from './formatters';
import { Heatmap } from './Heatmap';

export function WeekView() {
  const { state, store } = usePlanner();
  const [anchor, setAnchor] = useState(state.selectedDate);
  const defs = state.data.goalDefs.filter((g) => g.deletedAt == null).sort((a, b) => a.sortOrder - b.sortOrder);
  const [goalId, setGoalId] = useState(defs[0]?.id ?? '');
  const effectiveGoalId = defs.some((g) => g.id === goalId) ? goalId : (defs[0]?.id ?? '');

  const mon = mondayOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const { goalDefs, tasks, goalProgress } = state.data;
  const heatmap = heatmapData(goalDefs, tasks, goalProgress, state.today, state.facts, state.garminFacts);
  const streak = currentStreak(goalDefs, tasks, goalProgress, state.today, state.facts, undefined, state.garminFacts);

  const activeGoal = defs.find((g) => g.id === effectiveGoalId);
  const series = activeGoal ? goalSeries28(goalProgress, activeGoal.id, state.today, activeGoal, state.garminFacts) : [];
  const maxScale = activeGoal && series.length ? Math.max(activeGoal.target, ...series.map((p) => p.value), 1) : 1;
  const polyPoints = series.map((p, i) => `${30 + i * (540 / 27)},${135 - (p.value / maxScale) * 115}`).join(' ');
  const targetY = activeGoal ? 135 - (activeGoal.target / maxScale) * 115 : 0;

  return (
    <div className="page-pad">
      <div className="datebar" style={{ padding: '4px 0 8px' }}>
        <div>
          <div className="d-label">ОБЗОР НЕДЕЛИ</div>
          <div className="d-big" style={{ fontSize: 24 }}>{formatDateRuLong(mon)} — {formatDateRuLong(addDays(mon, 6))}</div>
        </div>
        <div className="date-controls">
          <button type="button" className="btn sm mono" aria-label="Предыдущая неделя" onClick={() => setAnchor(addDays(anchor, -7))}>←</button>
          <button type="button" className="btn sm" onClick={() => setAnchor(state.today)}>Текущая неделя</button>
          <button type="button" className="btn sm mono" aria-label="Следующая неделя" onClick={() => setAnchor(addDays(anchor, 7))}>→</button>
        </div>
      </div>

      <section className="card" aria-label="Дни недели">
        <div className="card-h">Дни недели</div>
        {days.map((d) => {
          const dp = dayProgress(goalDefs, tasks, goalProgress, d, state.facts, state.garminFacts);
          const vt = visibleTasks(tasks, d);
          const vg = activeGoalsForDate(goalDefs, d);
          const tDone = vt.filter((t) => t.done).length;
          const gDone = vg.filter((g) => isGoalDone(g, effectiveGoalValue(goalProgress, g, d, state.garminFacts))).length;
          const wText = workoutsOnDate(state.facts, d).length > 0 ? ' · Тренировка ✓' : hasWorkoutItem(state.facts, d) ? ' · Тренировка по плану' : '';
          return (
            <div key={d} className="week-row">
              <div style={{ minWidth: 130 }}>
                <strong>{weekdayRuFull(d).slice(0, 3)}</strong>, {formatDateRuLong(d)}
              </div>
              <div className="mono" style={{ fontWeight: 600 }}>{dp.percent}%</div>
              <div className="muted" style={{ fontSize: 12, flex: 1 }}>
                Задачи {tDone}/{vt.length} · Цели {gDone}/{vg.length}{wText}
              </div>
              <button type="button" className="btn sm" aria-label={`Открыть ${d}`} onClick={() => { store.setSelectedDate(d); store.setScreen('day'); }}>Открыть</button>
            </div>
          );
        })}
      </section>

      <section className="card" style={{ maxWidth: 340, width: '100%' }}>
        <div className="card-h">Активность <span className="mono">Серия: {streak} дн.</span></div>
        <Heatmap cells={heatmap} />
      </section>

      <section className="card">
        <div className="card-h">Динамика цели <span className="mono">28 дней</span></div>
        <div className="card-body">
          {defs.length === 0 ? (
            <div className="muted" style={{ fontSize: 13 }}>Создайте цель с прогрессом, чтобы увидеть её динамику.</div>
          ) : (
            <>
              <div className="field" style={{ maxWidth: 320 }}>
                <select aria-label="Цель для графика" value={effectiveGoalId} onChange={(e) => setGoalId(e.target.value)}>
                  {defs.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
                </select>
              </div>
              {activeGoal && (
                <svg viewBox="0 0 600 160" width="100%" height="140" role="img" aria-label={`График цели ${activeGoal.title}`}>
                  <line x1="30" y1={targetY} x2="570" y2={targetY} stroke="#16A34A" strokeDasharray="5 4" strokeWidth="1.5" />
                  <text x="34" y={Math.max(12, targetY - 6)} fontSize="10" fill="#16A34A">цель {formatNumberRu(activeGoal.target)}</text>
                  <polyline fill="none" stroke="#1D4ED8" strokeWidth="2.5" points={polyPoints} />
                  <line x1="30" y1="135" x2="570" y2="135" stroke="#E1E6EE" strokeWidth="1" />
                </svg>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
