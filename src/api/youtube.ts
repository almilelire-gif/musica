// Adaptador para la API de datos de YouTube (v3) — solo API oficial.
//
// Cupo gratuito: 10.000 unidades/día por proyecto, compartidas por TODOS los usuarios de la web.
//   - Búsqueda (search.list): 100 unidades  → ~100 búsquedas al día en total. Se cachean 24 h.
//   - Listas, vídeos, canales, "lo más visto": 1 unidad. Se usan para todo lo demás.
// El cupo se renueva a medianoche de California (09:00 en España peninsular).
//
// La clave se inyecta al compilar (VITE_YOUTUBE_API_KEY). Viaja dentro de la web, así que DEBE
// estar restringida en Google Cloud a este dominio y solo a la YouTube Data API v3.

import { compact, dedupeArtists, dedupeTracks, primaryArtist, splitArtists } from './dedupe';
import type { Artist, Artwork, Playlist, Track } from './types';

const API = 'https://www.googleapis.com/youtube/v3';
const KEY = (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim() || '';

export const hasApiKey = KEY.length > 0;

type Json = Record<string, any>;

export class ApiError extends Error {
  status: number;
  reason?: string;
  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

function friendlyError(status: number, body: Json | null): ApiError {
  const err = body?.error;
  const reason: string | undefined = err?.errors?.[0]?.reason ?? err?.details?.find?.((d: Json) => d.reason)?.reason;
  const msg: string = err?.message ?? '';
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded') {
    return new ApiError('Se ha agotado el cupo diario gratuito de YouTube. Se renueva cada día a las 9:00 (hora de España). Lo ya visto y tu biblioteca siguen funcionando.', status, 'quota');
  }
  if (reason === 'API_KEY_HTTP_REFERRER_BLOCKED' || /referer/i.test(msg)) {
    return new ApiError('La clave de YouTube no permite peticiones desde esta dirección. Revisa las restricciones de la clave en Google Cloud.', status, 'referer');
  }
  if (reason === 'keyInvalid' || reason === 'API_KEY_INVALID' || /API key not valid/i.test(msg)) {
    return new ApiError('La clave de la API de YouTube no es válida.', status, 'key');
  }
  if (reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED') {
    return new ApiError('La YouTube Data API v3 no está activada en el proyecto de Google Cloud.', status, 'disabled');
  }
  if (status === 404 || reason === 'playlistNotFound' || reason === 'channelNotFound') {
    return new ApiError('No encontrado.', 404, reason);
  }
  return new ApiError(`Error de YouTube (${status}).`, status, reason);
}

async function get<T = Json>(path: string, params: Record<string, string | number | boolean | undefined>, signal?: AbortSignal): Promise<T> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }
  if (KEY) url.searchParams.set('key', KEY);
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Sin conexión con YouTube.', 0);
  }
  if (!res.ok) {
    let body: Json | null = null;
    try {
      body = await res.json();
    } catch {
      /* sin cuerpo */
    }
    throw friendlyError(res.status, body);
  }
  return (await res.json()) as T;
}

// ---------------- Utilidades de conversión ----------------

