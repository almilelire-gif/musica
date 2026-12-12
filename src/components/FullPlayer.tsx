import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useIsLiked } from '../library/store';
import { likeLabel, toggleLike } from '../library/like';
import { Artwork } from './Artwork';
import { IconChevronDown, IconClose, IconHeart, IconMore, IconNext, IconPause, IconPlay, IconPrev, IconQueue, IconRepeat, IconShuffle } from './Icons';
import { SeekBar } from './SeekBar';
import { SleepTimer } from './SleepTimer';
import { PocketButton } from './PocketMode';
import { formatTime } from './format';
import { Equalizer } from './TrackRow';
import { ui, useUi } from './ui';

export function FullPlayer() {
  const { playerOpen, playerTab } = useUi();
  const track = useCurrentTrack();
  const navigate = useNavigate();

  useEffect(() => {
    if (!playerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && ui.closePlayer();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
    };
  }, [playerOpen]);

  if (!playerOpen || !track) return null;

  const goArtist = () => {
    ui.closePlayer();
    navigate(`/artist/${track.artist.id}`);
  };

  return (
    <div className="fullplayer" role="dialog" aria-modal="true" aria-label="Reproductor">
      <div className="fullplayer__bg" style={{ backgroundImage: track.artwork.small ? `url("${track.artwork.small}")` : undefined }} aria-hidden="true" />
      <header className="fullplayer__head">
        <button className="icon-btn" onClick={() => ui.closePlayer()} aria-label="Cerrar reproductor">
          <IconChevronDown size={28} />
        </button>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={playerTab === 'now'} className={playerTab === 'now' ? 'is-active' : ''} onClick={() => ui.setPlayerTab('now')}>
            Sonando
          </button>
          <button role="tab" aria-selected={playerTab === 'queue'} className={playerTab === 'queue' ? 'is-active' : ''} onClick={() => ui.setPlayerTab('queue')}>
            Cola
          </button>
        </div>
        <button className="icon-btn" onClick={() => ui.openTrackMenu(track)} aria-label="Más opciones">
          <IconMore size={22} />
        </button>
      </header>

      {/* Portada grande; el vídeo de YouTube (200×200, el mínimo) se coloca en su esquina. Ver VideoStage. */}
      <div className="full-cover">
        <Artwork art={track.artwork} size="large" eager />
      </div>

      {playerTab === 'now' ? <NowPlaying onArtist={goArtist} /> : <QueueView />}
    </div>
  );
}

function NowPlaying({ onArtist }: { onArtist: () => void }) {
  const track = useCurrentTrack()!;
  const { status, shuffle, repeat } = usePlayer();
  const liked = useIsLiked(track.id);
  const playing = status === 'playing' || status === 'loading';

  return (
    <div className="now">
      <div className="now__meta">
        <div className="now__text">
          <h1 className="now__title">{track.title}</h1>
          <button className="now__artist" onClick={onArtist}>
            {track.artist.name}
          </button>
        </div>
        <button className={`icon-btn like-btn ${liked ? 'is-active' : ''}`} onClick={() => toggleLike(track)} aria-label={likeLabel(liked)} aria-pressed={liked}>
          <IconHeart size={26} filled={liked} />
        </button>
      </div>
      <SeekBar />
      <div className="controls">
        <button className={`icon-btn ${shuffle ? 'is-active' : ''}`} onClick={() => player.setShuffle(!shuffle)} aria-label="Aleatorio" aria-pressed={shuffle}>
          <IconShuffle size={22} />
        </button>
        <button className="icon-btn" onClick={() => player.previous()} aria-label="Anterior">
          <IconPrev size={30} />
        </button>
        <button className="play-btn play-btn--lg" onClick={() => player.toggle()} aria-label={playing ? 'Pausar' : 'Reproducir'}>
          {status === 'loading' ? <span className="spinner spinner--dark" aria-hidden="true" /> : playing ? <IconPause size={30} /> : <IconPlay size={30} />}
        </button>
        <button className="icon-btn" onClick={() => player.next()} aria-label="Siguiente">
          <IconNext size={30} />
        </button>
        <button
          className={`icon-btn ${repeat !== 'off' ? 'is-active' : ''}`}
          onClick={() => player.cycleRepeat()}
          aria-label={repeat === 'off' ? 'Repetir: desactivado' : repeat === 'all' ? 'Repetir: toda la cola' : 'Repetir: una canción'}
        >
          <IconRepeat size={22} one={repeat === 'one'} />
        </button>
      </div>
      <div className="now__foot">
        <button className="icon-btn" onClick={() => ui.setPlayerTab('queue')} aria-label="Ver cola">
          <IconQueue size={22} />
        </button>
        <SleepTimer />
        <PocketButton />
        {track.permalink && (
          <a className="attribution" href={track.permalink} target="_blank" rel="noreferrer">
            Ver en YouTube
          </a>
        )}
      </div>
    </div>
  );
}

function QueueView() {
  const { queue, index, status } = usePlayer();
  const upcoming = queue.slice(index + 1);
  const current = queue[index];

  return (
    <div className="queue">
      {current && (
        <>
          <h2 className="queue__label">Sonando ahora</h2>
          <div className="queue__item is-current">
            <Artwork art={current.artwork} size="small" />
            <span className="queue__text">
              <span className="queue__title">{current.title}</span>
              <span className="queue__sub">{current.artist.name}</span>
            </span>
            {(status === 'playing' || status === 'loading') && <Equalizer />}
          </div>
        </>
      )}
      <h2 className="queue__label">A continuación {upcoming.length ? `(${upcoming.length})` : ''}</h2>
      {upcoming.length === 0 && <p className="queue__empty">No hay más canciones en la cola.</p>}
      <ol className="queue__list">
        {upcoming.map((t, i) => {
          const qi = index + 1 + i;
          return (
            <li key={`${t.id}-${qi}`} className="queue__item">
              <button className="queue__play" onClick={() => player.playAt(qi)} aria-label={`Reproducir ${t.title}`}>
                <Artwork art={t.artwork} size="small" />
                <span className="queue__text">
                  <span className="queue__title">{t.title}</span>
                  <span className="queue__sub">
                    {t.artist.name} · {formatTime(t.duration)}
                  </span>
                </span>
              </button>
              <button className="icon-btn" onClick={() => player.removeAt(qi)} aria-label={`Quitar ${t.title} de la cola`}>
                <IconClose size={18} />
              </button>
            </li>
          );
        })}
      </ol>
      {queue.length > 1 && (
        <button className="btn queue__save" onClick={() => ui.openPicker(queue, 'Mi cola')}>
          Guardar cola como playlist
        </button>
      )}
      {queue.length > 0 && (
        <button
          className="btn btn--ghost queue__clear"
          onClick={() => {
            player.clear();
            ui.closePlayer();
          }}
        >
          Vaciar cola
        </button>
      )}
    </div>
  );
}
