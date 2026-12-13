import { useSyncExternalStore } from 'react';
import { library } from '../library/store';
import { trackListening } from '../library/stats';
import { PlayerEngine, type PlayerState, type Progress } from './engine';
import { YouTubeBackend } from './youtube';
import { resolveVideo } from '../catalog/resolve';

export const backend = new YouTubeBackend();
export const player = new PlayerEngine(backend);
// Las canciones del catálogo (discos, playlists importadas) buscan su vídeo al sonar.
player.setResolver(resolveVideo);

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
