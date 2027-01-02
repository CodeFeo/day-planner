import { useState, FormEvent } from 'react';
import { GoalDef } from '../domain/model';
import { usePlanner } from '../state/context';
import { isGoalDone } from '../domain/dayLogic';
import { formatNumberRu } from './formatters';

const COLORS: Record<string, { dot: string; grad: string }> = {
  blue: { dot: '#1D4ED8', grad: 'linear-gradient(90deg, #1D4ED8, #38BDF8)' },
  cyan: { dot: '#0891B2', grad: 'linear-gradient(90deg, #0891B2, #22D3EE)' },
  green: { dot: '#16A34A', grad: 'linear-gradient(90deg, #16A34A, #4ADE80)' }
};

const GARMIN_SOURCE_LABEL: Record<string, string> = {
  steps: 'Прогресс с часов Garmin · шаги',
  cardioMinutes: 'Прогресс с часов Garmin · минуты активности',
  cardioDistanceKm: 'Прогресс с часов Garmin · километры'
};

export function GoalCard({ goal, value }: { goal: GoalDef; value: number }) {
  const { state, store } = usePlanner();
  const done = isGoalDone(goal, value);
  const pct = goal.target > 0 ? Math.min(100, Math.round((100 * value) / goal.target)) : 0;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [err, setErr] = useState(false);
  const palette = done ? { dot: '#16A34A', grad: '#16A34A' } : (COLORS[goal.colorTag] ?? COLORS.blue);

  const stepLabel = `+${formatNumberRu(goal.step)}${goal.unit && `+${formatNumberRu(goal.step)} ${goal.unit}`.length <= 14 ? ` ${goal.unit}` : ''}`;
  const minusLabel = `−${formatNumberRu(goal.step)}`;

  function submitValue(e: FormEvent) {
    e.preventDefault();
    const ok = store.setGoalValue(goal.id, state.selectedDate, draft);
    if (ok) { setEditing(false); setErr(false); } else { setErr(true); }
  }

  if (goal.garminSource) {
    return (
      <div className={'goal' + (done ? ' done' : '')} data-testid={`goal-${goal.id}`}>
        <div className="goal-top">
          <span className="g-name">
            <i className="g-dot" style={{ background: palette.dot }} />
            {goal.title}
            {done && <span className="chip-ok" style={{ marginLeft: 4 }}>✓</span>}
          </span>
          <div className="g-val" style={{ cursor: 'default' }}>
            <strong>{formatNumberRu(value)}</strong> <span>/ {formatNumberRu(goal.target)} {goal.unit}</span>
          </div>
        </div>
        <div className="bar"><i style={{ width: `${pct}%`, background: palette.grad }} /></div>
        <div><span className="g-locked">{GARMIN_SOURCE_LABEL[goal.garminSource]}</span></div>
      </div>
    );
  }

  return (
    <div className={'goal' + (done ? ' done' : '')} data-testid={`goal-${goal.id}`}>
      <div className="goal-top">
        <span className="g-name">
          <i className="g-dot" style={{ background: palette.dot }} />
          {goal.title}
          {done && <span className="chip-ok" style={{ marginLeft: 4 }}>✓</span>}
        </span>
        {editing ? (
          <form className="form-row" onSubmit={submitValue} style={{ maxWidth: 210 }}>
            <input aria-label={`Точное значение: ${goal.title}`} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus style={{ minHeight: 32 }} />
            <button type="submit" className="btn sm primary fit">ОК</button>
          </form>
        ) : (
          <button type="button" className="g-val" title="Ввести точное значение" onClick={() => { setDraft(String(value).replace('.', ',')); setErr(false); setEditing(true); }}>
            <strong>{formatNumberRu(value)}</strong> <span>/ {formatNumberRu(goal.target)} {goal.unit}</span>
          </button>
        )}
      </div>
      {err && <div style={{ color: 'var(--err)', fontSize: 12, marginBottom: 6 }}>Введите число (например, 12 или 0,5)</div>}
      <div className="bar"><i style={{ width: `${pct}%`, background: palette.grad }} /></div>
      <div className="g-actions">
        <button type="button" className="btn sm primary" aria-label={`Увеличить ${goal.title}`} onClick={() => store.stepGoal(goal.id, state.selectedDate, goal.step)}>
          {stepLabel}
        </button>
        <button type="button" className="btn sm" disabled={value <= 0} aria-label={`Уменьшить ${goal.title}`} onClick={() => store.stepGoal(goal.id, state.selectedDate, -goal.step)}>
          {minusLabel}
        </button>
      </div>
    </div>
  );
}
