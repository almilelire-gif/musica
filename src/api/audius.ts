// Adaptador para la API pública de Audius (https://docs.audius.org).
// - Gratuita, sin clave: solo pide un `app_name` que identifique la app.
// - Permite CORS (Access-Control-Allow-Origin: *), así que se llama directamente desde el navegador.
// - `/tracks/{id}/stream` responde con una redirección 302 a un MP3 firmado: el <audio> la sigue solo,
//   lo que permite empezar la siguiente canción SIN esperar a ninguna petición (clave en iOS).

import type { Artist, ArtistRef, Artwork, Playlist, Track, TrendingTime } from './types';

const API = 'https://api.audius.co/v1';
export const APP_NAME = 'musica-web';

type Json = Record<string, any>;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function get<T = any>(path: string, params: Record<string, string | number | undefined> = {}, signal?: AbortSignal): Promise<T> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }
  url.searchParams.set('app_name', APP_NAME);
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Sin conexión con el servidor de música.', 0);
  }
  if (!res.ok) {
    throw new ApiError(res.status === 429 ? 'Demasiadas peticiones; espera unos segundos.' : `Error del servidor (${res.status}).`, res.status);
  }
  const body = (await res.json()) as { data: T };
  return body.data;
}

/** URL estable para el <audio>: el servidor redirige a un MP3 firmado y recién generado. */
export function streamUrl(trackId: string, retry = 0): string {
  const u = `${API}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
  return retry ? `${u}&r=${retry}` : u;
}

// ---------- Conversión al modelo propio ----------

function toArtwork(a: Json | null | undefined): Artwork {
  if (!a) return { mirrors: [] };
  return {
    small: a['150x150'],
    medium: a['480x480'],
    large: a['1000x1000'],
    mirrors: Array.isArray(a.mirrors) ? a.mirrors : [],
  };
}

function toArtistRef(u: Json | null | undefined): ArtistRef {
  return { id: u?.id ?? '', name: u?.name ?? 'Artista desconocido' };
}

function audiusLink(permalink?: string): string | undefined {
  return permalink ? `https://audius.co${permalink}` : undefined;
}

/** Descarta canciones de pago, privadas o que no se pueden reproducir. */
function isPlayable(t: Json): boolean {
  return (
    !!t &&
    t.is_streamable !== false &&
    !t.is_stream_gated &&
    !t.is_delete &&
    t.access?.stream !== false &&
    !(t.user?.is_deactivated)
  );
}

export function toTrack(t: Json): Track {
  return {
    id: t.id,
    title: t.title,
    artist: toArtistRef(t.user),
    artwork: toArtwork(t.artwork),
    duration: t.duration ?? 0,
    genre: t.genre || undefined,
    permalink: audiusLink(t.permalink),
  };
}

function toTracks(list: Json[] | null | undefined): Track[] {
  return (list ?? []).filter(isPlayable).map(toTrack);
}

export function toPlaylist(p: Json): Playlist {
  return {
    id: p.id,
    name: p.playlist_name,
    isAlbum: !!p.is_album,
    description: p.description || undefined,
    artwork: toArtwork(p.artwork),
    owner: toArtistRef(p.user),
    trackCount: p.track_count ?? 0,
    permalink: audiusLink(p.permalink),
  };
}

function toPlaylists(list: Json[] | null | undefined): Playlist[] {
  return (list ?? []).filter((p) => p && !p.is_private && !p.is_delete && !p.is_stream_gated).map(toPlaylist);
}

export function toArtist(u: Json): Artist {
  return {
    id: u.id,
    name: u.name,
    handle: u.handle,
    avatar: toArtwork(u.profile_picture),
    cover: u.cover_photo?.['2000x'] ?? u.cover_photo?.['640x'],
    bio: u.bio || undefined,
    followers: u.follower_count ?? 0,
    trackCount: u.track_count ?? 0,
    verified: !!u.is_verified,
    permalink: u.handle ? `https://audius.co/${u.handle}` : undefined,
  };
}

