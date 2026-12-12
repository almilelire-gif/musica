import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { audius, GENRES } from '../api/audius';
import type { TrendingTime } from '../api/types';
import { useQuery } from '../api/useQuery';
import { IconPlay, IconShuffle } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { player } from '../player/usePlayer';
import { BackButton } from './PageHeader';

const TIMES: { id: TrendingTime; label: string }[] = [
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
  { id: 'year', label: 'Año' },
  { id: 'allTime', label: 'Siempre' },
];

export function GenreScreen() {
  const { genre = '' } = useParams();
  const [time, setTime] = useState<TrendingTime>('week');
  const label = GENRES.find((g) => g.id === genre)?.label ?? genre;
  const tracks = useQuery(`genre:${genre}:${time}`, (s) => audius.trendingTracks({ genre, time, limit: 50 }, s));
  const list = tracks.data ?? [];

  return (
    <div className="page">
      <BackButton />
      <h1 className="page__title">{label}</h1>
      <div className="seg seg--inline" role="tablist" aria-label="Periodo">
        {TIMES.map((t) => (
          <button key={t.id} role="tab" aria-selected={time === t.id} className={time === t.id ? 'is-active' : ''} onClick={() => setTime(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="play-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: false })} aria-label={`Reproducir ${label}`}>
          <IconPlay size={26} />
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
      </div>
      {tracks.error ? (
        <ErrorState error={tracks.error} onRetry={tracks.reload} />
      ) : !tracks.data ? (
        <SkeletonRows />
      ) : list.length === 0 ? (
        <EmptyState title="No hay canciones en tendencia para este género y periodo." />
      ) : (
        <div className="list">
          {list.map((t, i) => (
            <TrackRow key={t.id} track={t} index={i} numbered onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </div>
      )}
    </div>
  );
}
