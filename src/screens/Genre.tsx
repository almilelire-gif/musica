import { useParams } from 'react-router-dom';
import { GENRES, youtube } from '../api/youtube';
import { DAY, useQuery } from '../api/useQuery';
import { ArtistCard, Section, Shelf } from '../components/Cards';
import { EmptyState } from '../components/States';
import { useRegion } from '../settings';
import { TrackListPage } from './TrackListPage';

export function GenreScreen() {
  const { genre = '' } = useParams();
  const region = useRegion();
  const g = GENRES.find((x) => x.id === genre);
  // Una búsqueda por género (100 unidades de cupo) que se guarda 24 h en el dispositivo.
  const res = useQuery(g ? `genre:${g.id}:${region}` : null, (s) => youtube.search(g!.query, region, s), { persistMs: DAY });

  if (!g) return <div className="page"><EmptyState title="Género no encontrado" /></div>;

  return (
    <TrackListPage title={g.label} tracks={res.data?.tracks} error={res.error} onRetry={res.reload} emptyText="No se encontraron canciones.">
      {res.data && res.data.artists.length > 0 && (
        <Section title="Artistas">
          <Shelf>
            {res.data.artists.map((a) => (
              <ArtistCard key={a.id} artist={a} />
            ))}
          </Shelf>
        </Section>
      )}
    </TrackListPage>
  );
}
