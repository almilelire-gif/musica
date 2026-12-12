// Estado global mínimo de la interfaz.
import { useSyncExternalStore } from 'react';
import type { Track } from '../api/types';

interface UiState {
  playerOpen: boolean;
  playerTab: 'now' | 'queue';
  menuTrack: Track | null;
  /** Vídeo del mini-reproductor recogido (YouTube exige que se vea mientras suena, así que se pausa). */
  dockCollapsed: boolean;
  /** Hoja "Añadir a playlist": canciones a añadir (vacío = solo crear una playlist nueva). */
  picker: { tracks: Track[]; suggestedName?: string } | null;
  /** «Modo bolsillo»: pantalla negra, vídeo visible y toques bloqueados. */
  pocket: boolean;
}

let state: UiState = { playerOpen: false, playerTab: 'now', menuTrack: null, dockCollapsed: false, picker: null, pocket: false };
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
  setDockCollapsed: (v: boolean) => set({ dockCollapsed: v }),
  openPicker: (tracks: Track[], suggestedName?: string) => set({ picker: { tracks, suggestedName }, menuTrack: null }),
  closePicker: () => set({ picker: null }),
  openPocket: () => set({ pocket: true, menuTrack: null, picker: null }),
  closePocket: () => set({ pocket: false }),
  get: () => state,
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
