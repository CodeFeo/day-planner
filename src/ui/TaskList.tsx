import { useState, FormEvent } from 'react';
import { usePlanner } from '../state/context';
import { visibleTasks } from '../domain/dayLogic';

export function TaskList() {
  const { state, store } = usePlanner();
  const tasks = visibleTasks(state.data.tasks, state.selectedDate);
  const doneCount = tasks.filter((t) => t.done).length;
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('');

  function add(e: FormEvent) {
    e.preventDefault();
    if (store.addTask(title, time)) { setTitle(''); setTime(''); }
  }

  return (
    <section className="card" aria-label="Задачи на день">
      <div className="card-h">Задачи на день <span className="mono">{doneCount} / {tasks.length}</span></div>
      {tasks.map((t) => (
        <div
          key={t.id}
          className={'task' + (t.done ? ' done' : '')}
          onClick={(e) => {
            const el = e.target as HTMLElement | null;
            if (el && el.closest('button, input, form')) return;
            store.toggleTask(t.id);
          }}
        >
          <button type="button" className="cb" aria-label={`Задача ${t.title}`} aria-pressed={t.done} onClick={() => store.toggleTask(t.id)}>
            {t.done ? '✓' : ''}
          </button>
          {editingId === t.id ? (
            <form
              className="form-row" style={{ flex: 1, flexWrap: 'wrap' }}
              onSubmit={(e) => { e.preventDefault(); store.editTask(t.id, editTitle, editTime); if (editTitle.trim()) setEditingId(null); }}
            >
              <input aria-label="Название задачи" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} style={{ flex: 2 }} />
              <input aria-label="Метка времени задачи" value={editTime} onChange={(e) => setEditTime(e.target.value)} />
              <button type="submit" className="btn sm primary fit">Сохранить</button>
              <button type="button" className="btn sm fit" onClick={() => setEditingId(null)}>Отмена</button>
            </form>
          ) : (
            <>
              <span className="t-name" style={{ cursor: 'pointer' }}>{t.title}</span>
              {t.timeLabel ? <span className="t-tag">{t.timeLabel}</span> : null}
              <div className="inline-actions">
                <button type="button" className="btn sm fit" aria-label={`Изменить ${t.title}`} onClick={() => { setEditingId(t.id); setEditTitle(t.title); setEditTime(t.timeLabel); }}>✎</button>
                <button type="button" className="btn sm fit" aria-label={`Удалить ${t.title}`} onClick={() => store.deleteTask(t.id)}>✕</button>
              </div>
            </>
          )}
        </div>
      ))}
      <div className="add-row">
        <form className="form-row" onSubmit={add}>
          <input aria-label="Новая задача" placeholder="Название задачи" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 2 }} />
          <input aria-label="Время задачи" placeholder="Время (необяз.)" value={time} onChange={(e) => setTime(e.target.value)} />
          <button type="submit" className="btn primary sm fit">Добавить</button>
        </form>
      </div>
    </section>
  );
}
