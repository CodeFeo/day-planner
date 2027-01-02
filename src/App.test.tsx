import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { createPlannerStore, PlannerStore } from './state/store';
import { createLocalStore } from './storage/localStore';
import { createClock } from './domain/clock';
import { SyncEngine } from './sync/syncEngine';

function makeAppTestStore(): PlannerStore {
  window.localStorage.clear();
  const idle = { state: 'idle' as const, message: '', lastSyncedAt: null, pending: false };
  const fakeSync: SyncEngine = {
    getStatus: () => idle, getWorkoutFacts: () => null, getGarminFacts: () => null, subscribe: () => () => {},
    syncNow: async () => {}, notifyLocalChange: () => {}, resolveInitialChoice: async () => {},
    forceUploadLocal: async () => {}, refreshWorkoutFacts: async () => {}, refreshGarminFacts: async () => {}, start: () => () => {}
  };
  const localStore = createLocalStore(window.localStorage);
  return createPlannerStore({ localStore, clock: createClock(), syncEngine: fakeSync, storage: window.localStorage });
}

describe('App shell', () => {
  it('рендерит бренд ДЕНЬ, переключает все 4 раздела и возвращается на День', async () => {
    const user = userEvent.setup();
    render(<App store={makeAppTestStore()} />);
    expect(screen.getByText('ДЕНЬ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'День' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Неделя' }));
    expect(screen.getByText('Дни недели')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Цели' }));
    expect(screen.getByRole('button', { name: '+ Новая цель' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    expect(screen.getByLabelText('Client ID Яндекса')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Вкладка День' }));
    expect(screen.getByLabelText('Новая задача')).toBeInTheDocument();
  });
});
