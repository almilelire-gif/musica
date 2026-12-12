import { Link, useParams } from 'react-router-dom';
import { audius } from '../api/audius';
import { useQuery } from '../api/useQuery';
import { Artwork } from '../components/Artwork';
import { formatTotal, plural } from '../components/format';
import { IconHeart, IconPause, IconPlay, IconShuffle } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows, Spinner } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { library, useLibrary } from '../library/store';
import { player, usePlayer } from '../player/usePlayer';
import { BackButton } from './PageHeader';

export function PlaylistScreen() {
  const { id = '' } = useParams();
  const info = useQuery(`playlist:${id}`, (s) => audius.playlist(id, s));
  const tracks = useQuery(`playlist-tracks:${id}`, (s) => audius.playlistTracks(id, s));
  const lib = useLibrary();
  const { queue, index, status } = usePlayer();

  if (info.error) return <div className="page"><BackButton /><ErrorState error={info.error} onRetry={info.reload} /></div>;
  if (!info.data) return <div className="page"><BackButton /><Spinner /></div>;

  const p = info.data;
  const list = tracks.data ?? [];
  const saved = lib.savedPlaylists.some((x) => x.id === p.id);
  const total = list.reduce((acc, t) => acc + t.duration, 0);
  // ¿La cola actual viene de esta playlist?
  const isThisPlaying = list.length > 0 && queue[index] && list.some((t) => t.id === queue[index].id) && (status === 'playing' || status === 'loading');

  return (
    <div className="page">
      <BackButton />
      <header className="hero">
        <Artwork art={p.artwork} size="large" className="hero__art" eager />
        <div className="hero__text">
          <span className="hero__kind">{p.isAlbum ? 'Álbum' : 'Playlist'}</span>
          <h1 className="hero__title">{p.name}</h1>
          <Link className="hero__owner" to={`/artist/${p.owner.id}`}>{p.owner.name}</Link>
          <span className="hero__meta">
            {plural(list.length || p.trackCount, 'canción', 'canciones')}{total ? ` · ${formatTotal(total)}` : ''}
          </span>
        </div>
      </header>
      {p.description && <p className="hero__desc">{p.description}</p>}

      <div className="actions">
        <button
          className="play-btn"
          disabled={!list.length}
          onClick={() => (isThisPlaying ? player.pause() : player.playQueue(list, 0, { shuffle: false }))}
          aria-label={isThisPlaying ? 'Pausar' : 'Reproducir playlist'}
        >
          {isThisPlaying ? <IconPause size={26} /> : <IconPlay size={26} />}
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
        <button className={`icon-btn ${saved ? 'is-active' : ''}`} onClick={() => library.toggleSavePlaylist(p)} aria-label={saved ? 'Quitar de tu biblioteca' : 'Guardar en tu biblioteca'} aria-pressed={saved}>
          <IconHeart size={24} filled={saved} />
        </button>
      </div>

      {tracks.error ? (
        <ErrorState error={tracks.error} onRetry={tracks.reload} />
      ) : !tracks.data ? (
        <SkeletonRows />
      ) : list.length === 0 ? (
        <EmptyState title="Esta playlist no tiene canciones disponibles." />
      ) : (
        <div className="list">
          {list.map((t, i) => (
            <TrackRow key={`${t.id}-${i}`} track={t} index={i} numbered={p.isAlbum} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </div>
      )}
    </div>
  );
}
