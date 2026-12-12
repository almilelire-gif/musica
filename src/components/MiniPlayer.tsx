import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useIsLiked, library } from '../library/store';
import { Artwork } from './Artwork';
import { IconHeart, IconNext, IconPause, IconPlay } from './Icons';
import { ProgressLine } from './SeekBar';
import { ui } from './ui';

export function MiniPlayer() {
  const track = useCurrentTrack();
  const { status } = usePlayer();
  const liked = useIsLiked(track?.id);
  if (!track) return null;
  const playing = status === 'playing' || status === 'loading';

  return (
    <div className="mini" role="region" aria-label="Reproductor">
      <button className="mini__info" onClick={() => ui.openPlayer()} aria-label="Abrir reproductor">
        <Artwork art={track.artwork} size="small" className="mini__art" />
        <span className="mini__text">
          <span className="mini__title">{track.title}</span>
          <span className="mini__artist">{track.artist.name}</span>
        </span>
      </button>
      <button className={`icon-btn ${liked ? 'is-active' : ''}`} onClick={() => library.toggleLike(track)} aria-label={liked ? 'Quitar de favoritos' : 'Añadir a favoritos'} aria-pressed={liked}>
        <IconHeart size={22} filled={liked} />
      </button>
      <button className="icon-btn mini__play" onClick={() => player.toggle()} aria-label={playing ? 'Pausar' : 'Reproducir'}>
        {status === 'loading' ? <span className="spinner spinner--sm" aria-hidden="true" /> : playing ? <IconPause size={24} /> : <IconPlay size={24} />}
      </button>
      <button className="icon-btn mini__next" onClick={() => player.next()} aria-label="Siguiente">
        <IconNext size={22} />
      </button>
      <ProgressLine />
    </div>
  );
}