/** "PT1H2M3S" → 3723 */
export function parseDuration(iso: string | undefined): number {
  if (!iso) return 0;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return 0;
  const [, d, h, min, s] = m.map((x) => (x ? Number(x) : 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>', '&apos;': "'" };
export function decodeEntities(s: string): string {
  return s.replace(/&(amp|quot|#39|lt|gt|apos);/g, (e) => ENTITIES[e] ?? e);
}

/** Palabras que delatan "ruido" en un título de vídeo musical. */
const NOISE = /(official|oficial|video|vídeo|videoclip|audio|lyrics?|letra|visuali[sz]er|visualizador|4k|\bhd\b|\bhq\b|\bmv\b|en vivo|live session)/i;

/** Quita " - Topic", "VEVO", "Official" del nombre de un canal. */
export function cleanChannelName(name: string): string {
  return name
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*-\s*Tema$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s+Official$/i, '')
    .trim();
}

/**
 * Separa artista y canción a partir del título del vídeo.
 * "Bad Bunny - DtMF (Video Oficial)" → { artist: "Bad Bunny", title: "DtMF" }
 */
export function cleanTitle(rawTitle: string, channelTitle: string): { title: string; artist: string } {
  let title = decodeEntities(rawTitle).trim();
  // Grupos entre paréntesis/corchetes con palabras de ruido: "(Official Video)", "[Letra]"...
  title = title.replace(/\s*[([【]([^)\]】]*)[)\]】]/g, (whole, inner: string) => (NOISE.test(inner) && !/feat|ft\.|remix|prod/i.test(inner) ? '' : whole));
  // Ruido suelto al final: "| Video Oficial", "- Official Music Video"
  title = title.replace(/\s*[|｜]\s*[^|｜]*$/u, (seg) => (NOISE.test(seg) ? '' : seg));
  title = title.replace(/\s+-\s+(official|video oficial|lyric video|audio oficial|official audio)[^-]*$/i, '');
  title = title.replace(/\s{2,}/g, ' ').replace(/[\s\-–—|｜]+$/u, '').trim();

  const channel = cleanChannelName(decodeEntities(channelTitle));
  const isTopic = /\s-\s(Topic|Tema)$/i.test(channelTitle);
  let artist = channel;
  if (!isTopic) {
    const parts = title.split(/\s+[-–—]\s+/);
    if (parts.length >= 2 && parts[0].length > 0 && parts[0].length <= 80) {
      artist = parts[0].trim();
      title = parts.slice(1).join(' - ').trim() || title;
      // "Canción - Artista": si el canal es uno de los artistas de la segunda parte, están al revés.
      const ch = compact(channel);
      const inPart = (part: string) => splitArtists(part).some((a) => { const k = compact(a); return k.length > 1 && (ch === k || ch.startsWith(k)); });
      // Sin pistas del canal: "Diles - Bad Bunny, Ozuna, Farruko" (varios artistas solo en la segunda parte).
      const many = (part: string) => /,|&|\sx\s/i.test(part);
      const swap = ch && !inPart(parts[0]) && inPart(parts[1]);
      const swapByList = !inPart(parts[0]) && !many(parts[0]) && many(parts[1]) && !/\b(feat|ft)\b/i.test(parts[1]);
      if (parts.length === 2 && (swap || swapByList)) {
        artist = parts[1].trim();
        title = parts[0].trim();
      }
    }
  }
  // "Canción | Álbum" o "Artista | Canción | Álbum": nos quedamos con la canción.
  const segs = title.split(/\s*[|｜]\s*/u).filter(Boolean);
  if (segs.length >= 2) {
    const first = norm(segs[0]);
    const ch = norm(channel);
    if (ch && (first === ch || first.startsWith(ch + ' '))) {
      if (artist === channel) artist = segs[0];
      title = segs[1];
    } else {
      title = segs[0];
    }
  }
  artist = artist.replace(/^[^\p{L}\p{N}]+/u, '').trim() || channel;
  // "Hades66 , @HanzelLaH" → "Hades66, HanzelLaH" (menciones de Instagram en el título).
  artist = artist.replace(/\s+,/g, ',').replace(/(^|[\s,&(])@(?=[\p{L}\p{N}_])/gu, '$1');
  // "BAD BUNNY" en el título y "Bad Bunny" como canal: mejor el nombre del canal.
  if (norm(artist) === norm(channel)) artist = channel;
  return { artist, title: title || decodeEntities(rawTitle) };
}

/** Minúsculas y sin acentos, para comparar nombres. */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function videoArtwork(id: string, thumbs: Json | undefined): Artwork {
  // medium (320x180) y maxres (1280x720) son 16:9 sin bandas negras.
  const medium = thumbs?.medium?.url ?? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  return { small: medium, medium, large: thumbs?.maxres?.url ?? thumbs?.standard?.url ?? medium };
}

function squareArtwork(thumbs: Json | undefined): Artwork {
  return { small: thumbs?.default?.url ?? thumbs?.medium?.url, medium: thumbs?.medium?.url ?? thumbs?.high?.url, large: thumbs?.high?.url ?? thumbs?.medium?.url };
}

function playlistArtwork(thumbs: Json | undefined): Artwork {
  const medium = thumbs?.medium?.url ?? thumbs?.high?.url ?? thumbs?.default?.url;
  return { small: medium, medium, large: thumbs?.maxres?.url ?? thumbs?.standard?.url ?? medium };
}

/** Vídeo de la API → canción. Devuelve null si no se puede reproducir integrado. */
export function toTrack(v: Json): Track | null {
  if (!v?.id || !v.snippet) return null;
  if (v.status && v.status.embeddable === false) return null;
  if (v.status && v.status.privacyStatus && v.status.privacyStatus === 'private') return null;
  if (v.snippet.liveBroadcastContent && v.snippet.liveBroadcastContent !== 'none') return null;
  const duration = parseDuration(v.contentDetails?.duration);
  const { title, artist } = cleanTitle(v.snippet.title ?? '', v.snippet.channelTitle ?? '');
  return {
    id: v.id,
    title,
    artist: { id: v.snippet.channelId ?? '', name: artist },
    artwork: videoArtwork(v.id, v.snippet.thumbnails),
    duration,
    permalink: `https://www.youtube.com/watch?v=${v.id}`,
    channel: decodeEntities(v.snippet.channelTitle ?? '') || undefined,
    views: v.statistics?.viewCount ? Number(v.statistics.viewCount) : undefined,
    published: v.snippet.publishedAt || undefined,
  };
}

/** Quita Shorts (< 60 s) y mezclas de horas (> 20 min) de las listas de canciones. */
function isSong(t: Track): boolean {
  return t.duration >= 60 && t.duration <= 20 * 60 && !/#shorts?\b/i.test(t.title);
}

function toPlaylist(p: Json): Playlist {
  return {
    id: p.id,
    name: decodeEntities(p.snippet?.title ?? 'Playlist'),
    description: p.snippet?.description || undefined,
    artwork: playlistArtwork(p.snippet?.thumbnails),
    owner: { id: p.snippet?.channelId ?? '', name: cleanChannelName(decodeEntities(p.snippet?.channelTitle ?? '')) },
    trackCount: p.contentDetails?.itemCount ?? 0,
    permalink: `https://www.youtube.com/playlist?list=${p.id}`,
  };
}

function toArtist(c: Json): Artist {
  const banner = c.brandingSettings?.image?.bannerExternalUrl;
  return {
    id: c.id,
    name: cleanChannelName(decodeEntities(c.snippet?.title ?? '')),
    avatar: squareArtwork(c.snippet?.thumbnails),
    banner: banner ? `${banner}=w1280` : undefined,
    description: c.snippet?.description || undefined,
    subscribers: c.statistics?.hiddenSubscriberCount ? undefined : Number(c.statistics?.subscriberCount ?? 0),
    videoCount: Number(c.statistics?.videoCount ?? 0),
    uploadsId: c.contentDetails?.relatedPlaylists?.uploads,
    permalink: `https://www.youtube.com/channel/${c.id}`,
  };
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// ---------------- Endpoints ----------------

// statistics no cuesta más y sirve para elegir la mejor versión de cada canción.
const VIDEO_PARTS = 'snippet,contentDetails,status,statistics';

/** Detalles de vídeos por id, en el mismo orden (1 unidad por cada 50). */
async function videosByIds(ids: string[], signal?: AbortSignal): Promise<Track[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const pages = await Promise.all(chunk(unique, 50).map((part) => get<{ items: Json[] }>('/videos', { part: VIDEO_PARTS, id: part.join(','), maxResults: 50 }, signal)));
  const byId = new Map<string, Track>();
  for (const page of pages) for (const v of page.items ?? []) {
    const t = toTrack(v);
    if (t) byId.set(t.id, t);
  }
  return unique.map((id) => byId.get(id)).filter((t): t is Track => !!t);
}

async function channelsByIds(ids: string[], signal?: AbortSignal): Promise<Artist[]> {
  const unique = [...new Set(ids.filter(Boolean))].slice(0, 50);
  if (!unique.length) return [];
  const res = await get<{ items: Json[] }>('/channels', { part: 'snippet,statistics,contentDetails', id: unique.join(','), maxResults: 50 }, signal);
  const byId = new Map((res.items ?? []).map((c) => [c.id as string, toArtist(c)]));
  return unique.map((id) => byId.get(id)).filter((a): a is Artist => !!a);
}

/**
 * De los canales que salen en una búsqueda, se queda con los que parecen artistas:
 * los que coinciden con lo buscado, los que tienen muchas canciones en los resultados
 * o los que tienen bastantes suscriptores. Descarta canales de letras y recopilaciones pequeñas.
 */
export function pickArtists(channels: Artist[], counts: Map<string, number>, query: string): Artist[] {
  const q = compact(query);
  const matches = (a: Artist) => {
    const n = compact(a.name);
    return n.length > 1 && (q.includes(n) || n.includes(q));
  };
  const anyMatch = channels.some(matches);
  // Si se ha buscado un artista concreto, solo se muestra ese artista (los demás suelen ser canales de letras o recopilaciones).
  const keep = (a: Artist) => (anyMatch ? matches(a) : (counts.get(a.id) ?? 0) >= 3 || (a.subscribers ?? 0) >= 200_000);
  // El mismo artista puede tener canal normal, VEVO y "Topic": uno solo, el de más suscriptores.
  return dedupeArtists(channels.filter(keep))
    .sort((a, b) => Number(matches(b)) - Number(matches(a)) || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
    .slice(0, 8);
}

/** Versiones que no son la canción original (salvo que se pidan expresamente). */
const NOT_ORIGINAL = /\b(live|en vivo|en directo|cover|karaoke|sped ?up|slowed|reverb|8d|instrumental|reaccion|reaction|tutorial|remix|acustic[oa]?|acoustic|nightcore|letra|lyrics?)\b/;

/** Título sin "(feat. …)", "(with …)" ni "- Remastered": lo que hay que encontrar en el vídeo. */
export function coreTitle(title: string): string {
  return norm(title.replace(/\s*[([](feat|ft|with|con|prod)\.?[^)\]]*[)\]]/gi, '').replace(/\s+-\s+(remaster|remastered|radio edit).*$/i, ''));
}

/**
 * Elige, entre los resultados de una búsqueda, el vídeo que mejor corresponde a una canción:
 * mismo título, del canal del artista (o su canal "Topic" de audio oficial), duración parecida
 * y que no sea un directo, versión o remezcla que no se ha pedido. null si ninguno convence.
 */
export function pickVideo(candidates: Track[], artist: string, title: string, duration = 0): Track | null {
  const want = coreTitle(title);
  const wantC = compact(want);
  const main = compact(primaryArtist(artist));
  const all = splitArtists(artist).map(compact);
  let best: { t: Track; score: number } | null = null;
  for (const t of candidates) {
    const got = coreTitle(t.title);
    const gotC = compact(got);
    if (!gotC || !wantC) continue;
    let score = 0;
    if (gotC === wantC) score += 6;
    else if (gotC.includes(wantC) || wantC.includes(gotC)) score += 4;
    else continue;
    const channel = compact(cleanChannelName(t.channel ?? ''));
    const credited = compact(t.artist.name);
    if (channel && channel === main) score += 4;
    else if (channel && all.includes(channel)) score += 3;
    else if (credited.includes(main)) score += 2;
    else score -= 2;
    if (/\s-\s(Topic|Tema)$/i.test(t.channel ?? '') && (channel === main || all.includes(channel))) score += 1;
    const extra = `${norm(t.title)} ${norm(t.channel ?? '')}`;
    const m = NOT_ORIGINAL.exec(extra);
    if (m && !NOT_ORIGINAL.test(norm(title))) score -= 6;
    if (duration > 0 && t.duration > 0) {
      const diff = Math.abs(t.duration - duration);
      score += diff <= 3 ? 3 : diff <= 10 ? 2 : diff <= 30 ? 0 : -3;
    }
    score += Math.log10((t.views ?? 0) + 1) / 10;
    if (!best || score > best.score) best = { t, score };
  }
  return best && best.score >= 6 ? best.t : null;
}

export interface SearchResult {
  tracks: Track[];
  artists: Artist[];
}

export const youtube = {
  /** Datos actuales de vídeos guardados (1 unidad por cada 50). Los que ya no existen no vuelven. */
  refreshTracks: async (ids: string[], signal?: AbortSignal): Promise<Map<string, Track>> => {
    const list = await videosByIds(ids, signal);
    return new Map(list.map((t) => [t.id, t]));
  },
  refreshArtists: async (ids: string[], signal?: AbortSignal): Promise<Map<string, Artist>> => {
    const out = new Map<string, Artist>();
    for (const part of chunk([...new Set(ids)], 50)) for (const a of await channelsByIds(part, signal)) out.set(a.id, a);
    return out;
  },
  refreshPlaylists: async (ids: string[], signal?: AbortSignal): Promise<Map<string, Playlist>> => {
    const out = new Map<string, Playlist>();
    for (const part of chunk([...new Set(ids)], 50)) {
      const res = await get<{ items: Json[] }>('/playlists', { part: 'snippet,contentDetails', id: part.join(','), maxResults: 50 }, signal);
      for (const p of res.items ?? []) out.set(p.id, toPlaylist(p));
    }
    return out;
  },

  /** Vídeos musicales más vistos del momento en un país (1 unidad). */
  chart: async (region: string, signal?: AbortSignal): Promise<Track[]> => {
    const res = await get<{ items: Json[] }>('/videos', { part: VIDEO_PARTS, chart: 'mostPopular', videoCategoryId: 10, regionCode: region, maxResults: 50 }, signal);
    const tracks = (res.items ?? []).map(toTrack).filter((t): t is Track => !!t && isSong(t));
    return dedupeTracks(tracks, { hideVariants: true });
  },

  /** Búsqueda de canciones (101 unidades). Los artistas se deducen de los resultados (+1). */
  search: async (query: string, region: string, signal?: AbortSignal): Promise<SearchResult> => {
    const res = await get<{ items: Json[] }>(
      '/search',
      { part: 'snippet', q: query, type: 'video', videoCategoryId: 10, videoEmbeddable: true, videoSyndicated: true, maxResults: 50, regionCode: region, relevanceLanguage: 'es', safeSearch: 'none' },
      signal,
    );
    const ids = (res.items ?? []).map((i) => i.id?.videoId as string);
    const tracks = dedupeTracks((await videosByIds(ids, signal)).filter(isSong), { hideVariants: true, query });
    // Canales que más aparecen en los resultados = artistas relacionados.
    const counts = new Map<string, number>();
    for (const t of tracks) counts.set(t.artist.id, (counts.get(t.artist.id) ?? 0) + 1);
    const topChannels = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id]) => id);
    const channels = await channelsByIds(topChannels, signal).catch(() => [] as Artist[]);
    return { tracks, artists: pickArtists(channels, counts, query) };
  },

  /** Búsqueda de playlists (100 unidades): solo cuando el usuario abre esa pestaña. */
  searchPlaylists: async (query: string, region: string, signal?: AbortSignal): Promise<Playlist[]> => {
    const res = await get<{ items: Json[] }>('/search', { part: 'snippet', q: query, type: 'playlist', maxResults: 25, regionCode: region, relevanceLanguage: 'es' }, signal);
    const ids = (res.items ?? []).map((i) => i.id?.playlistId as string).filter(Boolean);
    if (!ids.length) return [];
    const full = await get<{ items: Json[] }>('/playlists', { part: 'snippet,contentDetails', id: ids.join(','), maxResults: 50 }, signal);
    return (full.items ?? []).map(toPlaylist).filter((p) => p.trackCount > 0);
  },

  playlist: async (id: string, signal?: AbortSignal): Promise<Playlist> => {
    const res = await get<{ items: Json[] }>('/playlists', { part: 'snippet,contentDetails', id }, signal);
    if (!res.items?.[0]) throw new ApiError('Playlist no encontrada.', 404);
    return toPlaylist(res.items[0]);
  },

  /**
   * Canciones de una playlist (hasta `max`; 2 unidades por cada 50).
   * `dedupe`: una sola versión de cada canción (para los vídeos subidos por un artista).
   */
  playlistTracks: async (id: string, max = 150, signal?: AbortSignal, opts: { dedupe?: boolean } = {}): Promise<Track[]> => {
    const ids: string[] = [];
    let pageToken: string | undefined;
    do {
      const res = await get<{ items: Json[]; nextPageToken?: string }>('/playlistItems', { part: 'contentDetails', playlistId: id, maxResults: 50, pageToken }, signal);
      for (const it of res.items ?? []) if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
      pageToken = res.nextPageToken;
    } while (pageToken && ids.length < max);
    const tracks = (await videosByIds(ids.slice(0, max), signal)).filter(isSong);
    return opts.dedupe ? dedupeTracks(tracks) : tracks;
  },

  /** Lo último que ha subido un canal (una versión de cada canción). ~2 unidades. */
  uploads: async (channelId: string, max = 50, signal?: AbortSignal): Promise<Track[]> => {
    if (!/^UC[\w-]+$/.test(channelId)) return [];
    return youtube.playlistTracks(`UU${channelId.slice(2)}`, max, signal, { dedupe: true });
  },

  /** El vídeo oficial de una canción del catálogo (101 unidades; el resultado se guarda para todos). */
  findVideo: async (artist: string, title: string, duration = 0, signal?: AbortSignal): Promise<Track | null> => {
    const res = await get<{ items: Json[] }>(
      '/search',
      { part: 'snippet', q: `${primaryArtist(artist)} ${title}`, type: 'video', videoEmbeddable: true, videoSyndicated: true, maxResults: 10, safeSearch: 'none' },
      signal,
    );
    const ids = (res.items ?? []).map((i) => i.id?.videoId as string);
    if (!ids.length) return null;
    return pickVideo(await videosByIds(ids, signal), artist, title, duration);
  },

  /** Datos actuales de un vídeo, o null si ya no existe o no se puede integrar (1 unidad). */
  checkVideo: async (id: string, signal?: AbortSignal): Promise<Track | null> => (await videosByIds([id], signal))[0] ?? null,

  artist: async (id: string, signal?: AbortSignal): Promise<Artist> => {
    const res = await get<{ items: Json[] }>('/channels', { part: 'snippet,statistics,contentDetails,brandingSettings', id }, signal);
    if (!res.items?.[0]) throw new ApiError('Artista no encontrado.', 404);
    return toArtist(res.items[0]);
  },

  artistPlaylists: async (channelId: string, signal?: AbortSignal): Promise<Playlist[]> => {
    const res = await get<{ items: Json[] }>('/playlists', { part: 'snippet,contentDetails', channelId, maxResults: 25 }, signal);
    return (res.items ?? []).map(toPlaylist).filter((p) => p.trackCount > 0);
  },
};

