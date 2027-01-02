import { usePlanner } from '../state/context';
import { weekStrip } from '../domain/stats';
import { WEEKDAY_SHORT } from './formatters';

export function WeekStrip() {
  const { state, store } = usePlanner();
  const cells = weekStrip(state.data.goalDefs, state.data.tasks, state.data.goalProgress, state.selectedDate, state.today, state.facts, state.garminFacts);
  return (
    <div className="days-strip">
      {cells.map((c, i) => (
        <button
          key={c.date}
          type="button"
          className={'d-chip' + (c.date === state.selectedDate ? ' today' : '')}
          aria-label={`День ${c.date}, ${c.showPercent ? c.percent + '%' : 'без данных'}`}
          onClick={() => store.setSelectedDate(c.date)}
        >
          <div className="dn" style={c.date === state.selectedDate ? { color: 'var(--accent)' } : undefined}>{WEEKDAY_SHORT[i]}</div>
          <div className="dp" style={!c.showPercent || c.percent === 0 && c.date > state.today ? { color: 'var(--muted)' } : undefined}>
            {c.showPercent ? `${c.percent}%` : '·'}
          </div>
        </button>
      ))}
    </div>
  );
}
