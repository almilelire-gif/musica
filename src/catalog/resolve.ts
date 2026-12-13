// Canción del catálogo → vídeo de YouTube con el que suena.
//
// 1. Caché de este dispositivo.
// 2. Caché compartida en Supabase (lo que ya encontró cualquier usuario).
// 3. Búsqueda en YouTube (101 unidades de cupo): se elige el vídeo oficial y se guarda en las dos cachés.
//
// Normas de la API de YouTube: lo guardado se vuelve a comprobar a los 30 días (1 unidad).

import { compact, primaryArtist } from '../api/dedupe';
import { playableId, type Track } from '../api/types';
import { ApiError, coreTitle, hasApiKey, youtube } from '../api/youtube';
import { fetchVideoMap, saveVideoMap } from '../account/supabase';
import { ResolveError } from '../player/engine';

const LOCAL_KEY = 'musica.videomap.v1';
const LOCAL_MAX = 3000;
const FRESH = 30 * 24 * 3600 * 1000;
/** Si no se encontró vídeo, no se vuelve a buscar en una semana (ahorra cupo). */
const MISS_TTL = 7 * 24 * 3600 * 1000;

interface Entry {
  /** Id del vídeo, o '' si no se encontró. */
  v: string;
  /** Cuándo se encontró o comprobó (ms). */
  t: number;
}

/** Claves de una canción: su ISRC (si lo tiene) y "artista|título" normalizados. */
export function keysFor(t: Pick<Track, 'title' | 'artist' | 'isrc'>): string[] {
  const keys: string[] = [];
  if (t.isrc) keys.push(`isrc:${t.isrc.toUpperCase()}`);
  const a = compact(primaryArtist(t.artist.name));
  const ti = compact(coreTitle(t.title));
  if (a && ti) keys.push(`t:${a}|${ti}`);
  return keys;
}

function readLocal(): Record<string, Entry> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function writeLocal(keys: string[], v: string, t = Date.now()) {
  try {
    const map = readLocal();
    for (const k of keys) map[k] = { v, t };
    const all = Object.keys(map);
    if (all.length > LOCAL_MAX) {
      all.sort((a, b) => map[a].t - map[b].t);
      for (const k of all.slice(0, all.length - LOCAL_MAX)) delete map[k];
    }
    localStorage.setItem(LOCAL_KEY, JSON.stringify(map));
  } catch {
    /* sin espacio: da igual, se volverá a buscar */
  }
}

/** Vídeo ya conocido de una canción (sin pedir nada a nadie). */
export function cachedVideo(t: Track): string | undefined {
  const own = playableId(t);
  if (own) return own;
  const map = readLocal();
  for (const k of keysFor(t)) if (map[k]?.v) return map[k].v;
  return undefined;
}

function patchFor(track: Track, video?: Track): Partial<Track> {
  const id = video?.id;
  const patch: Partial<Track> = {};
  if (id) patch.permalink = `https://www.youtube.com/watch?v=${id}`;
  if (video) {
    patch.channel = video.channel;
    // La portada oficial del disco se queda; si no hay, la miniatura del vídeo.
    if (!track.artwork.small && !track.artwork.medium) patch.artwork = video.artwork;
    if (!track.duration) patch.duration = video.duration;
  }
  return patch;
}

const shareRemote = (keys: string[], v: string) => saveVideoMap(keys, v).catch(() => undefined);

export async function resolveVideo(track: Track): Promise<{ videoId: string; patch?: Partial<Track> } | null> {
  const own = playableId(track);
  if (own) return { videoId: own };
  const keys = keysFor(track);
  if (!keys.length) return null;

  // 1. Este dispositivo.
  const local = readLocal();
  let entry: Entry | undefined = keys.map((k) => local[k]).find((e) => e && (e.v || Date.now() - e.t < MISS_TTL));
  if (entry && !entry.v) return null;

  // 2. Lo que ya encontró otro usuario.
  if (!entry) {
    const rows = await fetchVideoMap(keys).catch(() => []);
    const row = rows.find((r) => r.video_id);
    if (row) {
      entry = { v: row.video_id, t: Date.parse(row.updated_at) || 0 };
      writeLocal(keys, entry.v, entry.t);
    }
  }

  if (entry?.v) {
    if (Date.now() - entry.t < FRESH) return { videoId: entry.v, patch: { permalink: `https://www.youtube.com/watch?v=${entry.v}` } };
    // Más de 30 días: se comprueba que sigue disponible (1 unidad).
    const video = hasApiKey ? await youtube.checkVideo(entry.v).catch(() => undefined) : undefined;
    if (video === undefined) return { videoId: entry.v, patch: { permalink: `https://www.youtube.com/watch?v=${entry.v}` } };
    if (video) {
      writeLocal(keys, entry.v);
      void shareRemote(keys, entry.v);
      return { videoId: entry.v, patch: patchFor(track, video) };
    }
    // Ya no está: se busca otro.
  }

  // 3. Búsqueda en YouTube.
  if (!hasApiKey) return null;
  let video: Track | null;
  try {
    video = await youtube.findVideo(track.artist.name, track.title, track.duration);
  } catch (e) {
    if (e instanceof ApiError && e.reason === 'quota') throw new ResolveError(e.message);
    throw e;
  }
  if (!video) {
    writeLocal(keys, '');
    return null;
  }
  writeLocal(keys, video.id);
  void shareRemote(keys, video.id);
  return { videoId: video.id, patch: patchFor(track, video) };
}
