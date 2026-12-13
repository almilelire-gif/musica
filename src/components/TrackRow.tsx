import type { Track } from '../api/types';
import { useCurrentTrack, usePlayer } from '../player/usePlayer';
import { Artwork } from './Artwork';
import { formatTime } from './format';
import { IconHeart, IconMore } from './Icons';
import { useIsLiked } from '../library/store';
import { usePop } from './usePop';
import { likeLabel, toggleLike } from '../library/like';
import { ui } from './ui';

interface Props {
  track: Track;
  index?: number;
  /** Muestra el número de posición en lugar de la carátula. */
  numbered?: boolean;
  /** Ranking: número grande además de la miniatura. */
  ranked?: boolean;
  onPlay: () => void;
}

export function TrackRow({ track, index, numbered, ranked, onPlay }: Props) {
  const current = useCurrentTrack();
  const { status } = usePlayer();
  const isCurrent = current?.id === track.id;
  const isPlaying = isCurrent && (status === 'playing' || status === 'loading');
  const liked = useIsLiked(track.id);
  const pop = usePop(liked, track.id);

  return (
    <div className={`track-row ${isCurrent ? 'is-current' : ''} ${ranked ? 'track-row--ranked' : ''}`}>
      <button className="track-row__main" onClick={onPlay} aria-label={`Reproducir ${track.title} de ${track.artist.name}`}>
        {ranked && (
          <span className="track-row__rank" aria-hidden="true">
            {(index ?? 0) + 1}
          </span>
        )}
        {numbered ? (
          <span className="track-row__num">{isPlaying ? <Equalizer /> : (index ?? 0) + 1}</span>
        ) : (
          <span className="track-row__art">
            <Artwork art={track.artwork} size="small" />
            {isPlaying && (
              <span className="track-row__overlay">
                <Equalizer />
              </span>
            )}
          </span>
        )}
        <span className="track-row__text">
          <span className="track-row__title">{track.title}</span>
          <span className="track-row__sub">{track.artist.name}</span>
        </span>
        <span className="track-row__dur">{formatTime(track.duration)}</span>
      </button>
      <button className={`icon-btn like-btn track-row__like ${liked ? 'is-active' : ''} ${pop}`} onClick={() => toggleLike(track)} aria-label={likeLabel(liked, track.title)} aria-pressed={liked}>
        <IconHeart size={20} filled={liked} />
      </button>
      <button className="icon-btn track-row__more" onClick={() => ui.openTrackMenu(track)} aria-label={`Más opciones para ${track.title}`}>
        <IconMore size={20} />
      </button>
    </div>
  );
}

export function Equalizer() {
  return (
    <span className="eq" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}
