import { useState, useEffect } from 'react';
import { usePlanner } from '../state/context';
import { activeGoalsForDate, visibleTasks, effectiveGoalValue, isGoalDone, dayProgress, carryOverUnfinished } from '../domain/dayLogic';
import { addDays } from '../domain/dateUtils';
import { currentStreak, heatmapData } from '../domain/stats';
import { formatDateRuLong, weekdayRuFull } from './formatters';
import { ProgressRing } from './ProgressRing';
import { Heatmap } from './Heatmap';
import { WeekStrip } from './WeekStrip';
import { GoalCard } from './GoalCard';
import { GoalForm } from './GoalForm';
import { TaskList } from './TaskList';
import { WorkoutCard } from './WorkoutCard';
import { GarminCard } from './GarminCard';

export function DayView() {
  const { state, store } = usePlanner();
  const date = state.selectedDate;
  const { goalDefs, tasks, goalProgress } = state.data;
  const goals = activeGoalsForDate(goalDefs, date);
  const vTasks = visibleTasks(tasks, date);
  const goalDone = goals.filter((g) => isGoalDone(g, effectiveGoalValue(goalProgress, g, date, state.garminFacts))).length;
  const taskDone = vTasks.filter((t) => t.done).length;
  const hasUnfinished = vTasks.some((t) => !t.done);
  const dp = dayProgress(goalDefs, tasks, goalProgress, date, state.facts, state.garminFacts);
  const streak = currentStreak(goalDefs, tasks, goalProgress, state.today, state.facts, undefined, state.garminFacts);
  const heatmap = heatmapData(goalDefs, tasks, goalProgress, state.today, state.facts, state.garminFacts);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [confirmCarry, setConfirmCarry] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') store.shiftDate(-1);
      else if (e.key === 'ArrowRight') store.shiftDate(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  const carryPreview = confirmCarry ? carryOverUnfinished(state.data.tasks, date, Date.now()) : null;
  const carryTargetDate = addDays(date, 1);

  return (
    <div>
      <div className="datebar">
        <div>
          <div className="d-label">{weekdayRuFull(date).toUpperCase()}</div>
          <div className="d-big">{formatDateRuLong(date)}</div>
        </div>
        <div className="date-controls">
          <button type="button" className="btn sm mono" aria-label="Предыдущий день" onClick={() => store.shiftDate(-1)}>←</button>
          <button type="button" className="btn sm" onClick={() => store.goToToday()}>Сегодня</button>
          <button type="button" className="btn sm mono" aria-label="Следующий день" onClick={() => store.shiftDate(1)}>→</button>
        </div>
      </div>

      <WeekStrip />

      <div className="grid-day">
        <div className="col">
          <div className="card">
            <div className="card-h">Прогресс дня <span className="mono">{dp.done} / {dp.total}</span></div>
            <ProgressRing percent={dp.percent} total={dp.total} done={dp.done} />
            <div className="metrics">
              <div className="m-row"><span>Задачи</span><b>{taskDone} / {vTasks.length}</b></div>
              <div className="m-row"><span>Цели с прогрессом</span><b>{goalDone} / {goals.length}</b></div>
              <div className="m-row"><span>Серия дней</span><b>{streak} дн.</b></div>
            </div>
            <div style={{ padding: '0 16px 16px' }}>
              <button type="button" className="btn sm" style={{ width: '100%' }} disabled={!hasUnfinished} onClick={() => setConfirmCarry(true)}>
                Перенести остаток →
              </button>
            </div>
          </div>
          <div className="card desktop-only">
            <div className="card-h">Активность <span className="mono">28 дней</span></div>
            <Heatmap cells={heatmap} />
          </div>
        </div>

        <div className="col">
          <WorkoutCard date={date} />
          <GarminCard date={date} />
          <section className="card" aria-label="Цели с прогрессом">
            <div className="card-h">Цели с прогрессом <span className="mono">{goalDone} / {goals.length}</span></div>
            {goals.map((g) => (
              <GoalCard key={g.id} goal={g} value={effectiveGoalValue(goalProgress, g, date, state.garminFacts)} />
            ))}
            {goals.length === 0 && !showGoalForm && (
              <div className="card-body muted" style={{ fontSize: 13 }}>На этот день нет активных целей с прогрессом — добавьте первую ниже.</div>
            )}
            {!showGoalForm ? (
              <div className="add-row">
                <button type="button" className="btn sm" onClick={() => setShowGoalForm(true)}>+ Добавить цель с прогрессом</button>
              </div>
            ) : (
              <GoalForm onDone={() => setShowGoalForm(false)} />
            )}
          </section>
          <TaskList />
        </div>
      </div>
      {confirmCarry && carryPreview && (
        <div className="modal-backdrop">
          <div className="modal card-body" role="dialog" aria-modal="true" aria-label="Подтверждение переноса">
            <h3 style={{ marginTop: 0, marginBottom: 8 }}>Перенос остатка</h3>
            <p style={{ fontSize: 14 }}>
              Перенести на {carryTargetDate}: {carryPreview.moved} задач{carryPreview.skippedDuplicates > 0 ? ` (пропущено дублей: ${carryPreview.skippedDuplicates})` : ''}?
            </p>
            <div className="g-actions" style={{ marginTop: 16 }}>
              <button type="button" className="btn primary sm" onClick={() => { store.carryOver(); setConfirmCarry(false); }}>Перенести</button>
              <button type="button" className="btn sm" onClick={() => setConfirmCarry(false)}>Отмена</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ToastHost() {
  const { state, store } = usePlanner();
  if (!state.toast) return null;
  return (
    <div className="toast" role="status">
      <span>{state.toast}</span>
      {state.undoTaskId ? (
        <button type="button" onClick={() => store.undoDelete()}>Отменить</button>
      ) : (
        <button type="button" onClick={() => store.dismissToast()}>Закрыть</button>
      )}
    </div>
  );
}
