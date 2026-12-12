import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Track } from '../api/types';
import { useMix, useRadio, useReleases } from '../api/useDiscover';
import { IconListAdd } from '../components/Icons';
import { ui } from '../components/ui';
import { monthKey, summarize, useStats } from '../library/stats';
import { library } from '../library/store';
import { shareLink } from '../library/share';
import { player } from '../player/usePlayer';
import { Artwork } from '../components/Artwork';
import { EmptyState } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { BackButton } from './PageHeader';
import { TrackListPage } from './TrackListPage';

function SaveButton({ tracks, name }: { tracks?: Track[]; name: string }) {
  if (!tracks?.length) return null;
  return (
    <button className="btn save-list" onClick={() => ui.openPicker(tracks, name)}>
      <IconListAdd size={18} /> Guardar como playlist
    </button>
  );
}

export function MixScreen() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const name = params.get('n') ?? 'tu artista';
  const mix = useMix(id, name);
  return (
    <TrackListPage
      title={`Mezcla de ${name}`}
      subtitle={`Lo mejor de ${name} con canciones que te gustan. Cambia cada día.`}
      tracks={mix.data}
      error={mix.error}
      onRetry={mix.reload}
      emptyText="No hemos encontrado canciones para esta mezcla."
      headerExtra={<SaveButton tracks={mix.data} name={`Mezcla de ${name}`} />}
    />
  );
}

export function RadioScreen() {
  const { id = '' } = useParams();
  const r = useRadio(id);
  const title = r.seed ? `Radio de «${r.seed.title}»` : 'Radio';
  return (
    <TrackListPage
      title={title}
      subtitle={r.seed ? `${r.seed.artist.name}, lo que suena en tu país y tus me gusta.` : undefined}
      tracks={r.data}
      error={r.error}
      onRetry={r.reload}
      emptyText="No hemos podido preparar esta radio."
      headerExtra={<SaveButton tracks={r.data} name={title} />}
    />
  );
}

export function ReleasesScreen() {
  const rel = useReleases();
  return (
    <TrackListPage
      title="Novedades de tus artistas"
      subtitle="Lo que han publicado en los últimos dos meses los artistas que sigues y escuchas."
      tracks={rel.data ?? (rel.error ? undefined : rel.data)}
      error={rel.error}
      onRetry={rel.reload}
      emptyText="Tus artistas no han publicado nada estos dos meses. Sigue a más artistas para ver aquí sus estrenos."
    />
  );
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;

/** «Tu mes en musica»: lo que más has escuchado, calculado en el dispositivo. */
export function SummaryScreen() {
  const all = useStats();
  const now = new Date();
  const year = String(now.getFullYear());
  const months = Object.keys(all).filter((k) => all[k].plays > 0).sort().reverse();
  const [sel, setSel] = useState<string>(months.includes(monthKey(now)) ? monthKey(now) : months[0] ?? monthKey(now));
  const keys = sel === year ? months.filter((k) => k.startsWith(year)) : [sel];
  const s = summarize(all, keys);
  const period = sel === year ? year : monthName(sel);
  const label = `tu ${period}`;
  const top = s.topTracks.map((x) => x.track);

  const share = async () => {
    const lines = [`Mi ${period} en musica: ${s.minutes} minutos, ${s.songs} canciones.`];
    if (s.topArtists[0]) lines.push(`Artista: ${s.topArtists[0].name}.`);
    if (top[0]) lines.push(`Canción: ${top[0].title} (${top[0].artist.name}).`);
    const text = lines.join(' ');
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        /* cancelado: copiar */
      }
    }
    const msg = await shareLink(text, location.href.split('#')[0]);
    if (msg) player.notify('Resumen copiado');
  };

  return (
    <div className="page summary">
      <BackButton />
      <h1 className="page__title summary__title">Así ha sonado {label}</h1>
      <div className="chips" role="radiogroup" aria-label="Periodo">
        {months.filter((k) => k.startsWith(year)).map((k) => (
          <button key={k} role="radio" aria-checked={sel === k} className={`chip ${sel === k ? 'is-active' : ''}`} onClick={() => setSel(k)}>
            {monthName(k)}
          </button>
        ))}
        {months.length > 1 && (
          <button role="radio" aria-checked={sel === year} className={`chip ${sel === year ? 'is-active' : ''}`} onClick={() => setSel(year)}>
            Todo {year}
          </button>
        )}
      </div>

      {s.plays === 0 ? (
        <EmptyState title="Aún no hay nada que contar" text="Escucha música y vuelve aquí: contamos cada canción a partir de 30 segundos.">
          <Link className="btn btn--primary" to="/">
            Ir a Inicio
          </Link>
        </EmptyState>
      ) : (
        <>
          <div className="summary__stats">
            <div className="stat">
              <span className="stat__value">{s.minutes ? s.minutes.toLocaleString('es') : '<1'}</span>
              <span className="stat__label">minutos escuchados</span>
            </div>
            <div className="stat">
              <span className="stat__value">{s.songs.toLocaleString('es')}</span>
              <span className="stat__label">canciones distintas</span>
            </div>
          </div>

          {s.topArtists.length > 0 && (
            <section className="section">
              <h2 className="section__title">Tus artistas</h2>
              <ol className="top-artists">
                {s.topArtists.map((a, i) => (
                  <li key={a.name} className={i === 0 ? 'is-first' : ''}>
                    <Link to={`/artist/${a.id}`}>
                      <span className="top-artists__name">{a.name}</span>
                      <span className="top-artists__plays">{a.plays === 1 ? '1 escucha' : `${a.plays} escuchas`}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {top.length > 0 && (
            <section className="section">
              <h2 className="section__title">Tus canciones</h2>
              {top[0] && (
                <button className="summary__hero" onClick={() => player.playQueue(top, 0, { shuffle: false })} aria-label={`Reproducir ${top[0].title}`}>
                  <Artwork art={top[0].artwork} size="large" />
                  <span>
                    <span className="summary__hero-title">{top[0].title}</span>
                    <span className="summary__hero-sub">
                      {top[0].artist.name}, {s.topTracks[0].plays === 1 ? '1 vez' : `${s.topTracks[0].plays} veces`}
                    </span>
                  </span>
                </button>
              )}
              <div className="list">
                {top.slice(1).map((t, i) => (
                  <TrackRow key={t.id} track={t} index={i + 1} ranked onPlay={() => player.playQueue(top, i + 1, { shuffle: false })} />
                ))}
              </div>
            </section>
          )}

          <div className="actions summary__actions">
            <button className="btn btn--primary" onClick={() => { const id = library.createPlaylist(`Lo más escuchado de ${period}`, top); player.notify('Playlist creada en tu biblioteca'); location.hash = `#/my/${id}`; }}>
              Crear playlist con estas canciones
            </button>
            <button className="btn" onClick={share}>
              Compartir
            </button>
          </div>
        </>
      )}
    </div>
  );
}
