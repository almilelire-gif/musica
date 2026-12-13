// Portadas oficiales: para cada canción, la carátula de su disco (Cover Art Archive),
// en lugar de la miniatura del vídeo de YouTube.
//
// 1. Canciones de un disco del catálogo: ya se sabe cuál es (track.album).
// 2. Caché de este dispositivo.
// 3. Caché compartida en Supabase (lo que ya encontró cualquier usuario), si existe la tabla.
// 4. MusicBrainz (1 petición por segundo): por ISRC o por título y artista.
//
// Si no se encuentra el disco, o el disco no tiene portada, se ve la miniatura del vídeo.

import { useEffect, useSyncExternalStore } from 'react';
import type { Artwork, Track } from '../api/types';
import { catalog, coverOf } from './musicbrainz';
import { keysFor } from './resolve';
import { fetchCoverMap, saveCoverMap } from '../account/supabase';

const LOCAL_KEY = 'musica.covers.v1';
const LOCAL_MAX = 2000;
const DAY = 24 * 3600 * 1000;
/** Lo encontrado vale medio año; si no se encontró, se vuelve a probar a las 2 semanas. */
const HIT_TTL = 180 * DAY;
const MISS_TTL = 14 * DAY;
/** Como mucho tantas canciones esperando a MusicBrainz: las más recientes (las que se ven ahora). */
const QUEUE_MAX = 40;

interface Entry {
  /** Id del disco (release group) o '' si no tiene. */
  g: string;
  t: number;
}

const memory = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
let local: Record<string, Entry> | null = null;

function readLocal(): Record<string, Entry> {
  if (local) return local;
  try {
    local = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') ?? {};
  } catch {
    local = {};
  }
  return local!;
}

function writeLocal() {
  const c = readLocal();
  const keys = Object.keys(c);
  if (keys.length > LOCAL_MAX) {
    keys.sort((a, b) => c[b].t - c[a].t);
    for (const k of keys.slice(LOCAL_MAX)) delete c[k];
  }
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(c));
  } catch {
    /* sin espacio: se queda en memoria */
  }
}

const fresh = (e: Entry | undefined) => !!e && Date.now() - e.t < (e.g ? HIT_TTL : MISS_TTL);

function known(key: string): Entry | undefined {
  const m = memory.get(key);
  if (m) return m;
  const l = readLocal()[key];
  if (fresh(l)) {
    memory.set(key, l);
    return l;
  }
  return undefined;
}

function remember(keys: string[], g: string, t = Date.now()) {
  const c = readLocal();
  for (const k of keys) {
    memory.set(k, { g, t });
    c[k] = { g, t };
  }
  writeLocal();
  version++;
  for (const l of listeners) l();
}

/** Portada oficial ya conocida de una canción (sin preguntar a nadie). */
export function cachedCover(t: Track): Artwork | undefined {
  if (t.album?.id) return coverOf(t.album.id);
  for (const k of keysFor(t)) {
    const e = known(k);
    if (e) return e.g ? coverOf(e.g) : undefined;
  }
  return undefined;
}

/** ¿Ya se sabe algo (que tiene portada o que no) de esta canción? */
function settled(t: Track): boolean {
  return !!t.album?.id || keysFor(t).some((k) => known(k));
}

export function subscribeCovers(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---------------- Cola: primero la caché compartida, luego MusicBrainz ----------------

const waiting = new Map<string, Track>(); // por la primera clave; las más recientes al final
let batchTimer: ReturnType<typeof setTimeout> | null = null;
let sharedOff = false;
const queue: Track[] = [];
let working = false;

/** Pide la portada de una canción, si no se sabe aún. */
export function requestCover(t: Track) {
  if (settled(t)) return;
  const keys = keysFor(t);
  if (!keys.length) return;
  waiting.delete(keys[0]);
  waiting.set(keys[0], t);
  if (!batchTimer) batchTimer = setTimeout(flush, 250);
}

async function flush() {
  batchTimer = null;
  const tracks = [...waiting.values()];
  waiting.clear();
  const pending = tracks.filter((t) => !settled(t));
  if (!pending.length) return;
  if (!sharedOff) {
    try {
      const rows = await fetchCoverMap([...new Set(pending.flatMap(keysFor))].slice(0, 120));
      for (const r of rows) remember([r.key], r.release_group, Date.parse(r.updated_at) || Date.now());
    } catch {
      sharedOff = true; // sin la tabla (o sin conexión): solo este dispositivo
    }
  }
  for (const t of pending) {
    if (settled(t)) continue;
    const i = queue.findIndex((q) => q.id === t.id);
    if (i >= 0) queue.splice(i, 1);
    queue.push(t);
  }
  if (queue.length > QUEUE_MAX) queue.splice(0, queue.length - QUEUE_MAX);
  void work();
}

async function work() {
  if (working) return;
  working = true;
  try {
    while (queue.length) {
      const t = queue.pop()!; // la más reciente primero: es la que se está viendo
      if (settled(t)) continue;
      let g: string | null;
      try {
        g = await catalog.coverGroup(t);
      } catch {
        continue; // catálogo ocupado o sin conexión: se probará otro día
      }
      const keys = keysFor(t);
      remember(keys, g ?? '');
      void saveCoverMap(keys, g ?? '').catch(() => undefined);
    }
  } finally {
    working = false;
  }
}

/** Solo para las pruebas. */
export function _resetCovers() {
  memory.clear();
  local = null;
  waiting.clear();
  queue.length = 0;
  sharedOff = false;
}

// ---------------- React ----------------

/** Portada oficial de una canción: la pide si hace falta y se actualiza cuando llega. */
export function useCover(t: Track | undefined): Artwork | undefined {
  useSyncExternalStore(subscribeCovers, () => version, () => version);
  const cover = t ? cachedCover(t) : undefined;
  const key = t ? `${t.id}|${t.title}|${t.artist.name}` : '';
  useEffect(() => {
    if (t && !cover) requestCover(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return cover;
}
