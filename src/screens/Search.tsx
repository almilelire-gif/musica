import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { audius, GENRES } from '../api/audius';
import { useQuery } from '../api/useQuery';
import { ArtistCard, PlaylistCard, Section, Shelf } from '../components/Cards';
import { IconClose, IconSearch } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { player } from '../player/usePlayer';

const GENRE_COLORS = ['#e8553f', '#2f7de1', '#8e44ad', '#16a085', '#d35400', '#c0392b', '#27ae60', '#e67e22', '#2c3e50', '#b03a75', '#1abc9c', '#7f8c3a', '#5d6dbe', '#a0522d', '#3d8f6b', '#9b5d2e'];

export function Search() {
  const [params, setParams] = useSearchParams();
  const urlQuery = params.get('q') ?? '';
  const [text, setText] = useState(urlQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  // La búsqueda va en la URL: al volver atrás se conservan los resultados.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const q = text.trim();
      if (q !== urlQuery) setParams(q ? { q } : {}, { replace: true });
    }, 350);
    return () => window.clearTimeout(t);
  }, [text, urlQuery, setParams]);

  const q = urlQuery.trim();
  const results = useQuery(q ? `search:${q}` : null, async (s) => {
    const [tracks, artists, playlists] = await Promise.all([
      audius.searchTracks(q, 20, s),
      audius.searchArtists(q, 10, s).catch(() => []),
      audius.searchPlaylists(q, 10, s).catch(() => []),
    ]);
    return { tracks, artists, playlists };
  });

  return (
    <div className="page">
      <h1 className="page__title">Buscar</h1>
      <form className="searchbox" role="search" onSubmit={(e) => { e.preventDefault(); inputRef.current?.blur(); }}>
        <IconSearch size={20} />
        <input
          ref={inputRef}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Canciones, artistas o playlists"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Buscar"
        />
        {text && (
          <button type="button" className="icon-btn" onClick={() => { setText(''); inputRef.current?.focus(); }} aria-label="Borrar búsqueda">
            <IconClose size={18} />
          </button>
        )}
      </form>

      {!q ? (
        <Section title="Explorar géneros">
          <div className="genre-grid">
            {GENRES.map((g, i) => (
              <Link key={g.id} to={`/genre/${encodeURIComponent(g.id)}`} className="genre-tile" style={{ background: GENRE_COLORS[i % GENRE_COLORS.length] }}>
                {g.label}
              </Link>
            ))}
          </div>
        </Section>
      ) : results.error ? (
        <ErrorState error={results.error} onRetry={results.reload} />
      ) : !results.data ? (
        <SkeletonRows />
      ) : !results.data.tracks.length && !results.data.artists.length && !results.data.playlists.length ? (
        <EmptyState title={`Sin resultados para «${q}»`} text="Prueba con otras palabras o revisa la ortografía." />
      ) : (
        <>
          {results.data.tracks.length > 0 && (
            <Section title="Canciones">
              <div className="list">
                {results.data.tracks.map((t, i) => (
                  <TrackRow key={t.id} track={t} onPlay={() => player.playQueue(results.data!.tracks, i)} />
                ))}
              </div>
            </Section>
          )}
          {results.data.artists.length > 0 && (
            <Section title="Artistas">
              <Shelf>
                {results.data.artists.map((a) => (
                  <ArtistCard key={a.id} artist={a} />
                ))}
              </Shelf>
            </Section>
          )}
          {results.data.playlists.length > 0 && (
            <Section title="Playlists y álbumes">
              <Shelf>
                {results.data.playlists.map((p) => (
                  <PlaylistCard key={p.id} playlist={p} />
                ))}
              </Shelf>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
