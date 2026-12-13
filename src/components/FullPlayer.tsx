import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useIsLiked } from '../library/store';
import { usePop } from './usePop';
import { likeLabel, toggleLike } from '../library/like';
import { TrackArt } from './Artwork';
import { PlayLoader } from './Mascot';
import { IconChevronDown, IconClose, IconHeart, IconMore, IconNext, IconPause, IconPlay, IconPrev, IconRepeat, IconShuffle } from './Icons';
import { SeekBar } from './SeekBar';
import { SleepTimer } from './SleepTimer';
import { formatTime } from './format';
import { ui, useUi } from './ui';
import { artistPath } from './TrackMenu';
import { directAudioUrl } from '../api/types';

export function FullPlayer() {
  const { playerOpen, playerTab } = useUi();
  const track = useCurrentTrack();
  const navigate = useNavigate();

  // La posición del vídeo depende de la pestaña (con «Cola» no hay portada).
  useEffect(() => {
    document.body.classList.toggle('fp-queue', playerOpen && playerTab === 'queue');
    return () => document.body.classList.remove('fp-queue');
  }, [playerOpen, playerTab]);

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
    navigate(artistPath(track.artist));
  };

  return (
    <div className="fullplayer" role="dialog" aria-modal="true" aria-label="Reproductor">
      <div className="fullplayer__top">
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
      </div>

      {/* El vídeo de YouTube flota donde digan --video-top / --video-right (styles.css), igual que al navegar. */}
      {playerTab === 'now' ? (
        <>
          <div className="fullplayer__mid">
            <div className="full-cover">
              <TrackArt track={track} size="large" eager />
            </div>
          </div>
          <div className="fullplayer__bottom">
            <NowInfo onArtist={goArtist} />
            <NowControls />
          </div>
        </>
      ) : (
        <div className="fullplayer__mid fullplayer__mid--queue">
          <NowInfo onArtist={goArtist} />
          <QueueView />
        </div>
      )}
    </div>
  );
}

/** Datos de la canción: título, artista y acciones. */
function NowInfo({ onArtist }: { onArtist: () => void }) {
  const track = useCurrentTrack()!;
  const { backend: activeBackend } = usePlayer();
  const liked = useIsLiked(track.id);
  const pop = usePop(liked, track.id);
  return (
    <div className="now-info">
      <div className="now-info__row">
        <div className="now-info__text">
          <h1 className="now__title">{track.title}</h1>
          <button className="now__artist" onClick={onArtist}>
            {track.artist.name}
          </button>
        </div>
        <button className={`icon-btn like-btn ${liked ? 'is-active' : ''} ${pop}`} onClick={() => toggleLike(track)} aria-label={likeLabel(liked)} aria-pressed={liked}>
          <IconHeart size={26} filled={liked} />
        </button>
      </div>
      <div className="now-info__extra">
        <span>{activeBackend === 'html' ? 'Audio directo' : 'YouTube'}</span>
        <SleepTimer />
        {track.permalink && (
          <a className="attribution" href={track.permalink} target="_blank" rel="noreferrer">
            {directAudioUrl(track) ? 'Ver fuente de audio' : 'Ver en YouTube'}
          </a>
        )}
      </div>
    </div>
  );
}

function NowControls() {
  const { status, shuffle, repeat } = usePlayer();
  const playing = status === 'playing' || status === 'loading';

  return (
    <div className="now">
      <SeekBar />
      <div className="controls">
        <button className={`icon-btn ${shuffle ? 'is-active' : ''}`} onClick={() => player.setShuffle(!shuffle)} aria-label="Aleatorio" aria-pressed={shuffle}>
          <IconShuffle size={22} />
        </button>
        <button className="icon-btn" onClick={() => player.previous()} aria-label="Anterior">
          <IconPrev size={30} />
        </button>
        <button className="play-btn play-btn--lg" onClick={() => player.toggle()} aria-label={playing ? 'Pausar' : 'Reproducir'}>
          {status === 'loading' ? <PlayLoader size={36} /> : playing ? <IconPause size={30} /> : <IconPlay size={30} />}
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
    </div>
  );
}

function QueueView() {
  const { queue, index } = usePlayer();
  const upcoming = queue.slice(index + 1);

  return (
    <div className="queue">
      <h2 className="queue__label">A continuación {upcoming.length ? `(${upcoming.length})` : ''}</h2>
      {upcoming.length === 0 && <p className="queue__empty">No hay más canciones en la cola.</p>}
      <ol className="queue__list">
        {upcoming.map((t, i) => {
          const qi = index + 1 + i;
          return (
            <li key={`${t.id}-${qi}`} className="queue__item">
              <button className="queue__play" onClick={() => player.playAt(qi)} aria-label={`Reproducir ${t.title}`}>
                <TrackArt track={t} size="small" />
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
