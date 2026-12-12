// Estadísticas de escucha, solo en este dispositivo: para «Tu mes en Mile».
// Una canción cuenta como escuchada a partir de 30 s (o de la mitad si es más corta).
// Los minutos se suman con el tiempo real que ha sonado.
import { useSyncExternalStore } from 'react';
import type { Track } from '../api/types';

const KEY = 'musica.stats.v1';
const MAX_TRACKS_PER_MONTH = 300;

export interface MonthStats {
  /** Segundos escuchados. */
  seconds: number;
  plays: number;
  tracks: Record<string, { track: Track; plays: number }>;
  artists: Record<string, { name: string; id: string; plays: number }>;
}

type StatsData = Record<string, MonthStats>;

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

function read(): StatsData {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

let data: StatsData = typeof localStorage !== 'undefined' ? read() : {};
const listeners = new Set<() => void>();
let dirty = false;

function save() {
  dirty = false;
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* ignorar */
  }
}

function month(key = monthKey()): MonthStats {
  return (data[key] ??= { seconds: 0, plays: 0, tracks: {}, artists: {} });
}

const slim = (t: Track): Track => ({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, duration: t.duration, permalink: t.permalink, channel: t.channel });

export const stats = {
  /** Cuenta una escucha de `t` en el mes actual. */
  addPlay(t: Track, when = new Date()) {
    const m = month(monthKey(when));
    m.plays++;
    const tr = (m.tracks[t.id] ??= { track: slim(t), plays: 0 });
    tr.plays++;
    const ak = t.artist.name.toLowerCase();
    const ar = (m.artists[ak] ??= { name: t.artist.name, id: t.artist.id, plays: 0 });
    ar.plays++;
    const ids = Object.keys(m.tracks);
    if (ids.length > MAX_TRACKS_PER_MONTH) {
      // Quita las que menos han sonado para no llenar el almacenamiento.
      ids.sort((a, b) => m.tracks[a].plays - m.tracks[b].plays).slice(0, ids.length - MAX_TRACKS_PER_MONTH).forEach((id) => delete m.tracks[id]);
    }
    data = { ...data };
    save();
    listeners.forEach((fn) => fn());
  },
  addSeconds(s: number, when = new Date()) {
    month(monthKey(when)).seconds += s;
    dirty = true;
  },
  flush() {
    if (dirty) save();
  },
  clear() {
    data = {};
    save();
    listeners.forEach((fn) => fn());
  },
  get: () => data,
  /** Une con otras estadísticas (sincronización): de cada mes se queda la versión con más escuchas. */
  mergeFrom(inc: unknown) {
    if (!inc || typeof inc !== 'object') return;
    let changed = false;
    const next = { ...data };
    for (const [k, m] of Object.entries(inc as StatsData)) {
      if (!/^\d{4}-\d{2}$/.test(k) || !m || typeof m.plays !== 'number' || typeof m.tracks !== 'object') continue;
      if (!next[k] || m.plays > next[k].plays) {
        next[k] = m;
        changed = true;
      }
    }
    if (changed) {
      data = next;
      save();
      listeners.forEach((fn) => fn());
    }
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  /** Añade los meses de una copia que aquí no existan. */
  importMonths(inc: unknown) {
    if (!inc || typeof inc !== 'object') return;
    let changed = false;
    for (const [k, m] of Object.entries(inc as StatsData)) {
      if (!/^\d{4}-\d{2}$/.test(k) || data[k] || !m || typeof m.plays !== 'number' || typeof m.tracks !== 'object') continue;
      data = { ...data, [k]: m };
      changed = true;
    }
    if (changed) {
      save();
      listeners.forEach((fn) => fn());
    }
  },
};

export function useStats(): StatsData {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => data,
    () => data,
  );
}

export interface Summary {
  key: string;
  minutes: number;
  plays: number;
  songs: number;
  topTracks: { track: Track; plays: number }[];
  topArtists: { name: string; id: string; plays: number }[];
}

/** Resumen de uno o varios meses (p. ej. todo un año). */
export function summarize(all: StatsData, keys: string[]): Summary {
  const tracks = new Map<string, { track: Track; plays: number }>();
  const artists = new Map<string, { name: string; id: string; plays: number }>();
  let seconds = 0;
  let plays = 0;
  for (const k of keys) {
    const m = all[k];
    if (!m) continue;
    seconds += m.seconds;
    plays += m.plays;
    for (const [id, v] of Object.entries(m.tracks)) {
      const cur = tracks.get(id);
      tracks.set(id, { track: v.track, plays: (cur?.plays ?? 0) + v.plays });
    }
    for (const [ak, v] of Object.entries(m.artists)) {
      const cur = artists.get(ak);
      artists.set(ak, { ...v, plays: (cur?.plays ?? 0) + v.plays });
    }
  }
  const sort = <T extends { plays: number }>(l: T[]) => l.sort((a, b) => b.plays - a.plays);
  return {
    key: keys.join(','),
    minutes: Math.round(seconds / 60),
    plays,
    songs: tracks.size,
    topTracks: sort([...tracks.values()]).slice(0, 10),
    topArtists: sort([...artists.values()]).slice(0, 5),
  };
}

/**
 * Engancha las estadísticas al reproductor: cuenta una escucha al pasar de 30 s
 * y suma el tiempo que va sonando.
 */
export function trackListening(p: {
  subscribeProgress(fn: () => void): () => void;
  getProgress(): { position: number; duration: number };
  getState(): { queue: Track[]; index: number; status: string };
}) {
  let counted: string | null = null;
  let lastId: string | null = null;
  let lastPos = 0;
  p.subscribeProgress(() => {
    const st = p.getState();
    const t = st.queue[st.index];
    if (!t) return;
    const { position, duration } = p.getProgress();
    if (t.id !== lastId) {
      lastId = t.id;
      lastPos = position;
      counted = null;
    }
    const delta = position - lastPos;
    lastPos = position;
    if (st.status === 'playing' && delta > 0 && delta < 3) stats.addSeconds(delta);
    if (counted !== t.id && st.status === 'playing' && position >= Math.min(30, (duration || t.duration || 60) / 2)) {
      counted = t.id;
      stats.addPlay(t);
    }
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => stats.flush());
    setInterval(() => stats.flush(), 30_000);
  }
}