// ---------- Endpoints ----------

export const audius = {
  trendingTracks: (opts: { genre?: string; time?: TrendingTime; limit?: number; offset?: number } = {}, signal?: AbortSignal) =>
    get<Json[]>('/tracks/trending', { genre: opts.genre, time: opts.time ?? 'week', limit: opts.limit ?? 20, offset: opts.offset }, signal).then(toTracks),

  undergroundTracks: (limit = 20, signal?: AbortSignal) =>
    get<Json[]>('/tracks/trending/underground', { limit }, signal).then(toTracks),

  trendingPlaylists: (opts: { time?: TrendingTime; limit?: number } = {}, signal?: AbortSignal) =>
    get<Json[]>('/playlists/trending', { time: opts.time ?? 'week', limit: opts.limit ?? 20 }, signal).then(toPlaylists),

  searchTracks: (query: string, limit = 20, signal?: AbortSignal) =>
    get<Json[]>('/tracks/search', { query, limit }, signal).then(toTracks),

  searchArtists: (query: string, limit = 10, signal?: AbortSignal) =>
    get<Json[]>('/users/search', { query, limit }, signal).then((l) => (l ?? []).filter((u) => !u.is_deactivated).map(toArtist)),

  searchPlaylists: (query: string, limit = 10, signal?: AbortSignal) =>
    get<Json[]>('/playlists/search', { query, limit }, signal).then(toPlaylists),

  track: (id: string, signal?: AbortSignal) => get<Json>(`/tracks/${encodeURIComponent(id)}`, {}, signal).then(toTrack),

  playlist: (id: string, signal?: AbortSignal) =>
    get<Json[]>(`/playlists/${encodeURIComponent(id)}`, {}, signal).then((l) => {
      if (!l?.[0]) throw new ApiError('Playlist no encontrada.', 404);
      return toPlaylist(l[0]);
    }),

  playlistTracks: (id: string, signal?: AbortSignal) =>
    get<Json[]>(`/playlists/${encodeURIComponent(id)}/tracks`, {}, signal).then(toTracks),

  artist: (id: string, signal?: AbortSignal) => get<Json>(`/users/${encodeURIComponent(id)}`, {}, signal).then(toArtist),

  artistTracks: (id: string, sort: 'plays' | 'date' = 'plays', limit = 50, signal?: AbortSignal) =>
    get<Json[]>(`/users/${encodeURIComponent(id)}/tracks`, { sort, limit }, signal).then(toTracks),

  artistPlaylists: (id: string, signal?: AbortSignal) =>
    Promise.all([
      get<Json[]>(`/users/${encodeURIComponent(id)}/albums`, { limit: 20 }, signal).catch(() => []),
      get<Json[]>(`/users/${encodeURIComponent(id)}/playlists`, { limit: 20 }, signal).catch(() => []),
    ]).then(([albums, playlists]) => toPlaylists([...(albums ?? []), ...(playlists ?? [])])),
};

/** Géneros con nombre exacto según Audius. */
export const GENRES: { id: string; label: string }[] = [
  { id: 'Electronic', label: 'Electrónica' },
  { id: 'Hip-Hop/Rap', label: 'Hip-Hop / Rap' },
  { id: 'Latin', label: 'Latina' },
  { id: 'Pop', label: 'Pop' },
  { id: 'Lo-Fi', label: 'Lo-Fi' },
  { id: 'House', label: 'House' },
  { id: 'R&B/Soul', label: 'R&B / Soul' },
  { id: 'Rock', label: 'Rock' },
  { id: 'Alternative', label: 'Alternativa' },
  { id: 'Ambient', label: 'Ambient' },
  { id: 'Techno', label: 'Techno' },
  { id: 'Drum & Bass', label: 'Drum & Bass' },
  { id: 'Jazz', label: 'Jazz' },
  { id: 'Classical', label: 'Clásica' },
  { id: 'Acoustic', label: 'Acústica' },
  { id: 'Soundtrack', label: 'Bandas sonoras' },
];
