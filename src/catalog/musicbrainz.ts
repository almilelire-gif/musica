// Catálogo musical: MusicBrainz (https://musicbrainz.org), la base de datos abierta de música.
// Sus datos son de dominio público (CC0) y se pueden usar libremente; las portadas vienen de
// Cover Art Archive (https://coverartarchive.org). No hace falta clave.
//
// Normas de su API: como mucho 1 petición por segundo y por IP (aquí, por usuario) y
// reintentar con calma si el servidor está ocupado (503). Las respuestas se guardan 1 día.

import type { Artwork, Track } from '../api/types';
import { artistKey, channelBase, compact, primaryArtist } from '../api/dedupe';
import { coreTitle } from '../api/youtube';

const API = 'https://musicbrainz.org/ws/2';
const CAA = 'https://coverartarchive.org';
const CACHE_KEY = 'musica.mb.v1';
const CACHE_TTL = 24 * 3600 * 1000;
const CACHE_MAX = 80;
const GAP_MS = 1100;

type Json = Record<string, any>;

export class CatalogError extends Error {}

// ---------------- Peticiones: en fila, 1 por segundo, con reintentos ----------------

let last = 0;
let chain: Promise<unknown> = Promise.resolve();
const memory = new Map<string, unknown>();

function readCache(): Record<string, { t: number; v: unknown }> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function writeCache(url: string, v: unknown) {
  try {
    const c = readCache();
    c[url] = { t: Date.now(), v };
    const keys = Object.keys(c).sort((a, b) => c[b].t - c[a].t);
    for (const k of keys.slice(CACHE_MAX)) delete c[k];
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    /* sin espacio: se queda solo en memoria */
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url: string, signal?: AbortSignal): Promise<Json> {
  for (let attempt = 0; ; attempt++) {
    const gap = last + GAP_MS - Date.now();
    if (gap > 0) await wait(gap);
    last = Date.now();
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    let res: Response;
    try {
      res = await fetch(url, { headers: { Accept: 'application/json' }, signal });
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      throw new CatalogError('Sin conexión con el catálogo de música.');
    }
    if (res.status === 503 || res.status === 429) {
      if (attempt >= 3) throw new CatalogError('El catálogo de música está ocupado. Prueba dentro de un rato.');
      await wait(1500 * (attempt + 1));
      continue;
    }
    if (res.status === 404) throw new CatalogError('No está en el catálogo.');
    if (!res.ok) throw new CatalogError(`Error del catálogo (${res.status}).`);
    return (await res.json()) as Json;
  }
}

/**
 * GET a la API de MusicBrainz, en fila con las demás y con caché de 1 día.
 * `store: false`: no se guarda en localStorage (las portadas tienen su propia caché).
 */
function mb(path: string, params: Record<string, string | number>, signal?: AbortSignal, store = true): Promise<Json> {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  url.searchParams.set('fmt', 'json');
  const key = url.toString();
  if (memory.has(key)) return Promise.resolve(memory.get(key) as Json);
  const cached = store ? readCache()[key] : undefined;
  if (cached && Date.now() - cached.t < CACHE_TTL) {
    memory.set(key, cached.v);
    return Promise.resolve(cached.v as Json);
  }
  const run = chain.then(() => fetchJson(key, signal));
  chain = run.catch(() => undefined);
  return run.then((v) => {
    memory.set(key, v);
    if (store) writeCache(key, v);
    return v;
  });
}

/** Solo para las pruebas. */
export function _resetCatalog() {
  last = 0;
  chain = Promise.resolve();
  memory.clear();
}

// ---------------- Portada de una canción ----------------

/** Título para comparar: sin paréntesis ni corchetes ("La Plena (W Sound 05)" → "la plena"). */
const bareTitle = (s: string) => compact(coreTitle(s.replace(/\s*[([][^)\]]*[)\]]/g, ' ')));

/**
 * De los resultados de una búsqueda de grabaciones, el disco cuya portada es la de la canción:
 * la edición oficial más antigua de un álbum, EP o single del artista (no recopilatorios,
 * directos, remezclas ni sesiones de DJ). `byIsrc`: los resultados ya son esa grabación exacta.
 * null si nada encaja: mejor la miniatura del vídeo que la portada de otra canción.
 */
export function bestReleaseGroup(recordings: Json[], title: string, artist: string, byIsrc = false): string | null {
  const wantT = bareTitle(title);
  const wantA = artistKey(primaryArtist(artist));
  let best: { id: string; date: string } | null = null;
  for (const rec of recordings) {
    if (!byIsrc) {
      if ((rec.score ?? 100) < 85 || !wantT || bareTitle(String(rec.title ?? '')) !== wantT) continue;
      const credit = compact(creditName(rec['artist-credit']));
      if (!wantA || !credit.includes(wantA)) continue;
    }
    for (const rel of rec.releases ?? []) {
      const rg = rel['release-group'] ?? {};
      if (rel.status && rel.status !== 'Official') continue;
      if (!KINDS[rg['primary-type']] || (rg['secondary-types'] ?? []).some((t: string) => SKIP_SECONDARY.has(t))) continue;
      if (!rg.id) continue;
      const date = String(rel.date || rg['first-release-date'] || '9999');
      if (!best || date < best.date) best = { id: rg.id, date };
    }
  }
  return best?.id ?? null;
}

