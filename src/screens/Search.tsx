import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GENRES, youtube } from '../api/youtube';
import { DAY, useQuery } from '../api/useQuery';
import { ArtistCard, PlaylistCard, Section, Shelf } from '../components/Cards';
import { IconClose, IconSearch } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows, SkeletonShelf } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { player } from '../player/usePlayer';
import { useRegion } from '../settings';

export const GENRE_COLORS = ['#e8553f', '#2f7de1', '#8e44ad', '#16a085', '#d35400', '#c0392b', '#27ae60', '#b03a75', '#2c3e50', '#e67e22', '#1abc9c', '#7f8c3a', '#5d6dbe', '#a0522d', '#3d8f6b', '#9b5d2e'];

export function Search() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const tab = params.get('tab') === 'playlists' ? 'playlists' : 'songs';
  const [text, setText] = useState(q);
  const inputRef = useRef<HTMLInputElement>(null);
  const region = useRegion();

  // Se busca al pulsar "Buscar" (no mientras se escribe): cada búsqueda gasta cupo diario compartido.
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    inputRef.current?.blur();
    setParams(value ? { q: value } : {});
  };

  const songs = useQuery(q ? `search:${region}:${q.toLowerCase()}` : null, (s) => youtube.search(q, region, s), { persistMs: DAY });
  const playlists = useQuery(q && tab === 'playlists' ? `search-pl:${region}:${q.toLowerCase()}` : null, (s) => youtube.searchPlaylists(q, region, s), { persistMs: DAY });

  const setTab = (t: 'songs' | 'playlists') => setParams(t === 'playlists' ? { q, tab: 'playlists' } : { q }, { replace: true });

  return (
    <div className="page">
      <h1 className="page__title">Buscar</h1>
      <form className="searchbox" role="search" onSubmit={submit}>
        <IconSearch size={20} />
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Canciones o artistas"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Buscar"
        />
        {text && (
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              setText('');
              inputRef.current?.focus();
            }}
            aria-label="Borrar"
          >
            <IconClose size={18} />
          </button>
        )}
        <button type="submit" className="searchbox__go">Buscar</button>
      </form>

      {!q ? (
        <Section title="Explorar géneros">
          <div className="genre-grid">
            {GENRES.map((g, i) => (
              <Link key={g.id} to={`/genre/${g.id}`} className="genre-tile" style={{ background: GENRE_COLORS[i % GENRE_COLORS.length] }}>
                {g.label}
              </Link>
            ))}
          </div>
        </Section>
      ) : (
        <>
          <div className="seg seg--inline search-tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'songs'} className={tab === 'songs' ? 'is-active' : ''} onClick={() => setTab('songs')}>
              Canciones
            </button>
            <button role="tab" aria-selected={tab === 'playlists'} className={tab === 'playlists' ? 'is-active' : ''} onClick={() => setTab('playlists')}>
              Playlists
            </button>
          </div>

          {tab === 'songs' ? (
            songs.error ? (
              <ErrorState error={songs.error} onRetry={songs.reload} />
            ) : !songs.data ? (
              <SkeletonRows />
            ) : !songs.data.tracks.length ? (
              <EmptyState title={`Sin resultados para «${q}»`} text="Prueba con otras palabras." />
            ) : (
              <>
                {songs.data.artists.length > 0 && (
                  <Section title="Artistas">
                    <Shelf>
                      {songs.data.artists.map((a) => (
                        <ArtistCard key={a.id} artist={a} />
                      ))}
                    </Shelf>
                  </Section>
                )}
                <Section title="Canciones">
                  <div className="list">
                    {songs.data.tracks.map((t, i) => (
                      <TrackRow key={t.id} track={t} onPlay={() => player.playQueue(songs.data!.tracks, i, { shuffle: false })} />
                    ))}
                  </div>
                </Section>
              </>
            )
          ) : playlists.error ? (
            <ErrorState error={playlists.error} onRetry={playlists.reload} />
          ) : !playlists.data ? (
            <SkeletonShelf />
          ) : !playlists.data.length ? (
            <EmptyState title={`No hay playlists para «${q}»`} />
          ) : (
            <div className="grid">
              {playlists.data.map((p) => (
                <PlaylistCard key={p.id} playlist={p} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
