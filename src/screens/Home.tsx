import { Link } from 'react-router-dom';
import { audius, GENRES } from '../api/audius';
import { useQuery } from '../api/useQuery';
import { PlaylistCard, Section, Shelf, TrackCard } from '../components/Cards';
import { ErrorState, SkeletonRows, SkeletonShelf } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { useLibrary } from '../library/store';
import { player } from '../player/usePlayer';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 14) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

export function Home() {
  const trending = useQuery('trending:week', (s) => audius.trendingTracks({ time: 'week', limit: 30 }, s));
  const playlists = useQuery('playlists:trending:week', (s) => audius.trendingPlaylists({ time: 'week', limit: 20 }, s));
  const underground = useQuery('underground', (s) => audius.undergroundTracks(20, s));
  const { recents } = useLibrary();

  return (
    <div className="page">
      <h1 className="page__title">{greeting()}</h1>

      <div className="chips" role="list" aria-label="Géneros">
        {GENRES.slice(0, 10).map((g) => (
          <Link role="listitem" key={g.id} to={`/genre/${encodeURIComponent(g.id)}`} className="chip">
            {g.label}
          </Link>
        ))}
      </div>

      {recents.length > 0 && (
        <Section title="Escuchado recientemente">
          <Shelf>
            {recents.slice(0, 12).map((t, i) => (
              <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(recents, i)} />
            ))}
          </Shelf>
        </Section>
      )}

      <Section title="Tendencias de la semana">
        {trending.error ? (
          <ErrorState error={trending.error} onRetry={trending.reload} />
        ) : !trending.data ? (
          <SkeletonShelf />
        ) : (
          <Shelf>
            {trending.data.map((t, i) => (
              <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(trending.data!, i)} />
            ))}
          </Shelf>
        )}
      </Section>

      <Section title="Playlists populares">
        {playlists.error ? (
          <ErrorState error={playlists.error} onRetry={playlists.reload} />
        ) : !playlists.data ? (
          <SkeletonShelf />
        ) : (
          <Shelf>
            {playlists.data.map((p) => (
              <PlaylistCard key={p.id} playlist={p} />
            ))}
          </Shelf>
        )}
      </Section>

      <Section title="Descubrimientos underground">
        {underground.error ? (
          <ErrorState error={underground.error} onRetry={underground.reload} />
        ) : !underground.data ? (
          <SkeletonRows count={5} />
        ) : (
          <div className="list">
            {underground.data.slice(0, 10).map((t, i) => (
              <TrackRow key={t.id} track={t} onPlay={() => player.playQueue(underground.data!, i)} />
            ))}
          </div>
        )}
      </Section>

      <p className="credit">
        Música de artistas independientes vía{' '}
        <a href="https://audius.co" target="_blank" rel="noreferrer">
          Audius
        </a>
        .
      </p>
    </div>
  );
}
