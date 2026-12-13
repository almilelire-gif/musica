// Pasar playlists de Spotify a Mile.
//
// La política de desarrolladores de Spotify permite llevar a otro servicio «los metadatos de las
// playlists propias del usuario»: aquí solo se leen nombre, título, artista, duración e ISRC de
// las playlists que la persona ha creado. Nada de audio ni portadas de Spotify.
// Cada canción pasa a ser una canción «de catálogo»: su vídeo de YouTube se busca al sonar.
//
// Dos maneras:
//  1. Conectar con Spotify (OAuth con PKCE, sin secreto en la web). Necesita VITE_SPOTIFY_CLIENT_ID.
//     Las apps «Personal» de Spotify solo dejan entrar al dueño y a 5 personas más.
//  2. Subir un archivo: los datos de la cuenta que Spotify da a cualquiera (Playlist1.json),
//     un CSV (p. ej. de Exportify) o una lista pegada «Artista - Canción».

import { compact } from '../api/dedupe';
import type { Track } from '../api/types';

const CLIENT_ID = ((import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined) ?? '').trim();
const API = 'https://api.spotify.com/v1';
const TOKEN_KEY = 'musica.spotify.v1';
const PKCE_KEY = 'musica.spotify.pkce';
const SCOPES = 'playlist-read-private playlist-read-collaborative';
const MAX_TRACKS = 1000;

export const spotifyConnectEnabled = CLIENT_ID.length > 0;

export class SpotifyError extends Error {}

export interface ImportedPlaylist {
  id: string;
  name: string;
  tracks: Track[];
}

export interface SpotifyPlaylistInfo {
  id: string;
  name: string;
  total: number;
}

type Json = Record<string, any>;

// ---------------- Canciones ----------------

/** Una canción importada: sin vídeo todavía (se busca al sonar). */
export function catalogTrack(o: { spotifyId?: string; title: string; artist: string; durationMs?: number; isrc?: string; album?: string }): Track | null {
  const title = o.title?.trim();
  const artist = o.artist?.trim();
  if (!title || !artist) return null;
  const id = o.spotifyId ? `sp:${o.spotifyId}` : `cat:${compact(artist)}|${compact(title)}`;
  return {
    id,
    source: 'catalog',
    title,
    artist: { id: '', name: artist },
    artwork: {},
    duration: o.durationMs ? Math.round(o.durationMs / 1000) : 0,
    isrc: o.isrc?.trim() || undefined,
    album: o.album ? { id: '', title: o.album } : undefined,
  };
}

const uniq = (tracks: (Track | null)[]): Track[] => {
  const seen = new Set<string>();
  return tracks.filter((t): t is Track => !!t && !seen.has(t.id) && !!seen.add(t.id)).slice(0, MAX_TRACKS);
};

const spotifyIdOf = (uri: unknown) => (typeof uri === 'string' ? /spotify:track:([A-Za-z0-9]{10,})|open\.spotify\.com\/track\/([A-Za-z0-9]{10,})/.exec(uri)?.slice(1).find(Boolean) : undefined);

// ---------------- Archivos ----------------

