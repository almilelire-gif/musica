import { useParams } from 'react-router-dom';
import { REGIONS, youtube } from '../api/youtube';
import { HOUR, useQuery } from '../api/useQuery';
import { TrackListPage } from './TrackListPage';

export function TopScreen() {
  const { region = 'ES' } = useParams();
  const label = REGIONS.find((r) => r.id === region)?.label ?? region;
  const chart = useQuery(`chart:${region}`, (s) => youtube.chart(region, s), { persistMs: 3 * HOUR });
  return (
    <TrackListPage
      title={`Top ${label}`}
      subtitle="Los vídeos musicales más vistos del momento en YouTube."
      tracks={chart.data}
      error={chart.error}
      onRetry={chart.reload}
      numbered
      emptyText="No hay lista disponible para este país ahora mismo."
    />
  );
}
