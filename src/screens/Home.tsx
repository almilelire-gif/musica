import { useState } from 'react';
import { Link } from 'react-router-dom';
import { GENRES, REGIONS, youtube } from '../api/youtube';
import { diversify, without } from '../api/dedupe';
import type { Track } from '../api/types';
import { HOUR, useQuery } from '../api/useQuery';
import { Artwork } from '../components/Artwork';
import { Section, Shelf, TrackCard } from '../components/Cards';
import { ErrorState, SkeletonShelf } from '../components/States';
import { IconHeart, IconPlay, IconSettings } from '../components/Icons';
import { plural } from '../components/format';
import { genreStyle } from '../components/genres';
import { TrackRow } from '../components/TrackRow';
import { useLibrary } from '../library/store';
import { player } from '../player/usePlayer';
import { MascotMark } from '../components/Mascot';
import { useReleases, useTaste } from '../api/useDiscover';
import { monthKey, useStats } from '../library/stats';
import { monthName } from './Discover';
import { useRegion } from '../settings';
import { useCover } from '../catalog/covers';

const regionLabel = (id: string) => REGIONS.find((r) => r.id === id)?.label ?? id;

function useChart(region: string) {
  return useQuery(`chart:${region}`, (s) => youtube.chart(region, s), { persistMs: 3 * HOUR });
}

const greeting = (h: number) => (h >= 6 && h < 13 ? 'Buenos días' : h >= 13 && h < 21 ? 'Buenas tardes' : 'Buenas noches');

/**
 * Cabecera de Inicio, todo en una fila: la mascota (la marca) en su pegatina, lo que te dice
 * en un bocadillo y los ajustes. El país se elige en Ajustes.
 */
function TopBar() {
  const all = useStats();
  const plays = all[monthKey()]?.plays ?? 0;
  const hello = greeting(new Date().getHours());
  return (
    <header className="topbar">
      <h1 className="visually-hidden">Mile</h1>
      <MascotMark size={34} className="topbar__mascot" />
      <p className="topbar__bubble">
        {plays > 0 ? (
          <>
            {hello}. Este mes llevas {plural(plays, 'canción', 'canciones')}. <Link to="/summary">Ver tu mes</Link>
          </>
        ) : (
          <>{hello}. Dale al nº 1 y arrancamos.</>
        )}
      </p>
      <Link to="/settings" className="icon-btn topbar__settings" aria-label="Ajustes">
        <IconSettings size={24} />
      </Link>
    </header>
  );
}

/** La portada oficial del nº 1, pegada sobre la miniatura del vídeo (si se conoce y carga). */
function HeroCover({ track }: { track: Track }) {
  const cover = useCover(track);
  const [failed, setFailed] = useState('');
  const src = cover?.medium;
  if (!src || failed === src) return null;
  return (
    <span className="hero-track__cover" aria-hidden="true">
      <img src={src} alt="" decoding="async" referrerPolicy="no-referrer" draggable={false} onError={() => setFailed(src)} />
    </span>
  );
}

/**
 * El top del país: el nº 1 en grande y del 2 al 6 con su número.
 * La lista se reproduce en orden desde la canción que toques.
 */
