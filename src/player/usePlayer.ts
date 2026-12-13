import { useSyncExternalStore } from 'react';
import { library } from '../library/store';
import { trackListening } from '../library/stats';
import { PlayerEngine, type PlayerState, type Progress } from './engine';
import { YouTubeBackend } from './youtube';
import { HtmlAudioBackend } from './html';
import { resolveVideo } from '../catalog/resolve';
import { cachedCover, requestCover, subscribeCovers } from '../catalog/covers';
import { clearAudioSourceCache, resolveAudioSource } from './audioSource';

export const youtubeBackend = new YouTubeBackend();
export const htmlBackend = new HtmlAudioBackend();
/** Conservado para compatibilidad con componentes y consumidores existentes. */
export const backend = youtubeBackend;
export const player = new PlayerEngine(youtubeBackend, undefined, htmlBackend);

// Las canciones del catálogo (discos, playlists importadas) buscan su vídeo al sonar.
player.setResolver(resolveVideo);
player.setAudioSourceResolver(resolveAudioSource, clearAudioSourceCache);

// La pantalla de bloqueo enseña la portada oficial en cuanto se conoce.
player.setCoverProvider(cachedCover);
player.onTrackStart((t) => requestCover(t));
let lastCover = '';
subscribeCovers(() => {
  const s = player.getState();
  const cur = s.queue[s.index];
  const src = cur ? cachedCover(cur)?.medium ?? '' : '';
  if (src && src !== lastCover) {
    lastCover = src;
    player.refreshMetadata();
  }
});

// Cada canción que empieza a sonar pasa a "Escuchado recientemente".
player.onTrackStart((t) => library.addRecent(t));
// Escuchas y minutos para «Tu mes en Mile».
trackListening(player);

export function usePlayer(): PlayerState {
  return useSyncExternalStore(player.subscribe, player.getState, player.getState);
}

/** Posición/duración: cambia varias veces por segundo, por eso va aparte. */
export function useProgress(): Progress {
  return useSyncExternalStore(player.subscribeProgress, player.getProgress, player.getProgress);
}

export function useCurrentTrack() {
  const s = usePlayer();
  return s.queue[s.index];
}
