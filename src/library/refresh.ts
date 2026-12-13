// Normas de la API de YouTube: los datos que se guardan de YouTube (título, artista, miniatura…)
// hay que refrescarlos como mucho cada 30 días, y quitar lo que ya no existe.
// Aquí se refrescan cada 7 días al abrir la app. Cuesta 1 unidad de cupo por cada 50 elementos.

import { hasApiKey, youtube } from '../api/youtube';
import { player } from '../player/usePlayer';
import { isCatalog, type Track } from '../api/types';
import { library } from './store';

const EVERY = 7 * 24 * 3600 * 1000;

export async function refreshLibraryIfDue(force = false): Promise<void> {
  if (!hasApiKey) return;
  const d = library.get();
  if (!force && d.refreshedAt && Date.now() - d.refreshedAt < EVERY) return;
  const trackIds = [...d.likedTracks, ...d.recents, ...d.playlists.flatMap((p) => p.tracks)].filter((t) => !isCatalog(t)).map((t) => t.id);
  try {
    const [tracks, artists, playlists] = await Promise.all([
      trackIds.length ? youtube.refreshTracks(trackIds) : new Map(),
      d.followedArtists.length ? youtube.refreshArtists(d.followedArtists.map((a) => a.id)) : new Map(),
      d.savedPlaylists.length ? youtube.refreshPlaylists(d.savedPlaylists.map((p) => p.id)) : new Map(),
    ]);
    // Puede haber cambiado mientras tanto: se parte del estado actual.
    const now = library.get();
    // Las canciones del catálogo no son vídeos: se quedan como están (su vídeo se comprueba al sonar).
    const fresh = (list: Track[]) => list.filter((t) => isCatalog(t) || tracks.has(t.id)).map((t) => (isCatalog(t) ? t : tracks.get(t.id)!));
    const likedTracks = fresh(now.likedTracks);
    const removed = now.likedTracks.length - likedTracks.length;
    library.patch({
      likedTracks,
      recents: fresh(now.recents),
      playlists: now.playlists.map((p) => ({ ...p, tracks: fresh(p.tracks) })),
      followedArtists: now.followedArtists.filter((a) => artists.has(a.id)).map((a) => artists.get(a.id)!),
      savedPlaylists: now.savedPlaylists.filter((p) => playlists.has(p.id)).map((p) => playlists.get(p.id)!),
      refreshedAt: Date.now(),
    });
    if (removed > 0) player.notify(removed === 1 ? 'Una canción de Tus me gusta ya no está disponible en YouTube y se ha quitado.' : `${removed} canciones de Tus me gusta ya no están disponibles en YouTube y se han quitado.`);
  } catch {
    /* sin conexión o sin cupo: se intentará la próxima vez */
  }
}