// ---------------- Conversión ----------------

export type ReleaseKind = 'Álbum' | 'EP' | 'Single';

export interface Release {
  id: string;
  title: string;
  kind: ReleaseKind;
  /** "2026-04-24", "2026-04" o "2026". */
  date?: string;
  artist: string;
  cover: Artwork;
}

export interface Album extends Release {
  tracks: Track[];
}

const KINDS: Record<string, ReleaseKind> = { Album: 'Álbum', EP: 'EP', Single: 'Single' };
/** Recopilatorios, directos, remezclas…: no son discos "de verdad" del artista. */
const SKIP_SECONDARY = new Set(['Compilation', 'Live', 'Remix', 'DJ-mix', 'Interview', 'Spokenword', 'Audiobook', 'Demo', 'Soundtrack']);

export function coverOf(releaseGroupId: string): Artwork {
  const base = `${CAA}/release-group/${releaseGroupId}`;
  return { small: `${base}/front-250`, medium: `${base}/front-500`, large: `${base}/front-1200` };
}

export function creditName(credit: Json[] | undefined): string {
  return (credit ?? []).map((c) => `${c.name ?? c.artist?.name ?? ''}${c.joinphrase ?? ''}`).join('').trim();
}

export function toRelease(rg: Json): Release | null {
  const kind = KINDS[rg['primary-type']];
  if (!kind) return null;
  if ((rg['secondary-types'] ?? []).some((t: string) => SKIP_SECONDARY.has(t))) return null;
  return { id: rg.id, title: rg.title, kind, date: rg['first-release-date'] || undefined, artist: creditName(rg['artist-credit']), cover: coverOf(rg.id) };
}

/** De todas las ediciones de un disco, la oficial más antigua (y, a igualdad, la más completa). */
export function pickRelease(releases: Json[]): Json | null {
  const count = (r: Json) => (r.media ?? []).reduce((n: number, m: Json) => n + (m.tracks?.length ?? 0), 0);
  const usable = releases.filter((r) => count(r) > 0);
  if (!usable.length) return null;
  const official = usable.filter((r) => r.status === 'Official');
  const pool = official.length ? official : usable;
  return pool.slice().sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || count(b) - count(a))[0];
}

/** Ediciones de un disco → disco con sus canciones (canciones "de catálogo": el vídeo se busca al reproducir). */
export function toAlbum(releaseGroupId: string, releases: Json[], artistId = ''): Album | null {
  const r = pickRelease(releases);
  if (!r) return null;
  const rg = r['release-group'] ?? {};
  const cover = coverOf(releaseGroupId);
  const albumArtist = creditName(r['artist-credit'] ?? rg['artist-credit']);
  const tracks: Track[] = [];
  for (const m of r.media ?? []) {
    for (const t of m.tracks ?? []) {
      const rec = t.recording ?? {};
      const artist = creditName(t['artist-credit'] ?? rec['artist-credit']) || albumArtist;
      tracks.push({
        id: `mb:${rec.id ?? t.id}`,
        source: 'catalog',
        title: t.title ?? rec.title,
        artist: { id: artistId, name: artist },
        artwork: cover,
        duration: Math.round((t.length ?? rec.length ?? 0) / 1000),
        isrc: rec.isrcs?.[0],
        album: { id: releaseGroupId, title: r.title },
      });
    }
  }
  return {
    id: releaseGroupId,
    title: r.title ?? rg.title,
    kind: KINDS[rg['primary-type']] ?? 'Álbum',
    date: rg['first-release-date'] || r.date || undefined,
    artist: albumArtist,
    cover,
    tracks,
  };
}

// ---------------- Encontrar al artista de un canal de YouTube ----------------

/** Países de habla hispana (y EE. UU., por los artistas latinos de allí): ayudan a elegir entre homónimos. */
const LATIN = new Set(['ES', 'PR', 'MX', 'CO', 'AR', 'CL', 'DO', 'VE', 'PE', 'CU', 'PA', 'EC', 'UY', 'PY', 'BO', 'CR', 'GT', 'HN', 'SV', 'NI', 'US']);
const LATIN_HINT = /spanish|latin|reggaet|urbano|trap|rapper|singer|cantante|puerto ric|mexican|colombian|argentin|dominican|venezuel|chilean|cuban/i;

export interface ArtistCandidate {
  id: string;
  name: string;
  country?: string;
  disambiguation?: string;
  score: number;
}

/** Candidatos con exactamente el mismo nombre, del más probable al menos. */
export function rankCandidates(found: Json[], name: string): ArtistCandidate[] {
  const want = compact(name);
  return found
    .filter((a) => compact(a.name ?? '') === want || (a.aliases ?? []).some((al: Json) => compact(al.name ?? '') === want))
    .map((a) => ({ id: a.id, name: a.name, country: a.country, disambiguation: a.disambiguation, score: a.score ?? 0 }))
    .sort((a, b) => prior(b) - prior(a));
}

