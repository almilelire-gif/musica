// Estado global mínimo de la interfaz: reproductor a pantalla completa y menú de acciones.
import { useSyncExternalStore } from 'react';
import type { Track } from '../api/types';

interface UiState {
  playerOpen: boolean;
  playerTab: 'now' | 'queue';
  menuTrack: Track | null;
}

let state: UiState = { playerOpen: false, playerTab: 'now', menuTrack: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<UiState>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

export const ui = {
  openPlayer: (tab: UiState['playerTab'] = 'now') => set({ playerOpen: true, playerTab: tab }),
  closePlayer: () => set({ playerOpen: false }),
  setPlayerTab: (tab: UiState['playerTab']) => set({ playerTab: tab }),
  openTrackMenu: (t: Track) => set({ menuTrack: t }),
  closeTrackMenu: () => set({ menuTrack: null }),
};

export function useUi(): UiState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
    () => state,
  );
}
