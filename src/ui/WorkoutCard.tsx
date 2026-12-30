import { usePlanner } from '../state/context';
import { workoutsOnDate, workoutReminderForDate, hasWorkoutItem } from '../domain/dayLogic';
import { formatTimeHM } from '../domain/dateUtils';
import { formatNumberRu } from './formatters';

export function WorkoutCard({ date }: { date: string }) {
  const { state } = usePlanner();
  const facts = state.facts;
  const list = workoutsOnDate(facts, date);
  const hasPlan = hasWorkoutItem(facts, date);
  if (list.length === 0 && !hasPlan) return null;

  const now = new Date();
  const nowMinutes = date === state.today ? now.getHours() * 60 + now.getMinutes() : undefined;
  const reminder = workoutReminderForDate(facts, date, nowMinutes);
  const isAndroid = /Android/i.test(navigator.userAgent);
  const openLink = isAndroid ? <a className="btn sm" href="workoutapp://open">Открыть в приложении ↗</a> : null;

  if (list.length > 0) {
    const last = list[list.length - 1];
    const others = list.slice(0, -1);
    return (
      <section className="workout done" aria-label="Тренировка дня">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="w-tag">Интеграция · Тренировки</div>
          <span className="chip-ok">✓ Засчитана автоматически</span>
        </div>
        <div className="w-title">{last.title}</div>
        <div className="w-sub">
          {hasPlan ? 'Тренировка по плану выполнена' : 'Тренировка вне расписания — засчитана в день'}
        </div>
        <div className="w-metrics">
          <div><b>{formatNumberRu(Math.round(last.durationSec / 60))} мин</b><span>длительность</span></div>
          <div><b>{formatNumberRu(Math.round(last.tonnageKg))} кг</b><span>тоннаж</span></div>
          <div><b>{last.recordsCount}</b><span>рекордов</span></div>
        </div>
        {others.length > 0 && (
          <div className="w-sub" style={{ marginTop: 4 }}>Ещё за день: {others.map((o) => o.title).join(', ')}</div>
        )}
        {openLink}
      </section>
    );
  }

  return (
    <section className="workout" aria-label="Тренировка дня">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div className="w-tag">Интеграция · Тренировки</div>
        {reminder && <span className="chip-plan">План {formatTimeHM(reminder.hour, reminder.minute)}</span>}
      </div>
      <div className="w-title">Тренировка</div>
      <div className="w-sub">
        По напоминанию из приложения «Тренировки»{reminder ? ` · время ${formatTimeHM(reminder.hour, reminder.minute)}` : ''}
      </div>
      {openLink}
    </section>
  );
}