function prior(c: ArtistCandidate): number {
  return c.score / 100 + (c.country && LATIN.has(c.country) ? 1 : 0) + (c.disambiguation && LATIN_HINT.test(c.disambiguation) ? 1 : 0);
}

/** Cuántos títulos de la discografía aparecen entre los títulos de sus vídeos. */
export function overlap(releases: Release[], videoTitles: string[]): number {
  const titles = new Set(videoTitles.map(compact).filter((t) => t.length > 1));
  let n = 0;
  for (const r of releases) {
    const k = compact(r.title);
    if (k.length > 1 && (titles.has(k) || [...titles].some((t) => t.startsWith(k) || k.startsWith(t)))) n++;
  }
  return n;
}

export function sortReleases(list: Release[]): Release[] {
  return list.slice().sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

export const catalog = {
  /** Discos (álbumes, EP y singles) de un artista de MusicBrainz, del más nuevo al más antiguo. */
  releases: async (artistMbid: string, signal?: AbortSignal): Promise<Release[]> => {
    const res = await mb('/release-group', { artist: artistMbid, limit: 100 }, signal);
    return sortReleases((res['release-groups'] ?? []).map(toRelease).filter((r: Release | null): r is Release => !!r));
  },

  /**
   * El artista de MusicBrainz que corresponde a un canal de YouTube. Entre homónimos
   * se queda con el que enlaza ese canal o cuya discografía coincide con sus vídeos;
   * si ninguno encaja, no devuelve nada (mejor no enseñar la discografía de otro).
   */
  findArtist: async (name: string, channelId: string, videoTitles: string[], signal?: AbortSignal): Promise<{ id: string; releases: Release[] } | null> => {
    const res = await mb('/artist', { query: `artist:"${name.replace(/"/g, '')}" OR alias:"${name.replace(/"/g, '')}"`, limit: 15 }, signal);
    const candidates = rankCandidates(res.artists ?? [], name).slice(0, 3);
    let best: { id: string; releases: Release[]; score: number } | null = null;
    for (const c of candidates) {
      const releases = await catalog.releases(c.id, signal);
      let score = overlap(releases, videoTitles);
      if (score < 2 && channelId) {
        const full = await mb(`/artist/${c.id}`, { inc: 'url-rels' }, signal);
        if ((full.relations ?? []).some((r: Json) => String(r.url?.resource ?? '').includes(channelId))) score += 100;
      }
      if (score > (best?.score ?? 0)) best = { id: c.id, releases, score };
      if (score >= 2) break;
    }
    return best ? { id: best.id, releases: best.releases } : null;
  },

  /** Un disco con sus canciones. */
  album: async (releaseGroupId: string, artistId = '', signal?: AbortSignal): Promise<Album> => {
    const res = await mb('/release', { 'release-group': releaseGroupId, inc: 'recordings+artist-credits+isrcs+release-groups', limit: 25 }, signal);
    const album = toAlbum(releaseGroupId, res.releases ?? [], artistId);
    if (!album) throw new CatalogError('Este disco no tiene canciones en el catálogo.');
    return album;
  },

  /**
   * El disco (release group) de una canción, para enseñar su portada oficial.
   * Con ISRC se busca esa grabación exacta; si no, por título y artista.
   */
  coverGroup: async (t: Pick<Track, 'title' | 'artist' | 'isrc'>, signal?: AbortSignal): Promise<string | null> => {
    if (t.isrc) {
      const res = await mb('/recording', { query: `isrc:${t.isrc.replace(/[^A-Za-z0-9]/g, '')}`, limit: 25 }, signal, false);
      const found = bestReleaseGroup(res.recordings ?? [], t.title, t.artist.name, true);
      if (found) return found;
    }
    const title = t.title.replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/["\\]/g, ' ').trim();
    const artist = channelBase(primaryArtist(t.artist.name)).replace(/["\\]/g, ' ').trim();
    if (!title || !artist) return null;
    const res = await mb('/recording', { query: `recording:"${title}" AND artist:"${artist}"`, limit: 25 }, signal, false);
    return bestReleaseGroup(res.recordings ?? [], t.title, t.artist.name);
  },

  /** Discos cuyo título coincide con una búsqueda (gratis: no gasta cupo de YouTube). */
  searchReleases: async (query: string, signal?: AbortSignal): Promise<Release[]> => {
    const q = query.replace(/["\\]/g, ' ').trim();
    if (!q) return [];
    const res = await mb('/release-group', { query: `releasegroup:"${q}"`, limit: 25 }, signal);
    return (res['release-groups'] ?? [])
      .filter((rg: Json) => (rg.score ?? 0) >= 90)
      .map(toRelease)
      .filter((r: Release | null): r is Release => !!r)
      .slice(0, 12);
  },
};
