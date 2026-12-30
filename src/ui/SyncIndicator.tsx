import { usePlanner } from '../state/context';

export function SyncIndicator() {
  const { state, store } = usePlanner();
  const s = state.sync;
  const cls = s.state === 'synced' ? 'pill ok' : (s.state === 'error' || s.state === 'reauth' || s.state === 'needsChoice') ? 'pill err' : 'pill warn';
  const label =
    s.state === 'synced' ? 'Я.Диск · синхронизировано' :
    s.state === 'syncing' ? 'Синхр.…' :
    s.state === 'pending' ? 'Изменения на устройстве' :
    s.state === 'offline' ? 'Офлайн' :
    s.state === 'reauth' ? 'Войти в Диск заново' :
    s.state === 'error' ? 'Ошибка синхр.' :
    s.state === 'needsChoice' ? 'Нужен выбор' : 'Не подключено';
  return (
    <button type="button" className={cls} title={s.message} onClick={() => { void store.syncNow(); }}>
      <i />{label}
    </button>
  );
}