function ChartTop({ region }: { region: string }) {
  const chart = useChart(region);
  const list = chart.data;
  const label = regionLabel(region);
  const play = (i: number) => list && player.playQueue(list, i, { shuffle: false });

  return (
    <section className="section chart-top" aria-label={`Lo más escuchado en ${label}`}>
      <div className="section__head">
        <h2 className="section__title">Lo más escuchado en {label}</h2>
        <Link className="link-btn" to={`/top/${region}`}>
          Ver el top
        </Link>
      </div>
      {chart.error ? (
        <ErrorState error={chart.error} onRetry={chart.reload} />
      ) : !list ? (
        <div className="skeleton skeleton--hero" />
      ) : list.length === 0 ? null : (
        <>
          <button className="hero-track" onClick={() => play(0)} aria-label={`Reproducir ${list[0].title} de ${list[0].artist.name}, número 1 en ${label}`}>
            <span className="hero-track__frame">
              <Artwork art={list[0].artwork} size="large" eager className="hero-track__art" />
            </span>
            <HeroCover track={list[0]} />
            <span className="hero-track__sticker" aria-hidden="true">
              Nº1
            </span>
            <span className="hero-track__text">
              <span className="hero-track__title">{list[0].title}</span>
              <span className="hero-track__artist">{list[0].artist.name}</span>
            </span>
            <span className="hero-track__play" aria-hidden="true">
              <IconPlay size={18} />
              Dale play
            </span>
          </button>
          <div className="list rank-list">
            {list.slice(1, 6).map((t, i) => (
              <TrackRow key={t.id} track={t} index={i + 1} ranked onPlay={() => play(i + 1)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Estantería con lo más visto de otro país.
 * `exclude`: canciones que ya salen más arriba, para no repetirlas. Como mucho 2 seguidas del mismo artista.
 */
function ChartShelf({ region, exclude }: { region: string; exclude?: Track[] }) {
  const raw = useChart(region);
  const list = raw.data ? diversify(exclude ? without(raw.data, exclude) : raw.data) : undefined;
  if (list && list.length === 0) return null;
  return (
    <Section title={`Lo más escuchado en ${regionLabel(region)}`} action={<Link className="link-btn" to={`/top/${region}`}>Ver todo</Link>}>
      {raw.error ? (
        <ErrorState error={raw.error} onRetry={raw.reload} />
      ) : !list ? (
        <SkeletonShelf />
      ) : (
        <Shelf>
          {list.slice(0, 20).map((t, i) => (
            <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </Shelf>
      )}
    </Section>
  );
}

/** Mezclas de tus artistas y tu resumen del mes. */
function ForYou() {
  const taste = useTaste(4);
  const all = useStats();
  const mk = monthKey();
  const month = all[mk];
  if (!taste.length && !month?.plays) return null;
  return (
    <Section title="Hecho para ti">
      <Shelf>
        {month && month.plays > 0 && (
          <Link to="/summary" className="card mix-card mix-card--summary">
            <span className="mix-card__art">
              <span className="mix-card__kicker">Tu mes</span>
              <span className="mix-card__name">{monthName(mk)}</span>
            </span>
            <span className="card__title">Así ha sonado tu {monthName(mk)}</span>
            <span className="card__sub">{month.plays === 1 ? '1 canción escuchada' : `${month.plays} canciones escuchadas`}</span>
          </Link>
        )}
        {taste.map((a, i) => (
          <Link key={a.id} to={`/mix/${a.id}?n=${encodeURIComponent(a.name)}`} className="card mix-card">
            <span className="mix-card__art" style={{ background: genreStyle(i + 2).bg, color: genreStyle(i + 2).ink }}>
              <span className="mix-card__kicker">Mezcla</span>
              <span className="mix-card__name">{a.name}</span>
            </span>
            <span className="card__title">Mezcla de {a.name}</span>
            <span className="card__sub">Con canciones que te gustan</span>
          </Link>
        ))}
      </Shelf>
    </Section>
  );
}

/** Estrenos de los artistas que sigues y escuchas. */
function Releases() {
  const taste = useTaste(8);
  const rel = useReleases();
  if (!taste.length || rel.error || (rel.data && rel.data.length === 0)) return null;
  const list = rel.data;
  return (
    <Section title="Novedades de tus artistas" action={<Link className="link-btn" to="/releases">Ver todo</Link>}>
      {!list ? (
        <SkeletonShelf />
      ) : (
        <Shelf>
          {list.slice(0, 15).map((t, i) => (
            <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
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
    <div className="page page--home">
      <TopBar />

      <ChartTop region={region} />

      {(likedTracks.length > 0 || recents.length > 0) && (
        <Section title="Para seguir escuchando">
          <Shelf>
            {likedTracks.length > 0 && (
              <Link to="/liked" className="card liked-card">
                <span className="liked-card__art">
                  <IconHeart size={34} filled />
                </span>
                <span className="card__title">Tus me gusta</span>
                <span className="card__sub">{plural(likedTracks.length, 'canción', 'canciones')}</span>
              </Link>
            )}
            {recents.slice(0, 12).map((t, i) => (
              <TrackCard key={t.id} track={t} onPlay={() => player.playQueue(recents, i, { shuffle: false })} />
            ))}
          </Shelf>
        </Section>
      )}

      <ForYou />

      <Releases />

      <Section title="Géneros" action={<Link to="/search" className="link-btn">Todos</Link>}>
        <div className="genre-grid">
          {GENRES.slice(0, 8).map((g, i) => (
            <Link key={g.id} to={`/genre/${g.id}`} className="genre-tile" style={{ background: genreStyle(i).bg, color: genreStyle(i).ink }}>
              {g.label}
            </Link>
          ))}
        </div>
      </Section>

      {others.map((r, i) => (
        <ChartShelf key={r} region={r} exclude={[...(main ?? []), ...(i > 0 ? first ?? [] : [])]} />
      ))}

      <p className="credit">
        Música y vídeos de YouTube. Mile no aloja ningún archivo. <Link to="/privacy">Privacidad y condiciones</Link>
      </p>
    </div>
  );
}
