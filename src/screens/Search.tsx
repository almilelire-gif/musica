import { genreStyle } from '../components/genres';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GENRES, youtube } from '../api/youtube';
import { DAY, useQuery } from '../api/useQuery';
import { searches, useSearches } from '../library/searches';
import { ArtistCard, PlaylistCard, Section, Shelf, ReleaseCard } from '../components/Cards';
import { catalog } from '../catalog/musicbrainz';
import { compact, primaryArtist } from '../api/dedupe';
import { IconClose, IconSearch } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows, SkeletonShelf } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { player } from '../player/usePlayer';
import { useRegion } from '../settings';
import { searchAudius } from '../api/audius';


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
    if (value) searches.add(value);
    setParams(value ? { q: value } : {});
  };
  const recent = useSearches();
  const repeat = (value: string) => {
    setText(value);
    searches.add(value);
    setParams({ q: value });
  };

  const songs = useQuery(q ? `search:${region}:${q.toLowerCase()}` : null, (s) => youtube.search(q, region, s), { persistMs: DAY });
  const direct = useQuery(q && tab === 'songs' ? `audius-search:${q.toLowerCase()}` : null, (s) => searchAudius(q, s), { persistMs: DAY });
  const playlists = useQuery(q && tab === 'playlists' ? `search-pl:${region}:${q.toLowerCase()}` : null, (s) => youtube.searchPlaylists(q, region, s), { persistMs: DAY });

  // Discos del catálogo abierto (no gasta cupo de YouTube; si falla, simplemente no se muestran).
  // Si se ha buscado un artista, sus discos; si no, los discos cuyo título coincide.
  const top = tab === 'songs' ? songs.data?.artists[0] : undefined;
  const topTitles = top ? songs.data!.tracks.filter((t) => t.artist.id === top.id).map((t) => t.title) : [];
  const disco = useQuery(top ? `mb-artist:${top.id}` : null, (s) => catalog.findArtist(top!.name, top!.id, topTitles, s), { persistMs: DAY });
  const titled = useQuery(q && tab === 'songs' && songs.data && !top ? `mb-search:${q.toLowerCase()}` : null, (s) => catalog.searchReleases(q, s), { persistMs: DAY });
  const releases = top ? disco.data?.releases.slice(0, 15) : titled.data;
  const channelFor = (name: string) => songs.data?.artists.find((a) => compact(a.name) === compact(primaryArtist(name)))?.id;
  const combinedTracks = [...(direct.data ?? []), ...(songs.data?.tracks ?? [])].filter((track, index, all) =>
    all.findIndex((other) => other.id === track.id) === index,
  );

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

      {!q && recent.length > 0 && (
        <Section title="Búsquedas recientes" action={<button className="link-btn" onClick={() => searches.clear()}>Borrar</button>}>
          <div className="recent-searches">
            {recent.map((r) => (
              <span key={r} className="recent-search">
                <button className="recent-search__go" onClick={() => repeat(r)}>
                  {r}
                </button>
                <button className="recent-search__x" onClick={() => searches.remove(r)} aria-label={`Quitar «${r}» del historial`}>
                  <IconClose size={14} />
                </button>
              </span>
            ))}
          </div>
        </Section>
      )}

      {!q ? (
        <Section title="Explorar géneros">
          <div className="genre-grid">
            {GENRES.map((g, i) => (
              <Link key={g.id} to={`/genre/${g.id}`} className="genre-tile" style={{ background: genreStyle(i).bg, color: genreStyle(i).ink }}>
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
                {releases && releases.length > 0 && (
                  <Section title={top ? `Discos de ${top.name}` : 'Discos'}>
                    <Shelf>
                      {releases.map((r) => (
                        <ReleaseCard key={r.id} release={r} channelId={top?.id ?? channelFor(r.artist)} showArtist={!top} />
                      ))}
                    </Shelf>
                  </Section>
                )}
                {direct.data && direct.data.length > 0 && (
                  <Section title="Audio directo (Audius)">
                    <div className="list">
                      {direct.data.map((track, i) => (
                        <TrackRow key={track.id} track={track} onPlay={() => player.playQueue(direct.data!, i, { shuffle: false })} />
                      ))}
                    </div>
                  </Section>
                )}
                <Section title="Canciones en YouTube">
                  <div className="list">
                    {songs.data.tracks.map((t) => {
                      const queueIndex = combinedTracks.findIndex((other) => other.id === t.id);
                      return (
                        <TrackRow
                          key={t.id}
                          track={t}
                          onPlay={() => player.playQueue(combinedTracks, queueIndex >= 0 ? queueIndex : 0, { shuffle: false })}
                        />
                      );
                    })}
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