/** Separa una línea CSV respetando las comillas. */
export function csvRow(line: string, sep = ','): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function parseCsv(text: string, name: string): ImportedPlaylist[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const sep = lines[0].split(';').length > lines[0].split(',').length ? ';' : ',';
  const head = csvRow(lines[0], sep).map((h) => h.toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const ti = col(/^(track name|track|title|song|nombre|canci[oó]n|t[ií]tulo)/);
  const ar = col(/^(artist|artista)/);
  const du = col(/duration|duraci[oó]n/);
  const is = col(/^isrc/);
  const ur = col(/uri|url|link|enlace/);
  const al = col(/^(album|álbum)/);
  if (ti < 0 || ar < 0) return [];
  const tracks = lines.slice(1).map((l) => {
    const c = csvRow(l, sep);
    const ms = Number(c[du]);
    return catalogTrack({
      spotifyId: spotifyIdOf(c[ur]),
      title: c[ti],
      artist: (c[ar] ?? '').replace(/;/g, ', '),
      durationMs: Number.isFinite(ms) && ms > 1000 ? ms : undefined,
      isrc: is >= 0 ? c[is] : undefined,
      album: al >= 0 ? c[al] : undefined,
    });
  });
  return [{ id: `file:${name}`, name, tracks: uniq(tracks) }];
}

/** Datos de la cuenta de Spotify (Privacidad → Descargar tus datos): Playlist1.json, Playlist2.json… */
function parseSpotifyJson(data: Json): ImportedPlaylist[] {
  const lists: Json[] = Array.isArray(data?.playlists) ? data.playlists : Array.isArray(data) ? data : [];
  return lists
    .map((p, i) => {
      const tracks = (p.items ?? []).map((it: Json) => {
        const t = it.track ?? it;
        return catalogTrack({ spotifyId: spotifyIdOf(t.trackUri), title: t.trackName, artist: t.artistName, album: t.albumName });
      });
      return { id: `file:${i}:${p.name}`, name: String(p.name ?? `Playlist ${i + 1}`), tracks: uniq(tracks) };
    })
    .filter((p) => p.tracks.length > 0);
}

/** Lista pegada: una canción por línea, «Artista - Canción». */
export function parseText(text: string, name = 'Importada'): ImportedPlaylist[] {
  const tracks = text.split(/\r?\n/).map((line) => {
    const l = line.replace(/^\s*\d+[.)]\s*/, '').trim();
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(l);
    return m ? catalogTrack({ artist: m[1], title: m[2] }) : null;
  });
  const list = uniq(tracks);
  return list.length ? [{ id: `text:${name}`, name, tracks: list }] : [];
}

/** Lee un archivo subido (JSON de Spotify, CSV o texto). */
export function parseFile(text: string, fileName: string): ImportedPlaylist[] {
  const name = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Importada';
  const trimmed = text.replace(/^﻿/, '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return parseSpotifyJson(JSON.parse(trimmed));
    } catch {
      throw new SpotifyError('El archivo no es un JSON válido.');
    }
  }
  const firstLine = trimmed.split(/\r?\n/)[0] ?? '';
  if (/[,;]/.test(firstLine) && /(track|title|nombre|canci|artist)/i.test(firstLine)) return parseCsv(trimmed, name);
  return parseText(trimmed, name);
}

// ---------------- Conectar con Spotify (PKCE) ----------------

interface Token {
  accessToken: string;
  expiresAt: number;
}

const redirectUri = () => `${location.origin}${location.pathname}`;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(n: number): string {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return b64url(bytes).slice(0, n);
}

function readToken(): Token | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null');
    return t && t.accessToken && t.expiresAt > Date.now() + 30_000 ? t : null;
  } catch {
    return null;
  }
}

export const spotifyConnected = () => !!readToken();

export function spotifyDisconnect() {
  sessionStorage.removeItem(TOKEN_KEY);
}

/** Lleva a la página de Spotify para dar permiso (solo lectura de tus playlists). */
export async function spotifyLogin(): Promise<void> {
  if (!spotifyConnectEnabled) throw new SpotifyError('La conexión con Spotify no está configurada.');
  const verifier = randomString(64);
  const state = randomString(16);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state }));
  const url = new URL('https://accounts.spotify.com/authorize');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    state,
    code_challenge_method: 'S256',
    code_challenge: b64url(digest),
  }).toString();
  location.assign(url.toString());
}

let pending: Promise<void> | null = null;
let redirectError = '';

/**
 * Al volver de Spotify la dirección trae ?code=…&state=… (antes del #). Se cambia por el código
 * de acceso y se deja la dirección limpia en la pantalla de importar. Llamar antes de pintar la app.
 */
