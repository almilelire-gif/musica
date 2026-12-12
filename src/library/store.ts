import { songKey } from '../api/dedupe';
// Biblioteca personal guardada en el propio dispositivo (localStorage).
// No hay cuentas de usuario: cada navegador tiene su biblioteca.

import { useSyncExternalStore } from 'react';
import type { Artist, Playlist, Track } from '../api/types';

const KEY = 'musica.library.v2';
const MAX_RECENTS = 50;

export interface LibraryData {
  likedTracks: Track[];
  savedPlaylists: Playlist[];
  followedArtists: Artist[];
  recents: Track[];
  /** Última vez que se refrescaron los datos de YouTube guardados (ms). */
  refreshedAt?: number;
}

const empty: LibraryData = { likedTracks: [], savedPlaylists: [], followedArtists: [], recents: [] };

function load(): LibraryData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty;
    const d = JSON.parse(raw);
    return {
      likedTracks: Array.isArray(d.likedTracks) ? d.likedTracks : [],
      savedPlaylists: Array.isArray(d.savedPlaylists) ? d.savedPlaylists : [],
      followedArtists: Array.isArray(d.followedArtists) ? d.followedArtists : [],
      recents: Array.isArray(d.recents) ? d.recents : [],
      refreshedAt: typeof d.refreshedAt === 'number' ? d.refreshedAt : Date.now(),
    };
  } catch {
    return empty;
  }
}

let data: LibraryData = typeof localStorage !== 'undefined' ? load() : empty;
const listeners = new Set<() => void>();

function set(next: LibraryData) {
  data = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* lleno o bloqueado (p. ej. navegación privada antigua) */
  }
  listeners.forEach((fn) => fn());
}

// Sincroniza si la app está abierta en varias pestañas.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      data = load();
      listeners.forEach((fn) => fn());
    }
  });
}

function toggleIn<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.filter((x) => x.id !== item.id) : [item, ...list];
}

export const library = {
  get: () => data,
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  toggleLike: (t: Track) => set({ ...data, likedTracks: toggleIn(data.likedTracks, t) }),
  toggleSavePlaylist: (p: Playlist) => set({ ...data, savedPlaylists: toggleIn(data.savedPlaylists, p) }),
  toggleFollow: (a: Artist) => set({ ...data, followedArtists: toggleIn(data.followedArtists, a) }),
  addRecent: (t: Track) =>
    // La misma canción en otra versión (letra, visualizer…) tampoco se repite en el historial.
    set({ ...data, recents: [t, ...data.recents.filter((x) => x.id !== t.id && songKey(x) !== songKey(t))].slice(0, MAX_RECENTS) }),
  clearRecents: () => set({ ...data, recents: [] }),
  /** Sustituye partes de la biblioteca (refresco de datos, importaciones…). */
  patch: (next: Partial<LibraryData>) => set({ ...data, ...next }),
  /** Borra toda la biblioteca de este dispositivo. */
  clearAll: () => set({ ...empty, refreshedAt: Date.now() }),
};

export function useLibrary(): LibraryData {
  return useSyncExternalStore(library.subscribe, library.get, library.get);
}

export function useIsLiked(id: string | undefined): boolean {
  const lib = useLibrary();
  return !!id && lib.likedTracks.some((t) => t.id === id);
}
