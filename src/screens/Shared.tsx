import { useNavigate, useSearchParams } from 'react-router-dom';
import { youtube } from '../api/youtube';
import { HOUR, useQuery } from '../api/useQuery';
import { formatTotal, plural } from '../components/format';
import { IconPlay, IconShuffle } from '../components/Icons';
import { PlaylistCover } from '../components/PlaylistCover';
import { EmptyState, ErrorState, SkeletonRows } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { library } from '../library/store';
import { parseShared } from '../library/share';
import { player } from '../player/usePlayer';
import { BackButton } from './PageHeader';

/** Playlist que alguien ha compartido con un enlace. */
export function SharedScreen() {
  const [params] = useSearchParams();
  const { name, ids } = parseShared(params);
  const navigate = useNavigate();
  const key = ids.join(',');
  const res = useQuery(ids.length ? `shared:${key}` : null, async (s) => {
    const map = await youtube.refreshTracks(ids, s);
    return ids.map((id) => map.get(id)).filter((t) => !!t) as NonNullable<ReturnType<typeof map.get>>[];
  }, { persistMs: 6 * HOUR });
  const list = res.data ?? [];
  const total = list.reduce((a, t) => a + t.duration, 0);

  const save = () => {
    const id = library.createPlaylist(name, list);
    player.notify(`«${name}» guardada en tus playlists`);
    navigate(`/my/${id}`);
  };

  return (
    <div className="page">
      <BackButton />
      <header className="hero">
        <PlaylistCover tracks={list} className="hero__art" />
        <div className="hero__text">
          <span className="hero__kind">Playlist compartida</span>
          <h1 className="hero__title">{name}</h1>
          <span className="hero__meta">
            {plural(list.length || ids.length, 'canción', 'canciones')}
            {total ? `, ${formatTotal(total)}` : ''}
          </span>
        </div>
      </header>
      <div className="actions">
        <button className="play-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: false })} aria-label="Reproducir playlist">
          <IconPlay size={26} />
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
        <button className="btn btn--primary" disabled={!list.length} onClick={save}>
          Guardar en mis playlists
        </button>
      </div>
      {!ids.length ? (
        <EmptyState title="Este enlace no tiene canciones" />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={res.reload} />
      ) : !res.data ? (
        <SkeletonRows />
      ) : (
        <div className="list">
          {list.map((t, i) => (
            <TrackRow key={`${t.id}-${i}`} track={t} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </div>
      )}
    </div>
  );
}