/** Países con lista de "lo más visto". */
export const REGIONS: { id: string; label: string }[] = [
  { id: 'ES', label: 'España' },
  { id: 'MX', label: 'México' },
  { id: 'CO', label: 'Colombia' },
  { id: 'AR', label: 'Argentina' },
  { id: 'PR', label: 'Puerto Rico' },
  { id: 'CL', label: 'Chile' },
  { id: 'PE', label: 'Perú' },
  { id: 'US', label: 'EE. UU.' },
];

/** Géneros: cada uno es una búsqueda (100 unidades) que se guarda 24 h en el dispositivo. */
export const GENRES: { id: string; label: string; query: string }[] = [
  { id: 'reggaeton', label: 'Reggaetón', query: 'reggaeton' },
  { id: 'urbano', label: 'Urbano latino', query: 'urbano latino trap' },
  { id: 'emergentes', label: 'Artistas emergentes', query: 'nuevos artistas emergentes reggaeton trap estreno' },
  { id: 'bachata', label: 'Bachata', query: 'bachata' },
  { id: 'salsa', label: 'Salsa', query: 'salsa' },
  { id: 'cumbia', label: 'Cumbia', query: 'cumbia' },
  { id: 'corridos', label: 'Corridos', query: 'corridos tumbados' },
  { id: 'pop-latino', label: 'Pop latino', query: 'pop latino' },
  { id: 'rap-espanol', label: 'Rap en español', query: 'rap español' },
  { id: 'flamenco', label: 'Flamenco', query: 'flamenco' },
  { id: 'dembow', label: 'Dembow', query: 'dembow' },
  { id: 'pop', label: 'Pop', query: 'pop hits' },
  { id: 'rock', label: 'Rock', query: 'rock' },
  { id: 'electronica', label: 'Electrónica', query: 'electronic dance music' },
  { id: 'hiphop', label: 'Hip-hop', query: 'hip hop rap' },
  { id: 'rnb', label: 'R&B', query: 'r&b' },
];

/** País por defecto según el idioma del navegador (es-MX → MX), o España. */
export function defaultRegion(): string {
  const lang = typeof navigator !== 'undefined' ? navigator.language : '';
  const code = lang.split('-')[1]?.toUpperCase();
  return REGIONS.some((r) => r.id === code) ? code! : 'ES';
}
