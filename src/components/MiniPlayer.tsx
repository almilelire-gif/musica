import type { Progress, PlayerState } from '../player/engine';
import type { Track } from '../api/types';
import {
  IconChevronDown,
  IconHeart,
  IconNext,
  IconPause,
  IconPlay,
} from './Icons';

interface MiniPlayerProps {
  state: PlayerState;
  progress: Progress;
  liked: boolean;
  onToggleLike: (track: Track) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onOpen: () => void;
  onHide: () => void;
}

export function MiniPlayer({
  state,
  progress,
  liked,
  onToggleLike,
  onTogglePlay,
  onNext,
  onOpen,
  onHide,
}: MiniPlayerProps) {
  const track = state.queue[state.index];
  if (!track) return null;

  const isPlaying = state.status === 'playing';
  const isLoading = state.status === 'loading';
  const pct =
    progress.duration > 0
      ? Math.min(100, Math.max(0, (progress.position / progress.duration) * 100))
      : 0;
  const thumb = track.artwork?.large || track.artwork?.medium || track.artwork?.small;

  return (
    <div className="mini" role="region" aria-label="Reproductor">
      <button
        type="button"
        className="mini__info"
        onClick={onOpen}
        aria-label={`Abrir reproductor: ${track.title}`}
      >
        <div className="mini__video" aria-hidden="true">
          {thumb && <img src={thumb} alt="" className="mini__thumb" />}
        </div>
        <div className="mini__text">
          <span className="mini__title">{track.title}</span>
          <span className="mini__artist">{track.artist.name}</span>
        </div>
      </button>

      <div className="mini__ctrls">
        <button
          type="button"
          className={`icon-btn like-btn${liked ? ' is-active' : ''}`}
          onClick={() => onToggleLike(track)}
          aria-pressed={liked}
          aria-label={liked ? 'Quitar de Me gusta' : 'Añadir a Me gusta'}
        >
          <IconHeart filled={liked} />
        </button>
        <button
          type="button"
          className="icon-btn mini__play"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
        >
          {isLoading ? (
            <span className="spinner spinner--sm spinner--dark" aria-hidden="true" />
          ) : isPlaying ? (
            <IconPause />
          ) : (
            <IconPlay />
          )}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onNext}
          aria-label="Siguiente canción"
        >
          <IconNext />
        </button>
        <button
          type="button"
          className="icon-btn mini__hide"
          onClick={onHide}
          aria-label="Ocultar reproductor"
        >
          <IconChevronDown />
        </button>
      </div>

      <div className="progress-line" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}