import { searchArchive } from '../api/archive';
import { searchAudius } from '../api/audius';
import type { Track } from '../api/types';

const CACHE_PREFIX = 'musica.audio-source.v1.';
const memory = new Map<string, string | null>();

function cacheKey(track: Track) {
  const videoId = track.videoId || (track.source === 'catalog' ? track.id : track.id);
  return videoId || `${track.title}|${track.artist.name}`;
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(feat|ft|official|video|audio|lyrics|remaster(?:ed)?|topic)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(value: string) {
  return new Set(normalize(value).split(/\s+/).filter((value) => value.length > 1));
}

function similarity(a: string, b: string) {
  const left = tokens(a);
  const right = tokens(b);
  if (!left.size || !right.size) return 0;
  let common = 0;
  left.forEach((token) => { if (right.has(token)) common++; });
  return (2 * common) / (left.size + right.size);
}

function readCache(key: string): string | null | undefined {
  if (memory.has(key)) {
    const value = memory.get(key);
    if (value !== null) return value;
  }
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return undefined;
    const value = JSON.parse(raw) as { url: string | null; expiresAt?: number };
    if (value.expiresAt && Date.now() >= value.expiresAt) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return undefined;
    }
    if (value.url) memory.set(key, value.url);
    return value.url;
  } catch {
    return undefined;
  }
}

function writeCache(key: string, url: string | null, expiresMinutes = 4) {
  memory.set(key, url);
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({
      url,
      expiresAt: Date.now() + expiresMinutes * 60_000,
    }));
  } catch {
    /* caché opcional */
  }
}

/** Busca una reproducción abierta fiable para una pista de YouTube. */
export async function resolveAudioSource(track: Track, signal?: AbortSignal): Promise<string | null> {
  const key = cacheKey(track);
  const cached = readCache(key);
  if (cached !== undefined) return cached;

  try {
    try {
      const ytUrl = await resolveYtAudioApi(track, signal);
      if (ytUrl) {
        writeCache(key, ytUrl, 4);
        return ytUrl;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
    }

    const query = `${track.artist.name} ${track.title}`.trim();
    const candidates = (await Promise.allSettled([
      searchAudius(query, signal),
      searchArchive(query, signal),
    ])).flatMap((result) => result.status === 'fulfilled' ? result.value : []);
    let best: Track | null = null;
    let bestScore = 0;

    for (const candidate of candidates) {
      if (!candidate.audioUrl) continue;
      const titleScore = similarity(track.title, candidate.title);
      const artistScore = similarity(track.artist.name, candidate.artist.name);
      const durationDiff = track.duration > 0 && candidate.duration > 0
        ? Math.abs(track.duration - candidate.duration)
        : 0;
      const durationScore = durationDiff <= 8 ? 0.15 : durationDiff <= 25 ? 0.08 : durationDiff <= 60 ? 0 : -0.15;
      const score = titleScore * 0.65 + artistScore * 0.20 + durationScore;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best?.audioUrl) {
      const url = best.audioUrl.replace(/^(https?:\/\/)?(www\.)?youtube\.com\/watch\?v=/, 'https://www.youtube.com/embed/');
      writeCache(key, url, 60);
      return url;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
  }

  return null;
}

/** Resuelve la URL de audio de YouTube utilizando el API de YouTube. */
export async function resolveYtAudioApi(track: Track, signal?: AbortSignal): Promise<string | null> {
  const baseUrl = (import.meta.env.VITE_YT_AUDIO_API_URL as string | undefined)?.trim().replace(/\/$/, '');
  if (!baseUrl) return null;

  const videoId = track.videoId || (!track.source || track.source !== 'catalog' ? track.id : undefined);
  if (!videoId || videoId.startsWith('audius:') || videoId.startsWith('archive:')) return null;

  const params = new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}` });
  const response = await fetch(`${baseUrl}/?${params}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`YT Audio API respondió con ${response.status}`);

  const body = await response.json() as { token?: string; error?: string };
  if (!body.token) throw new Error(body.error || 'YT Audio API no devolvió un token');

  return `${baseUrl}/download?token=${encodeURIComponent(body.token)}`;
}

/** Limpia la caché de la fuente de audio para una pista dada. */
export function clearAudioSourceCache(track: Track) {
  const key = cacheKey(track);
  memory.delete(key);
  try {
    localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    /* caché opcional */
  }
}
