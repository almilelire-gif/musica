import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useIsLiked } from '../library/store';
import { usePop } from './usePop';
import { likeLabel, toggleLike } from '../library/like';
import { Artwork } from './Artwork';
import { IconChevronDown, IconHeart, IconNext, IconPause, IconPlay } from './Icons';
import { ProgressLine } from './SeekBar';
import { ui, useUi } from './ui';

/**
 * Mini-reproductor. Mientras suena es una tarjeta: el vídeo de YouTube (200×200, el mínimo)
 * ocupa el sitio de la carátula, a la izquierda, y los datos y controles van a su lado.
 * Recogido, es una barra compacta con la carátula (y la música en pausa: el vídeo debe verse).
 */
export function MiniPlayer() {
  const track = useCurrentTrack();
  const { status } = usePlayer();
  const { dockCollapsed } = useUi();
  const liked = useIsLiked(track?.id);
  const pop = usePop(liked, track?.id);
  if (!track) return null;
  const playing = status === 'playing' || status === 'loading';
  const withVideo = !dockCollapsed;

  const like = (
    <button className={`icon-btn like-btn ${liked ? 'is-active' : ''} ${pop}`} onClick={() => toggleLike(track)} aria-label={likeLabel(liked)} aria-pressed={liked}>
      <IconHeart size={22} filled={liked} />
    </button>
  );
  const play = (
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
  );
  const next = (
    <button className="icon-btn mini__next" onClick={() => player.next()} aria-label="Siguiente">
      <IconNext size={22} />
    </button>
  );

  if (withVideo) {
    return (
      <div className="mini mini--video" role="region" aria-label="Reproductor">
        {/* Hueco del vídeo: VideoStage coloca aquí el reproductor de YouTube. */}
        <div className="mini__video" aria-hidden="true" />
        <div className="mini__side">
          <button className="mini__hide icon-btn" onClick={() => ui.setDockCollapsed(true)} aria-label="Ocultar vídeo (pausa la música)">
            <IconChevronDown size={20} />
          </button>
          <button className="mini__info" onClick={() => ui.openPlayer()} aria-label="Abrir reproductor">
            <span className="mini__text">
              <span className="mini__title">{track.title}</span>
              <span className="mini__artist">{track.artist.name}</span>
            </span>
          </button>
          <div className="mini__ctrls">
            {like}
            {play}
            {next}
          </div>
        </div>
        <ProgressLine />
      </div>
    );
  }

  return (
    <div className="mini" role="region" aria-label="Reproductor">
      <button className="mini__info" onClick={() => ui.openPlayer()} aria-label="Abrir reproductor">
        <Artwork art={track.artwork} size="small" className="mini__art" />
        <span className="mini__text">
          <span className="mini__title">{track.title}</span>
          <span className="mini__artist">{track.artist.name}</span>
        </span>
      </button>
      {like}
      {play}
      {next}
      <ProgressLine />
    </div>
  );
}