export function consumeSpotifyRedirect(): boolean {
  const params = new URLSearchParams(location.search);
  const state = params.get('state');
  if (!state || (!params.get('code') && !params.get('error'))) return false;
  let saved: { verifier: string; state: string } | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(PKCE_KEY) ?? 'null');
  } catch {
    saved = null;
  }
  if (!saved || saved.state !== state) return false;
  sessionStorage.removeItem(PKCE_KEY);
  history.replaceState(null, '', `${location.pathname}#/import/spotify`);
  const code = params.get('code');
  if (!code) {
    redirectError = params.get('error') === 'access_denied' ? 'No diste permiso en Spotify.' : 'Spotify no ha dejado conectar.';
    return true;
  }
  pending = (async () => {
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), client_id: CLIENT_ID, code_verifier: saved!.verifier }),
    }).catch(() => null);
    if (!res?.ok) {
      redirectError = 'No se pudo conectar con Spotify. Si no eres el dueño de la app de Spotify de Mile, pide que te añada en «User Management».';
      return;
    }
    const body = (await res.json()) as Json;
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ accessToken: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 }));
  })();
  return true;
}

/** Espera a que termine la vuelta de Spotify (si la hay) y devuelve su error, si lo hubo. */
export async function spotifyRedirectResult(): Promise<string> {
  if (pending) await pending;
  const e = redirectError;
  redirectError = '';
  return e;
}

async function api<T = Json>(pathOrUrl: string, signal?: AbortSignal): Promise<T> {
  const token = readToken();
  if (!token) throw new SpotifyError('Vuelve a conectar con Spotify.');
  let res: Response;
  try {
    res = await fetch(pathOrUrl.startsWith('http') ? pathOrUrl : API + pathOrUrl, { headers: { Authorization: `Bearer ${token.accessToken}` }, signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new SpotifyError('Sin conexión con Spotify.');
  }
  if (res.status === 401) {
    spotifyDisconnect();
    throw new SpotifyError('La conexión con Spotify ha caducado. Vuelve a conectar.');
  }
  if (res.status === 403) throw new SpotifyError('Spotify no deja leer esto. Las apps personales de Spotify solo admiten al dueño y a 5 personas añadidas en «User Management».');
  if (res.status === 429) throw new SpotifyError('Spotify pide esperar un poco. Prueba en unos minutos.');
  if (!res.ok) throw new SpotifyError(`Error de Spotify (${res.status}).`);
  return (await res.json()) as T;
}

export const spotify = {
  /** Las playlists que has creado tú (solo esas: Spotify únicamente deja llevarse las propias). */
  myPlaylists: async (signal?: AbortSignal): Promise<SpotifyPlaylistInfo[]> => {
    const me = await api<{ id: string }>('/me', signal);
    const out: SpotifyPlaylistInfo[] = [];
    let next: string | null = '/me/playlists?limit=50';
    while (next && out.length < 500) {
      const page: { items?: Json[]; next?: string | null } = await api(next, signal);
      for (const p of page.items ?? []) {
        if (!p || p.owner?.id !== me.id) continue;
        out.push({ id: p.id, name: p.name ?? 'Playlist', total: p.items?.total ?? p.tracks?.total ?? 0 });
      }
      next = page.next ?? null;
    }
    return out;
  },

  /** Canciones de una playlist tuya (sin archivos locales ni episodios). */
  playlistTracks: async (id: string, signal?: AbortSignal): Promise<Track[]> => {
    const tracks: (Track | null)[] = [];
    let next: string | null = `/playlists/${encodeURIComponent(id)}/items?limit=100`;
    while (next && tracks.length < MAX_TRACKS) {
      const page: { items?: Json[]; next?: string | null } = await api(next, signal);
      for (const entry of page.items ?? []) {
        const t = entry?.item ?? entry?.track;
        if (!t || entry.is_local || t.is_local || (t.type && t.type !== 'track')) continue;
        tracks.push(
          catalogTrack({
            spotifyId: t.id,
            title: t.name,
            artist: (t.artists ?? []).map((a: Json) => a.name).filter(Boolean).join(', '),
            durationMs: t.duration_ms,
            isrc: t.external_ids?.isrc,
            album: t.album?.name,
          }),
        );
      }
      next = page.next ?? null;
    }
    return uniq(tracks);
  },
};
