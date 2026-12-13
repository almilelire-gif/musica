import { Link, useParams, useSearchParams } from 'react-router-dom';
import { DAY, useQuery } from '../api/useQuery';
import { catalog } from '../catalog/musicbrainz';
import { Artwork } from '../components/Artwork';
import { formatTotal, plural } from '../components/format';
import { IconListAdd, IconPause, IconPlay, IconShuffle } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows, Spinner } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { ui } from '../components/ui';
import { player, usePlayer } from '../player/usePlayer';
import { BackButton } from './PageHeader';

/**
 * Un disco del catálogo (MusicBrainz) con todas sus canciones. Al tocar una, se busca su vídeo
 * oficial en YouTube y suena con el reproductor de YouTube, como el resto de la app.
 */
export function AlbumScreen() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const channelId = params.get('a') ?? '';
  const q = useQuery(`mb-album:${id}`, (s) => catalog.album(id, channelId, s), { persistMs: DAY });
  const { queue, index, status } = usePlayer();

  if (q.error) return <div className="page"><BackButton /><ErrorState error={q.error} onRetry={q.reload} /></div>;
  if (!q.data) return <div className="page"><BackButton /><Spinner /></div>;

  const a = q.data;
  const list = a.tracks;
  const total = list.reduce((acc, t) => acc + t.duration, 0);
  const isThisPlaying = !!queue[index] && list.some((t) => t.id === queue[index].id) && (status === 'playing' || status === 'loading');
  const year = a.date?.slice(0, 4);

  return (
    <div className="page">
      <BackButton />
      <header className="hero">
        <Artwork art={a.cover} size="large" className="hero__art" eager />
        <div className="hero__text">
          <span className="hero__kind">{a.kind}</span>
          <h1 className="hero__title">{a.title}</h1>
          {channelId ? (
            <Link className="hero__owner" to={`/artist/${channelId}`}>{a.artist}</Link>
          ) : (
            <Link className="hero__owner" to={`/search?q=${encodeURIComponent(a.artist)}`}>{a.artist}</Link>
          )}
          <span className="hero__meta">
            {[year, plural(list.length, 'canción', 'canciones'), total ? formatTotal(total) : ''].filter(Boolean).join(' · ')}
          </span>
        </div>
      </header>

      <div className="actions">
        <button className="play-btn" disabled={!list.length} onClick={() => (isThisPlaying ? player.pause() : player.playQueue(list, 0, { shuffle: false }))} aria-label={isThisPlaying ? 'Pausar' : 'Reproducir disco'}>
          {isThisPlaying ? <IconPause size={26} /> : <IconPlay size={26} />}
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => ui.openPicker(list, a.title)} aria-label="Añadir a una playlist" title="Añadir a una playlist">
          <IconListAdd size={24} />
        </button>
      </div>

      {!list.length ? (
        <EmptyState title="Este disco no tiene canciones en el catálogo." />
      ) : q.loading && !q.data ? (
        <SkeletonRows />
      ) : (
        <div className="list">
          {list.map((t, i) => (
            <TrackRow key={`${t.id}-${i}`} track={t} index={i} numbered onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </div>
      )}

      <p className="credit">
        Datos de <a href={`https://musicbrainz.org/release-group/${a.id}`} target="_blank" rel="noreferrer">MusicBrainz</a> · portada de{' '}
        <a href="https://coverartarchive.org" target="_blank" rel="noreferrer">Cover Art Archive</a>. Cada canción suena con su vídeo oficial de YouTube.
      </p>
    </div>
  );
}
