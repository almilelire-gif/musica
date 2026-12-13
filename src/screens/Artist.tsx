import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { youtube } from '../api/youtube';
import { DAY, HOUR, useQuery } from '../api/useQuery';
import { Artwork } from '../components/Artwork';
import { PlaylistCard, ReleaseCard, Section, Shelf } from '../components/Cards';
import { catalog, type ReleaseKind } from '../catalog/musicbrainz';
import { formatCount, plural } from '../components/format';
import { IconPlay, IconShuffle } from '../components/Icons';
import { EmptyState, ErrorState, SkeletonRows, Spinner } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { library, useLibrary } from '../library/store';
import { player } from '../player/usePlayer';
import { BackButton } from './PageHeader';

export function ArtistScreen() {
  const { id = '' } = useParams();
  const info = useQuery(`artist:${id}`, (s) => youtube.artist(id, s), { persistMs: 6 * HOUR });
  const uploadsId = info.data?.uploadsId;
  const tracks = useQuery(uploadsId ? `uploads:${uploadsId}` : null, (s) => youtube.playlistTracks(uploadsId!, 50, s, { dedupe: true }), { persistMs: 6 * HOUR });
  const playlists = useQuery(`artist-playlists:${id}`, (s) => youtube.artistPlaylists(id, s), { persistMs: 6 * HOUR });
  // Discografía del catálogo abierto (MusicBrainz): se busca cuando ya se conocen sus vídeos,
  // para reconocer al artista correcto entre homónimos.
  const titles = tracks.data?.map((t) => t.title);
  const disco = useQuery(info.data && titles ? `mb-artist:${id}` : null, (s) => catalog.findArtist(info.data!.name, id, titles!, s), { persistMs: DAY });
  const [kind, setKind] = useState<ReleaseKind | 'all'>('all');
  const lib = useLibrary();
  const [expanded, setExpanded] = useState(false);

  if (info.error) return <div className="page"><BackButton /><ErrorState error={info.error} onRetry={info.reload} /></div>;
  if (!info.data) return <div className="page"><BackButton /><Spinner /></div>;

  const a = info.data;
  const list = tracks.data ?? [];
  const following = lib.followedArtists.some((x) => x.id === a.id);
  const shown = expanded ? list : list.slice(0, 8);

  return (
    <div className="page page--artist">
      <div className="artist-cover" style={a.banner ? { backgroundImage: `url("${a.banner}")` } : undefined} aria-hidden="true" />
      <BackButton />
      <header className="hero hero--artist">
        <Artwork art={a.avatar} size="large" round className="hero__art hero__art--round" eager />
        <div className="hero__text">
          <h1 className="hero__title">{a.name}</h1>
          <span className="hero__meta">
            {a.subscribers !== undefined ? `${formatCount(a.subscribers)} suscriptores · ` : ''}
            {plural(a.videoCount, 'vídeo', 'vídeos')}
          </span>
        </div>
      </header>

      <div className="actions">
        <button className="play-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: false })} aria-label={`Reproducir ${a.name}`}>
          <IconPlay size={26} />
        </button>
        <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
        <button className={`btn btn--outline ${following ? 'is-active' : ''}`} onClick={() => library.toggleFollow(a)} aria-pressed={following}>
          {following ? 'Siguiendo' : 'Seguir'}
        </button>
      </div>

      <Section title="Lo último">
        {tracks.error ? (
          <ErrorState error={tracks.error} onRetry={tracks.reload} />
        ) : !tracks.data ? (
          <SkeletonRows count={5} />
        ) : list.length === 0 ? (
          <EmptyState title="Este canal no tiene canciones que se puedan reproducir aquí." />
        ) : (
          <>
            <div className="list">
              {shown.map((t, i) => (
                <TrackRow key={t.id} track={t} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
              ))}
            </div>
            {list.length > 8 && (
              <button className="btn btn--ghost" onClick={() => setExpanded((e) => !e)}>
                {expanded ? 'Ver menos' : `Ver todas (${list.length})`}
              </button>
            )}
          </>
        )}
      </Section>

      {disco.data && disco.data.releases.length > 0 && (
        <Section title="Discografía">
          {new Set(disco.data.releases.map((r) => r.kind)).size > 1 && (
            <div className="chips chips--tight" role="radiogroup" aria-label="Tipo de disco">
              {(['all', 'Álbum', 'EP', 'Single'] as const)
                .filter((k) => k === 'all' || disco.data!.releases.some((r) => r.kind === k))
                .map((k) => (
                  <button key={k} role="radio" aria-checked={kind === k} className={`chip ${kind === k ? 'is-active' : ''}`} onClick={() => setKind(k)}>
                    {k === 'all' ? 'Todo' : k === 'Álbum' ? 'Álbumes' : k === 'EP' ? 'EP' : 'Singles'}
                  </button>
                ))}
            </div>
          )}
          <Shelf>
            {disco.data.releases
              .filter((r) => kind === 'all' || r.kind === kind)
              .map((r) => (
                <ReleaseCard key={r.id} release={r} channelId={id} />
              ))}
          </Shelf>
        </Section>
      )}

      {playlists.data && playlists.data.length > 0 && (
        <Section title="Playlists">
          <Shelf>
            {playlists.data.map((p) => (
              <PlaylistCard key={p.id} playlist={p} />
            ))}
          </Shelf>
        </Section>
      )}

      {a.description && (
        <Section title="Información">
          <p className="bio">{a.description}</p>
        </Section>
      )}
      {a.permalink && (
        <p className="credit">
          <a href={a.permalink} target="_blank" rel="noreferrer">Ver canal en YouTube</a>
          {disco.data && (
            <>
              {' · Discografía de '}
              <a href={`https://musicbrainz.org/artist/${disco.data.id}`} target="_blank" rel="noreferrer">MusicBrainz</a>
            </>
          )}
        </p>
      )}
    </div>
  );
}
