import { useMemo } from 'react';
import { useLibrary } from '../library/store';
import { useRegion } from '../settings';
import { artistMix, newReleases, radio, tasteArtists } from './discover';
import { HOUR, DAY, useQuery } from './useQuery';
import { youtube } from './youtube';

export function useTaste(max = 8) {
  const { followedArtists, likedTracks, recents } = useLibrary();
  return useMemo(() => tasteArtists({ followedArtists, likedTracks, recents }, max), [followedArtists, likedTracks, recents, max]);
}

/** Novedades de tus artistas (unas 2 unidades de cupo por artista, guardado 6 h). */
export function useReleases() {
  const artists = useTaste(8);
  const ids = artists.map((a) => a.id).sort();
  return useQuery(ids.length ? `releases:${ids.join(',')}` : null, async (s) => newReleases(await Promise.all(ids.map((id) => youtube.uploads(id, 25, s).catch(() => [])))), { persistMs: 6 * HOUR });
}

export function useUploads(channelId: string | undefined) {
  return useQuery(channelId ? `uploads:${channelId}` : null, (s) => youtube.uploads(channelId!, 50, s), { persistMs: 6 * HOUR });
}

export function useMix(artistId: string, name: string) {
  const ups = useUploads(artistId);
  const { likedTracks } = useLibrary();
  const list = useMemo(() => (ups.data ? artistMix(name, ups.data, likedTracks) : undefined), [ups.data, name, likedTracks]);
  return { ...ups, data: list };
}

export function useRadio(videoId: string) {
  const region = useRegion();
  const seed = useQuery(`track:${videoId}`, async (s) => {
    const t = (await youtube.refreshTracks([videoId], s)).get(videoId);
    if (!t) throw new Error('Esta canción ya no está disponible en YouTube.');
    return t;
  }, { persistMs: DAY });
  const ups = useUploads(seed.data?.artist.id);
  // Misma clave que Inicio: si ya cargaste el top, no gasta cupo.
  const chart = useQuery(`chart:${region}`, (s) => youtube.chart(region, s), { persistMs: 3 * HOUR });
  const { likedTracks } = useLibrary();
  const ready = seed.data && ups.data && chart.data;
  const list = useMemo(() => (ready ? radio(seed.data!, ups.data!, chart.data!, likedTracks) : undefined), [ready, seed.data, ups.data, chart.data, likedTracks]);
  return { seed: seed.data, data: list, error: seed.error ?? ups.error ?? chart.error, reload: () => { seed.reload(); ups.reload(); chart.reload(); } };
}
