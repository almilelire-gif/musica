import type { Track } from './types';

interface AudiusTrack {
  id: string;
  title?: string;
  duration?: number;
  permalink?: string;
  artwork?: { '1500x1500'?: string; '480x480'?: string } | null;
  user?: { id?: string; name?: string };
  genre?: string;
  streamable?: boolean;
}

const APP_NAME = 'musica';
const API = 'https://api.audius.co/v1';

export function audiusTrackToTrack(raw: AudiusTrack): Track | null {
  if (!raw.id || !raw.title?.trim() || raw.streamable === false) return null;
  const title = raw.title.trim();
  const artistName = raw.user?.name?.trim() || 'Audius';
  const large = raw.artwork?.['1500x1500'] || raw.artwork?.['480x480'] || undefined;
  const medium = raw.artwork?.['480x480'] || large;

  return {
    id: `audius:${raw.id}`,
    title,
    artist: { id: `audius-user:${raw.user?.id || artistName}`, name: artistName },
    artwork: { small: medium, medium, large },
    duration: Number.isFinite(raw.duration) ? Math.max(0, raw.duration ?? 0) : 0,
    permalink: raw.permalink || undefined,
    audioUrl: `${API}/tracks/${encodeURIComponent(raw.id)}/stream?app_name=${encodeURIComponent(APP_NAME)}`,
  };
}

export async function searchAudius(query: string, signal?: AbortSignal): Promise<Track[]> {
  const params = new URLSearchParams({ query, limit: '30', app_name: APP_NAME });
  const response = await fetch(`${API}/tracks/search?${params}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Audius respondió con ${response.status}`);
  const body = await response.json() as { data?: AudiusTrack[] };
  const seen = new Set<string>();
  const tracks: Track[] = [];
  for (const raw of body.data ?? []) {
    const track = audiusTrackToTrack(raw);
    if (!track) continue;
    const key = `${track.artist.name.toLocaleLowerCase()}:${track.title.toLocaleLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tracks.push(track);
  }
  return tracks;
}
