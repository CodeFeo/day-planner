import { usePlanner, PlannerProvider } from './state/context';
import { PlannerStore } from './state/store';
import { SyncIndicator } from './ui/SyncIndicator';
import { DayView, ToastHost } from './ui/DayView';
import { WeekView } from './ui/WeekView';
import { GoalsView } from './ui/GoalsView';
import { SettingsView } from './ui/SettingsView';
import { InitialChoiceModal } from './ui/InitialChoiceModal';

const TABS = [
  { key: 'day', label: 'День' },
  { key: 'week', label: 'Неделя' },
  { key: 'goals', label: 'Цели' },
  { key: 'settings', label: 'Настройки' }
] as const;

function AppShell() {
  const { state, store } = usePlanner();
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark" />ДЕНЬ<small>DAY.OS / 1.0</small></div>
        <div className="top-right">
          <SyncIndicator />
          <button type="button" className="btn sm" aria-label="Открыть настройки" onClick={() => store.setScreen('settings')}>⚙</button>
        </div>
      </header>
      <nav className="top-tabs" aria-label="Разделы">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-label={t.label}
            className={state.screen === t.key ? 'active' : ''}
            aria-current={state.screen === t.key ? 'page' : undefined}
            onClick={() => store.setScreen(t.key)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {state.screen === 'day' && <DayView />}
      {state.screen === 'week' && <WeekView />}
      {state.screen === 'goals' && <GoalsView />}
      {state.screen === 'settings' && <SettingsView />}

      <nav className="bottom-nav" aria-label="Мобильная навигация">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-label={`Вкладка ${t.label}`}
            className={'bn-item' + (state.screen === t.key ? ' active' : '')}
            onClick={() => store.setScreen(t.key)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}

export default function App({ store }: { store: PlannerStore }) {
  return (
    <PlannerProvider store={store}>
      <AppShell />
      <InitialChoiceModal />
      <ToastHost />
    </PlannerProvider>
  );
}
