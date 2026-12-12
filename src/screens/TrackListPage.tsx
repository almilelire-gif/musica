import type { ReactNode } from 'react';
import type { Track } from '../api/types';
import { IconPlay, IconShuffle } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { player } from '../player/usePlayer';
import { BackButton } from './PageHeader';

interface Props {
  title: string;
  subtitle?: string;
  tracks?: Track[];
  error?: Error;
  onRetry?: () => void;
  numbered?: boolean;
  emptyText: string;
  /** Contenido extra entre la cabecera y la lista (p. ej. artistas). */
  children?: ReactNode;
  headerExtra?: ReactNode;
}

/** Página genérica de lista de canciones con reproducir / aleatorio. */
export function TrackListPage({ title, subtitle, tracks, error, onRetry, numbered, emptyText, children, headerExtra }: Props) {
  const list = tracks ?? [];
  return (
    <div className="page">
      <BackButton />
      <h1 className="page__title">{title}</h1>
      {subtitle && <p className="hint">{subtitle}</p>}
      {headerExtra}
      <div className="actions">
        <button className="play-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: false })} aria-label={`Reproducir ${title}`}>
          <IconPlay size={26} />
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
      </div>
      {children}
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : !tracks ? (
        <SkeletonRows />
      ) : list.length === 0 ? (
        <EmptyState title={emptyText} />
      ) : (
        <div className="list">
          {list.map((t, i) => (
            <TrackRow key={`${t.id}-${i}`} track={t} index={i} numbered={numbered} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </div>
      )}
    </div>
  );
}
