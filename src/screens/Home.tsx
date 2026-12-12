import { Link } from 'react-router-dom';
import { GENRES, REGIONS, youtube } from '../api/youtube';
import { diversify, without } from '../api/dedupe';
import type { Track } from '../api/types';
import { HOUR, useQuery } from '../api/useQuery';
import { Section, Shelf, TrackCard } from '../components/Cards';
import { ErrorState, SkeletonShelf } from '../components/States';
import { IconHeart } from '../components/Icons';
import { plural } from '../components/format';
import { useLibrary } from '../library/store';
import { player } from '../player/usePlayer';
import { setRegion, useRegion } from '../settings';
import { GENRE_COLORS } from './Search';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 14) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

const regionLabel = (id: string) => REGIONS.find((r) => r.id === id)?.label ?? id;

/** Estantería con lo más visto de un país (1 unidad de cupo; se guarda 3 h). */
function useChart(region: string) {
  return useQuery(`chart:${region}`, (s) => youtube.chart(region, s), { persistMs: 3 * HOUR });
}

/**
 * Estantería con lo más visto de un país (1 unidad de cupo; se guarda 3 h).
 * `exclude`: canciones que ya salen más arriba, para no repetirlas. Como mucho 2 seguidas del mismo artista.
 */
function ChartShelf({ region, title, exclude }: { region: string; title: string; exclude?: Track[] }) {
  const raw = useChart(region);
  const list = raw.data ? diversify(exclude ? without(raw.data, exclude) : raw.data) : undefined;
  const chart = { ...raw, data: list };
  return (
    <Section title={title} action={<Link className="link-btn" to={`/top/${region}`}>Ver todo</Link>}>
      {chart.error ? (
        <ErrorState error={chart.error} onRetry={chart.reload} />
      ) : !chart.data ? (
        <SkeletonShelf />
      ) : (
        <Shelf>
          {chart.data.slice(0, 20).map((t, i) => (
            <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(chart.data!, i, { shuffle: false })} />
          ))}
        </Shelf>
      )}
    </Section>
  );
}

export function Home() {
  const region = useRegion();
  const { recents, likedTracks } = useLibrary();
  const others = ['PR', 'MX', 'CO', 'US', 'AR'].filter((r) => r !== region).slice(0, 2);
  // Lo que ya sale en tu país no se repite en los demás países.
  const main = useChart(region).data;
  const first = useChart(others[0]).data;

  return (
    <div className="page">
      <h1 className="page__title">{greeting()}</h1>

      <div className="chips" role="radiogroup" aria-label="País">
        {REGIONS.map((r) => (
          <button key={r.id} role="radio" aria-checked={r.id === region} className={`chip ${r.id === region ? 'is-active' : ''}`} onClick={() => setRegion(r.id)}>
            {r.label}
          </button>
        ))}
      </div>

      {likedTracks.length > 0 && (
        <Link to="/liked" className="liked-tile liked-tile--home">
          <span className="liked-tile__icon"><IconHeart size={24} filled /></span>
          <span>
            <span className="liked-tile__title">Tus me gusta</span>
            <span className="liked-tile__sub">{plural(likedTracks.length, 'canción', 'canciones')}</span>
          </span>
        </Link>
      )}

      {recents.length > 0 && (
        <Section title="Escuchado recientemente">
          <Shelf>
            {recents.slice(0, 12).map((t, i) => (
              <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(recents, i, { shuffle: false })} />
            ))}
          </Shelf>
        </Section>
      )}

      <ChartShelf region={region} title={`Lo más escuchado en ${regionLabel(region)}`} />

      <Section title="Géneros">
        <div className="genre-grid">
          {GENRES.slice(0, 8).map((g, i) => (
            <Link key={g.id} to={`/genre/${g.id}`} className="genre-tile" style={{ background: GENRE_COLORS[i % GENRE_COLORS.length] }}>
              {g.label}
            </Link>
          ))}
        </div>
        <Link to="/search" className="link-btn more-link">Todos los géneros</Link>
      </Section>

      {others.map((r, i) => (
        <ChartShelf key={r} region={r} title={`Lo más escuchado en ${regionLabel(r)}`} exclude={[...(main ?? []), ...(i > 0 ? first ?? [] : [])]} />
      ))}

      <p className="credit">
        Música y vídeos de YouTube. Musica no aloja ningún archivo. <Link to="/privacy">Privacidad y condiciones</Link> · <Link to="/settings">Ajustes</Link>
      </p>
    </div>
  );
}
