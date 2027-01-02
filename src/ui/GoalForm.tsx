import { useState, FormEvent } from 'react';
import { ColorTag, GarminSource } from '../domain/model';
import { usePlanner } from '../state/context';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

type SourceOption = '' | GarminSource;
const SOURCE_PRESETS: Record<GarminSource, { target: string; unit: string; step: string }> = {
  steps: { target: '10000', unit: 'шаг.', step: '1000' },
  cardioMinutes: { target: '45', unit: 'мин', step: '10' },
  cardioDistanceKm: { target: '5', unit: 'км', step: '0,5' }
};

export function SourceSelect({ id, value, onChange, label = 'Источник прогресса' }: {
  id?: string; value: SourceOption; onChange: (next: { value: SourceOption; target?: string; unit?: string; step?: string }) => void; label?: string;
}) {
  function handleChange(v: string) {
    const next = v === 'steps' || v === 'cardioMinutes' || v === 'cardioDistanceKm' ? v : '';
    if (next) {
      const p = SOURCE_PRESETS[next];
      onChange({ value: next, target: p.target, unit: p.unit, step: p.step });
    } else {
      onChange({ value: '' });
    }
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="input" aria-label={label} value={value} onChange={(e) => handleChange(e.target.value)}>
        <option value="">Вручную</option>
        <option value="steps">Шаги из Garmin</option>
        <option value="cardioMinutes">Минуты активности из Garmin (бег + ходьба + велосипед)</option>
        <option value="cardioDistanceKm">Километры активности из Garmin</option>
      </select>
    </div>
  );
}

export function GoalForm({ onDone }: { onDone: () => void }) {
  const { store } = usePlanner();
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('10');
  const [unit, setUnit] = useState('мин');
  const [step, setStep] = useState('5');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [colorTag, setColorTag] = useState<ColorTag>('blue');
  const [garminSource, setGarminSource] = useState<SourceOption>('');
  const [error, setError] = useState('');

  function toggleDay(d: number) {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = Number(target.trim().replace(',', '.'));
    const st = Number(step.trim().replace(',', '.'));
    const ok = store.addGoalDef({
      title, unit, target: t, step: st, activeWeekdays: weekdays, colorTag,
      garminSource: garminSource || undefined
    });
    if (!ok) {
      setError('Проверьте название, цель (> 0), шаг (> 0) и выберите хотя бы один день недели');
      return;
    }
    onDone();
  }

  return (
    <form className="card-body" onSubmit={submit}>
      <div className="field">
        <label htmlFor="gf-title">Название</label>
        <input id="gf-title" aria-label="Название цели" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например, Чтение" />
      </div>
      <SourceSelect
        id="gf-source"
        label="Источник прогресса цели"
        value={garminSource}
        onChange={(next) => {
          setGarminSource(next.value);
          if (next.target !== undefined) setTarget(next.target);
          if (next.unit !== undefined) setUnit(next.unit);
          if (next.step !== undefined) setStep(next.step);
        }}
      />
      <div className="form-row">
        <div className="field">
          <label htmlFor="gf-target">Цель</label>
          <input id="gf-target" aria-label="Целевое значение" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="gf-unit">Единица</label>
          <input id="gf-unit" aria-label="Единица измерения" value={unit} onChange={(e) => setUnit(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="gf-step">Шаг</label>
          <input id="gf-step" aria-label="Шаг кнопки" value={step} onChange={(e) => setStep(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label>Дни недели</label>
        <div className="wd-row">
          {WD.map((label, i) => {
            const d = i + 1;
            return (
              <button key={d} type="button" className={'wd-btn' + (weekdays.includes(d) ? ' on' : '')} onClick={() => toggleDay(d)}>
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="field">
        <label>Маркер цвета</label>
        <div className="g-actions">
          {([['blue', 'Синий'], ['cyan', 'Циан'], ['green', 'Зелёный']] as [ColorTag, string][]).map(([val, label]) => (
            <button key={val} type="button" className={'btn sm' + (colorTag === val ? ' primary' : '')} onClick={() => setColorTag(val)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {error && <div style={{ color: 'var(--err)', fontSize: 12, marginBottom: 10 }}>{error}</div>}
      <div className="g-actions">
        <button type="submit" className="btn primary sm">Сохранить цель</button>
      </div>
    </form>
  );
}
