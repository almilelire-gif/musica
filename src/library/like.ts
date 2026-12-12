import type { Track } from '../api/types';
import { player } from '../player/usePlayer';
import { library } from './store';

/** Da o quita "me gusta" y lo confirma con un aviso breve. */
export function toggleLike(track: Track) {
  const wasLiked = library.get().likedTracks.some((t) => t.id === track.id);
  library.toggleLike(track);
  player.notify(wasLiked ? 'Quitada de Tus me gusta' : 'Añadida a Tus me gusta');
}

export function likeLabel(liked: boolean, title?: string) {
  const what = title ? ` «${title}»` : '';
  return liked ? `Quitar${what} de Tus me gusta` : `Me gusta${what}`;
}
