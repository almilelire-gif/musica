import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Progress, PlayerState, RepeatMode } from '../player/engine';
import type { Track } from '../api/types';
import {
  IconChevronDown,
  IconHeart,
  IconMusic,
  IconNext,
  IconPause,
  IconPlay,
  IconPrev,
  IconRepeat,
  IconShuffle,
} from './Icons';

interface FullPlayerProps {
  state: PlayerState;
  progress: Progress;
  liked: boolean;
  isLikedTrack: (id: string) => boolean;
  onToggleLike: (track: Track) => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onPlayAt: (index: number) => void;
  onClearQueue: () => void;
  onOpenArtist?: (artistId: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function repeatLabel(mode: RepeatMode): string {
  if (mode === 'one') return 'Repetir una';
  if (mode === 'all') return 'Repetir todo';
  return 'Sin repetición';
}

export function FullPlayer({
  state,
  progress,
  liked,
  isLikedTrack,
  onToggleLike,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onPlayAt,
  onClearQueue,
  onOpenArtist,
}: FullPlayerProps) {
  const [tab, setTab] = useState<'now' | 'queue'>('now');
  const track = state.queue[state.index];

  useEffect(() => {
    document.body.classList.add('no-scroll');
    return () => {
      document.body.classList.remove('no-scroll');
    };
  }, []);

  useEffect(() => {
    if (tab === 'queue') {
      document.body.classList.add('fp-queue');
    } else {
      document.body.classList.remove('fp-queue');
    }
    return () => {
      document.body.classList.remove('fp-queue');
    };
  }, [tab]);

  if (!track) return null;

  const isPlaying = state.status === 'playing';
  const isLoading = state.status === 'loading';
  const duration = progress.duration > 0 ? progress.duration : track.duration || 0;
  const position = Math.min(progress.position, duration || progress.position);
  const playedPct = duration > 0 ? Math.min(100, Math.max(0, (position / duration) * 100)) : 0;
  const cover = track.artwork?.large || track.artwork?.medium || track.artwork?.small;
  const watchUrl = track.videoId ? `https://www.youtube.com/watch?v=${track.videoId}` : track.url;

  return (
    <section className="fullplayer" role="dialog" aria-label="Reproductor a pantalla completa">
      {cover && (
        <div
          className="fullplayer__bg"
          style={{ backgroundImage: `url("${cover}")` }}
          aria-hidden="true"
        />
      )}

      <header className="fullplayer__head">
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Cerrar reproductor"
        >
          <IconChevronDown />
        </button>

        <div className="seg" role="tablist" aria-label="Vista del reproductor">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'now'}
            className={tab === 'now' ? 'is-active' : undefined}
            onClick={() => setTab('now')}
          >
            Sonando
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'queue'}
            className={tab === 'queue' ? 'is-active' : undefined}
            onClick={() => setTab('queue')}
          >
            Cola
          </button>
        </div>

        <span style={{ width: 44 }} aria-hidden="true" />
      </header>

      {tab === 'now' ? (
        <div className="now">
          <div className="full-cover">
            {cover ? (
              <img src={cover} alt={track.title} className="artwork" />
            ) : (
              <div className="artwork artwork--empty" aria-hidden="true">
                <IconMusic />
              </div>
            )}
          </div>

          <div className="now-card">
            <div className="now-card__side">
              <h2 className="now__title">{track.title}</h2>
              {onOpenArtist && track.artist.id ? (
                <button
                  type="button"
                  className="now__artist"
                  onClick={() => {
                    onClose();
                    onOpenArtist(track.artist.id);
                  }}
                >
                  {track.artist.name}
                </button>
              ) : (
                <span className="now__artist">{track.artist.name}</span>
              )}

              <div className="now-card__actions">
                <button
                  type="button"
                  className={`icon-btn like-btn${liked ? ' is-active' : ''}`}
                  onClick={() => onToggleLike(track)}
                  aria-pressed={liked}
                  aria-label={liked ? 'Quitar de Me gusta' : 'Añadir a Me gusta'}
                >
                  <IconHeart filled={liked} />
                </button>
                {watchUrl && (
                  <a
                    href={watchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="attribution"
                  >
                    Ver en YouTube
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="seek">
            <div
              className="seek__track"
              style={
                {
                  '--played': `${playedPct}%`,
                  '--buffered': `${playedPct}%`,
                } as CSSProperties
              }
            >
              <input
                type="range"
                className="seek__input"
                min={0}
                max={duration || 100}
                step={0.5}
                value={position}
                aria-label="Posición de reproducción"
                onChange={(e) => onSeek(Number(e.target.value))}
              />
            </div>
            <div className="seek__times">
              <span>{formatTime(position)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="controls">
            <button
              type="button"
              className={`icon-btn${state.shuffle ? ' is-active' : ''}`}
              onClick={onToggleShuffle}
              aria-pressed={state.shuffle}
              aria-label="Aleatorio"
            >
              <IconShuffle />
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={onPrev}
              aria-label="Canción anterior"
            >
              <IconPrev />
            </button>

            <button
              type="button"
              className="play-btn play-btn--lg"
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
              className={`icon-btn${state.repeat !== 'off' ? ' is-active' : ''}`}
              onClick={onCycleRepeat}
              aria-label={repeatLabel(state.repeat)}
              title={repeatLabel(state.repeat)}
            >
              <IconRepeat one={state.repeat === 'one'} />
            </button>
          </div>
        </div>
      ) : (
        <div className="queue">
          <div className="queue__label">En cola ({state.queue.length})</div>
          {state.queue.length === 0 ? (
            <p className="queue__empty">No hay canciones en la cola.</p>
          ) : (
            <ul className="queue__list">
              {state.queue.map((item, idx) => {
                const active = idx === state.index;
                const art = item.artwork?.medium || item.artwork?.small || item.artwork?.large;
                const itemLiked = isLikedTrack(item.id);
                return (
                  <li
                    key={`${item.id}-${idx}`}
                    className={`queue__item${active ? ' is-current' : ''}`}
                  >
                    <button
                      type="button"
                      className="queue__play"
                      onClick={() => onPlayAt(idx)}
                    >
                      {art ? (
                        <img src={art} alt="" className="artwork" />
                      ) : (
                        <div className="artwork artwork--empty" aria-hidden="true">
                          <IconMusic />
                        </div>
                      )}
                      <span className="queue__text">
                        <span className="queue__title">{item.title}</span>
                        <span className="queue__sub">{item.artist.name}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`icon-btn like-btn${itemLiked ? ' is-active' : ''}`}
                      onClick={() => onToggleLike(item)}
                      aria-pressed={itemLiked}
                      aria-label={itemLiked ? 'Quitar de Me gusta' : 'Añadir a Me gusta'}
                    >
                      <IconHeart filled={itemLiked} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {state.queue.length > 0 && (
            <button
              type="button"
              className="btn btn--outline queue__clear"
              onClick={onClearQueue}
            >
              Vaciar cola
            </button>
          )}
        </div>
      )}
    </section>
  );
}