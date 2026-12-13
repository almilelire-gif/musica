import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useIsLiked } from '../library/store';
import { usePop } from './usePop';
import { likeLabel, toggleLike } from '../library/like';
import { TrackArt } from './Artwork';
import { PlayLoader } from './Mascot';
import { IconChevronDown, IconHeart, IconNext, IconPause, IconPlay } from './Icons';
import { ProgressLine } from './SeekBar';
import { ui, useUi } from './ui';
import { directAudioUrl } from '../api/types';

/**
 * Mini-reproductor: una barra con la miniatura de la canción y los controles.
 * El vídeo de YouTube no va aquí: se ve solo, en el centro de la pantalla (ver VideoStage).
 * Ocultarlo pausa la música, porque YouTube exige que el vídeo se vea mientras suena.
 */
export function MiniPlayer() {
  const track = useCurrentTrack();
  const { status, backend: activeBackend } = usePlayer();
  const { dockCollapsed } = useUi();
  const liked = useIsLiked(track?.id);
  const pop = usePop(liked, track?.id);
  if (!track) return null;
  const playing = status === 'playing' || status === 'loading';
  const withVideo = !dockCollapsed && !directAudioUrl(track);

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
      {status === 'loading' ? <PlayLoader size={24} /> : playing ? <IconPause size={24} /> : <IconPlay size={24} />}
    </button>
  );
  const next = (
    <button className="icon-btn mini__next" onClick={() => player.next()} aria-label="Siguiente">
      <IconNext size={22} />
    </button>
  );

  return (
    <div className="mini" role="region" aria-label="Reproductor">
      <button className="mini__info" onClick={() => ui.openPlayer()} aria-label="Abrir reproductor">
        <TrackArt track={track} size="small" className="mini__art" />
        <span className="mini__text">
          <span className="mini__title">{track.title}</span>
          <span className="mini__artist">{track.artist.name} · {activeBackend === 'html' ? 'Audio directo' : 'YouTube'}</span>
        </span>
      </button>
      {like}
      {play}
      {next}
      {withVideo && (
        <button className="mini__hide icon-btn" onClick={() => ui.setDockCollapsed(true)} aria-label="Ocultar vídeo (pausa la música)">
          <IconChevronDown size={20} />
        </button>
      )}
      <ProgressLine />
    </div>
  );
}
