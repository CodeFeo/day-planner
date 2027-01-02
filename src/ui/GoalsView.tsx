import { useState, FormEvent } from 'react';
import { ColorTag, GarminSource } from '../domain/model';
import { usePlanner } from '../state/context';
import { GoalForm, SourceSelect } from './GoalForm';
import { formatNumberRu } from './formatters';

const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const daysLabel = (arr: number[]) => (arr.length === 7 ? 'каждый день' : [...arr].sort((a, b) => a - b).map((d) => WD[d - 1]).join(', '));

export function GoalsView() {
  const { state, store } = usePlanner();
  const active = state.data.goalDefs.filter((g) => g.deletedAt == null).sort((a, b) => a.sortOrder - b.sortOrder);
  const archived = state.data.goalDefs.filter((g) => g.deletedAt != null);

  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [unit, setUnit] = useState('');
  const [step, setStep] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [colorTag, setColorTag] = useState<ColorTag>('blue');
  const [garminSource, setGarminSource] = useState<'' | GarminSource>('');
  const [error, setError] = useState('');

  function startEdit(id: string) {
    const g = state.data.goalDefs.find((x) => x.id === id);
    if (!g) return;
    setEditingId(id);
    setTitle(g.title);
    setTarget(String(g.target).replace('.', ','));
    setUnit(g.unit);
    setStep(String(g.step).replace('.', ','));
    setDays([...g.activeWeekdays]);
    setColorTag(g.colorTag);
    setGarminSource(g.garminSource ?? '');
    setError('');
  }

  function saveEdit(id: string, e: FormEvent) {
    e.preventDefault();
    const ok = store.updateGoalDef(id, {
      title, unit, target: Number(target.trim().replace(',', '.')), step: Number(step.trim().replace(',', '.')),
      activeWeekdays: days, colorTag, garminSource: garminSource || undefined
    });
    if (ok) setEditingId(null);
    else setError('Проверьте поля: название непустое, цель и шаг больше 0, хотя бы один день недели');
  }

  return (
    <div className="page-pad">
      <div className="datebar" style={{ padding: '4px 0 0' }}>
        <div>
          <div className="d-label">ШАБЛОНЫ ЦЕЛЕЙ</div>
          <div className="d-big" style={{ fontSize: 24 }}>Мои цели с прогрессом</div>
        </div>
        <button type="button" className="btn primary" onClick={() => setShowCreate((v) => !v)}>+ Новая цель</button>
      </div>

      {showCreate && (
        <section className="card">
          <div className="card-h">Новая цель</div>
          <GoalForm onDone={() => setShowCreate(false)} />
        </section>
      )}

      <section className="card">
        <div className="card-h">Активные цели <span className="mono">{active.length}</span></div>
        {active.length === 0 && <div className="card-body muted" style={{ fontSize: 13 }}>Пока нет целей. Нажмите «+ Новая цель», чтобы задать цель с числовым прогрессом.</div>}
        {active.map((g) => (
          <div key={g.id}>
            <div className="goal-row">
              <div>
                <strong>{g.title}</strong>
                <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                  цель {formatNumberRu(g.target)} {g.unit} · {g.garminSource ? 'по данным Garmin' : `шаг ${formatNumberRu(g.step)}`} · {daysLabel(g.activeWeekdays)}
                </div>
              </div>
              <div className="g-actions">
                <button type="button" className="btn sm" aria-label={`Изменить цель ${g.title}`} onClick={() => (editingId === g.id ? setEditingId(null) : startEdit(g.id))}>Изменить</button>
                <button type="button" className="btn sm" aria-label={`Архивировать ${g.title}`} onClick={() => store.archiveGoalDef(g.id)}>Архивировать</button>
              </div>
            </div>
            {editingId === g.id && (
              <form className="card-body" style={{ background: '#F8FAFC', borderBottom: '1px solid var(--line)' }} onSubmit={(e) => saveEdit(g.id, e)}>
                <div className="field">
                  <label>Название</label>
                  <input aria-label="Название редактируемой цели" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <SourceSelect
                  value={garminSource}
                  label="Источник прогресса редактируемой цели"
                  onChange={(next) => {
                    setGarminSource(next.value);
                    if (next.target !== undefined) setTarget(next.target);
                    if (next.unit !== undefined) setUnit(next.unit);
                    if (next.step !== undefined) setStep(next.step);
                  }}
                />
                <div className="form-row">
                  <div className="field">
                    <label>Цель</label>
                    <input aria-label="Цель редактируемой цели" value={target} onChange={(e) => setTarget(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Единица</label>
                    <input aria-label="Единица редактируемой цели" value={unit} onChange={(e) => setUnit(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Шаг</label>
                    <input aria-label="Шаг редактируемой цели" value={step} onChange={(e) => setStep(e.target.value)} />
                  </div>
                </div>
                <div className="field">
                  <div className="wd-row">
                    {WD.map((label, i) => {
                      const d = i + 1;
                      return <button key={d} type="button" className={'wd-btn' + (days.includes(d) ? ' on' : '')} onClick={() => setDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d])}>{label}</button>;
                    })}
                  </div>
                </div>
                <div className="field">
                  <div className="g-actions">
                    {([['blue', 'Синий'], ['cyan', 'Циан'], ['green', 'Зелёный']] as [ColorTag, string][]).map(([v, l]) => (
                      <button key={v} type="button" className={'btn sm' + (colorTag === v ? ' primary' : '')} onClick={() => setColorTag(v)}>{l}</button>
                    ))}
                  </div>
                </div>
                <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>Изменение цели или дней недели пересчитает статистику прошлых дней.</p>
                {error && <div style={{ color: 'var(--err)', fontSize: 12, marginBottom: 10 }}>{error}</div>}
                <div className="g-actions">
                  <button type="submit" className="btn sm primary">Сохранить изменения</button>
                  <button type="button" className="btn sm" onClick={() => setEditingId(null)}>Отмена</button>
                </div>
              </form>
            )}
          </div>
        ))}
      </section>

      {archived.length > 0 && (
        <section className="card">
          <details>
            <summary className="card-h" style={{ cursor: 'pointer' }}>Архивированные цели <span className="mono">{archived.length}</span></summary>
            {archived.map((g) => (
              <div key={g.id} className="goal-row">
                <span className="muted">{g.title}</span>
                <button type="button" className="btn sm" aria-label={`Вернуть из архива ${g.title}`} onClick={() => store.restoreGoalDef(g.id)}>Вернуть из архива</button>
              </div>
            ))}
          </details>
        </section>
      )}
    </div>
  );
}
