import { useSyncExternalStore } from 'react';

export interface EngineStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  message: string;
  progress: number; // 0..1
}

type Listener = () => void;

function createStore(initial: EngineStatus) {
  let value = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => value,
    set: (v: Partial<EngineStatus>) => {
      value = { ...value, ...v };
      listeners.forEach((l) => l());
    },
    subscribe: (l: Listener) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export const sqlStatus = createStore({ state: 'idle', message: 'SQL engine not started', progress: 0 });
export const pyStatus = createStore({ state: 'idle', message: 'Python engine not started', progress: 0 });

export function useEngineStatus(store: typeof sqlStatus): EngineStatus {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
