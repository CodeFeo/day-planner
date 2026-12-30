import React, { createContext, useContext, useEffect, useSyncExternalStore, ReactNode } from 'react';
import { PlannerStore, PlannerUIState } from './store';

const Ctx = createContext<PlannerStore | null>(null);

export function PlannerProvider({ store, children }: { store: PlannerStore; children: ReactNode }) {
  useEffect(() => store.start(), [store]);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function usePlanner(): { state: PlannerUIState; store: PlannerStore } {
  const store = useContext(Ctx);
  if (!store) throw new Error('usePlanner должен вызываться внутри PlannerProvider');
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return { state, store };
}
