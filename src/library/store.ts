import { songKey } from '../api/dedupe';
// Biblioteca personal guardada en el propio dispositivo (localStorage).
// No hay cuentas de usuario: cada navegador tiene su biblioteca.

import { useSyncExternalStore } from 'react';
import type { Artist, Playlist, Track } from '../api/types';

const KEY = 'musica.library.v2';
const MAX_RECENTS = 50;

/** Playlist creada por el usuario (se guarda en el dispositivo). */
export interface UserPlaylist {
  id: string;
  name: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
  /** De dónde se importó (para enseñarlo con su logotipo). */
  from?: 'spotify';
}

export interface LibraryData {
  likedTracks: Track[];
  /** Playlists propias, la más reciente primero. */
  playlists: UserPlaylist[];
  savedPlaylists: Playlist[];
  followedArtists: Artist[];
  recents: Track[];
  /** Última vez que se refrescaron los datos de YouTube guardados (ms). */
  refreshedAt?: number;
}

const empty: LibraryData = { likedTracks: [], playlists: [], savedPlaylists: [], followedArtists: [], recents: [] };

const isTrack = (t: Track) => !!t && typeof t.id === 'string' && typeof t.title === 'string' && !!t.artist && typeof t.artist.name === 'string';
const isItem = (x: { id?: unknown }) => !!x && typeof x.id === 'string';
const arr = <T,>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter(ok) : []);

/** Valida datos guardados o importados; descarta lo que no tenga la forma esperada. */
export function parseLibrary(d: unknown): LibraryData {
  if (!d || typeof d !== 'object') return empty;
  const o = d as Record<string, unknown>;
  return {
    likedTracks: arr<Track>(o.likedTracks, isTrack),
    playlists: arr<UserPlaylist>(o.playlists, (p) => isItem(p) && typeof p.name === 'string' && Array.isArray(p.tracks)).map((p) => ({ ...p, tracks: p.tracks.filter(isTrack) })),
    savedPlaylists: arr<Playlist>(o.savedPlaylists, isItem),
    followedArtists: arr<Artist>(o.followedArtists, isItem),
    recents: arr<Track>(o.recents, isTrack),
    refreshedAt: typeof o.refreshedAt === 'number' ? o.refreshedAt : Date.now(),
  };
}

/** Une una copia importada con lo que ya hay, sin duplicar (lo actual va primero). */
export function mergeLibrary(cur: LibraryData, inc: LibraryData): LibraryData {
  const union = <T extends { id: string }>(a: T[], b: T[]) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
  return {
    likedTracks: union(cur.likedTracks, inc.likedTracks),
    playlists: union(cur.playlists, inc.playlists),
    savedPlaylists: union(cur.savedPlaylists, inc.savedPlaylists),
    followedArtists: union(cur.followedArtists, inc.followedArtists),
    recents: union(cur.recents, inc.recents).slice(0, 100),
    refreshedAt: Math.min(cur.refreshedAt ?? Date.now(), inc.refreshedAt ?? Date.now()),
  };
}

function load(): LibraryData {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseLibrary(JSON.parse(raw)) : empty;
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

function updatePlaylist(id: string, fn: (p: UserPlaylist) => UserPlaylist) {
  set({ ...data, playlists: data.playlists.map((p) => (p.id === id ? { ...fn(p), updatedAt: Date.now() } : p)) });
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
  // ---- Playlists propias ----
  createPlaylist: (name: string, tracks: Track[] = [], from?: UserPlaylist['from']): string => {
    const id = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const now = Date.now();
    const seen = new Set<string>();
    const unique = tracks.filter((t) => !seen.has(t.id) && !!seen.add(t.id));
    const pl: UserPlaylist = { id, name: name.trim() || 'Mi playlist', tracks: unique, createdAt: now, updatedAt: now };
    if (from) pl.from = from;
    set({ ...data, playlists: [pl, ...data.playlists] });
    return id;
  },
  renamePlaylist: (id: string, name: string) => updatePlaylist(id, (p) => ({ ...p, name: name.trim() || p.name })),
  deletePlaylist: (id: string) => set({ ...data, playlists: data.playlists.filter((p) => p.id !== id) }),
  /** Añade canciones al final; las que ya estaban no se repiten. Devuelve cuántas se añadieron. */
  addToPlaylist: (id: string, tracks: Track[]): number => {
    let added = 0;
    updatePlaylist(id, (p) => {
      const have = new Set(p.tracks.map((t) => t.id));
      const fresh = tracks.filter((t) => !have.has(t.id) && have.add(t.id));
      added = fresh.length;
      return { ...p, tracks: [...p.tracks, ...fresh] };
    });
    return added;
  },
  removeFromPlaylist: (id: string, index: number) => updatePlaylist(id, (p) => ({ ...p, tracks: p.tracks.filter((_, i) => i !== index) })),
  movePlaylistTrack: (id: string, from: number, to: number) =>
    updatePlaylist(id, (p) => {
      if (to < 0 || to >= p.tracks.length || from === to) return p;
      const tracks = p.tracks.slice();
      const [t] = tracks.splice(from, 1);
      tracks.splice(to, 0, t);
      return { ...p, tracks };
    }),
  /** Sustituye partes de la biblioteca (refresco de datos, importaciones…). */
  patch: (next: Partial<LibraryData>) => set({ ...data, ...next }),
  /** Borra toda la biblioteca de este dispositivo. */
  clearAll: () => set({ ...empty, refreshedAt: Date.now() }),
  /** Sustituye toda la biblioteca (sincronización con la cuenta). */
  replace: (next: LibraryData) => set({ ...next, refreshedAt: data.refreshedAt }),
  /** Copia de seguridad: todo lo de la biblioteca en un objeto serializable. */
  exportData: () => ({ app: 'mile', version: 1, exportedAt: new Date().toISOString(), library: data }),
  /** Importa una copia; devuelve cuántas cosas nuevas se añadieron. */
  importData: (json: unknown): number => {
    const o = json as { app?: string; library?: unknown };
    if (!o || (o.app !== 'mile' && o.app !== 'musica') || !o.library) throw new Error('Este archivo no es una copia de Mile.');
    const inc = parseLibrary(o.library);
    const before = data.likedTracks.length + data.playlists.length + data.savedPlaylists.length + data.followedArtists.length;
    set(mergeLibrary(data, inc));
    return data.likedTracks.length + data.playlists.length + data.savedPlaylists.length + data.followedArtists.length - before;
  },
};

export function useLibrary(): LibraryData {
  return useSyncExternalStore(library.subscribe, library.get, library.get);
}

export function useIsLiked(id: string | undefined): boolean {
  const lib = useLibrary();
  return !!id && lib.likedTracks.some((t) => t.id === id);
}

export function useUserPlaylist(id: string | undefined): UserPlaylist | undefined {
  const lib = useLibrary();
  return lib.playlists.find((p) => p.id === id);
}
