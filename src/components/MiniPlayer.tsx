import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useIsLiked } from '../library/store';
import { likeLabel, toggleLike } from '../library/like';
import { Artwork } from './Artwork';
import { IconChevronDown, IconHeart, IconNext, IconPause, IconPlay } from './Icons';
import { ProgressLine } from './SeekBar';
import { ui, useUi } from './ui';

/** Hueco donde se coloca el vídeo de YouTube en el mini-reproductor (ver VideoStage). */
export function DockVideoSlot() {
  const track = useCurrentTrack();
  const { dockCollapsed } = useUi();
  if (!track || dockCollapsed) return null;
  return (
    <div className="dock-video-slot">
      <button className="dock-video-slot__hide icon-btn" onClick={() => ui.setDockCollapsed(true)} aria-label="Ocultar vídeo (pausa la música)">
        <IconChevronDown size={22} />
      </button>
    </div>
  );
}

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
      <button className={`icon-btn like-btn ${liked ? 'is-active' : ''}`} onClick={() => toggleLike(track)} aria-label={likeLabel(liked)} aria-pressed={liked}>
        <IconHeart size={22} filled={liked} />
      </button>
      <button
        className="icon-btn mini__play"
        onClick={() => {
          if (!playing) ui.setDockCollapsed(false);
          player.toggle();
        }}
        aria-label={playing ? 'Pausar' : 'Reproducir'}
      >
        {status === 'loading' ? <span className="spinner spinner--sm" aria-hidden="true" /> : playing ? <IconPause size={24} /> : <IconPlay size={24} />}
      </button>
      <button className="icon-btn mini__next" onClick={() => player.next()} aria-label="Siguiente">
        <IconNext size={22} />
      </button>
      <ProgressLine />
    </div>
  );
}
