import { dedupeArtists } from '../api/dedupe';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArtistCard, PlaylistCard, Section, Shelf } from '../components/Cards';
import { IconHeart, IconPlay, IconPlus, IconShuffle, IconSpotify } from '../components/Icons';
import { PlaylistCover } from '../components/PlaylistCover';
import { ui } from '../components/ui';
import { EmptyState } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { library, useLibrary } from '../library/store';
import { player } from '../player/usePlayer';
import { plural } from '../components/format';
import { BackButton } from './PageHeader';

export function LibraryScreen() {
  const lib = useLibrary();
  const nothing = !lib.likedTracks.length && !lib.playlists.length && !lib.savedPlaylists.length && !lib.followedArtists.length && !lib.recents.length;

  return (
    <div className="page">
      <div className="page__head">
        <h1 className="page__title">Tu biblioteca</h1>
        <Link to="/settings" className="link-btn">
          Ajustes
        </Link>
      </div>
      <p className="hint">Se guarda en este dispositivo y navegador.</p>

      <Link to="/liked" className="liked-tile">
        <span className="liked-tile__icon"><IconHeart size={28} filled /></span>
        <span>
          <span className="liked-tile__title">Tus me gusta</span>
          <span className="liked-tile__sub">{plural(lib.likedTracks.length, 'canción', 'canciones')}</span>
        </span>
      </Link>

      <Section
        title="Tus playlists"
        action={
          <button className="link-btn" onClick={() => ui.openPicker([])}>
            Nueva
          </button>
        }
      >
        <div className="my-pls">
          {lib.playlists.map((p) => (
            <Link key={p.id} to={`/my/${p.id}`} className="my-pl">
              <PlaylistCover tracks={p.tracks} className="pl-cover--sm" />
              <span className="my-pl__text">
                <span className="my-pl__name">{p.name}</span>
                <span className="my-pl__sub">{plural(p.tracks.length, 'canción', 'canciones')}</span>
              </span>
            </Link>
          ))}
          <button className="my-pl my-pl--new" onClick={() => ui.openPicker([])}>
            <span className="pl-cover pl-cover--sm pl-cover--empty"><IconPlus size={22} /></span>
            <span className="my-pl__name">Crear playlist</span>
          </button>
          <Link to="/import/spotify" className="my-pl my-pl--spotify">
            <span className="pl-cover pl-cover--sm pl-cover--spotify"><IconSpotify size={26} /></span>
            <span className="my-pl__text">
              <span className="my-pl__name">Importar de Spotify</span>
              <span className="my-pl__sub">Pasa tus playlists a Mile</span>
            </span>
          </Link>
        </div>
        <ImportPlaylist />
      </Section>

      {nothing && <EmptyState title="Tu biblioteca está vacía" text="Pulsa el corazón en canciones y playlists, o sigue a artistas, para encontrarlos aquí." />}

      {lib.savedPlaylists.length > 0 && (
        <Section title="Playlists guardadas">
          <Shelf>
            {lib.savedPlaylists.map((p) => <PlaylistCard key={p.id} playlist={p} />)}
          </Shelf>
        </Section>
      )}

      {lib.followedArtists.length > 0 && (
        <Section title="Artistas que sigues">
          <Shelf>
            {dedupeArtists(lib.followedArtists).map((a) => <ArtistCard key={a.id} artist={a} />)}
          </Shelf>
        </Section>
      )}

      {lib.recents.length > 0 && (
        <Section
          title="Escuchado recientemente"
          action={<button className="link-btn" onClick={() => library.clearRecents()}>Borrar</button>}
        >
          <div className="list">
            {lib.recents.slice(0, 20).map((t, i) => (
              <TrackRow key={t.id} track={t} onPlay={() => player.playQueue(lib.recents, i, { shuffle: false })} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

/** Saca el id de una playlist de YouTube de un enlace (…?list=PL…) o del propio id. */
export function playlistIdFrom(text: string): string | null {
  const t = text.trim();
  const m = t.match(/[?&]list=([\w-]{10,})/);
  if (m) return m[1];
  return /^(PL|OL|UU|FL|RD)[\w-]{10,}$/.test(t) ? t : null;
}

function ImportPlaylist() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  if (!open) {
    return (
      <button className="link-btn import-btn" onClick={() => setOpen(true)}>
        Importar una playlist de YouTube
      </button>
    );
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = playlistIdFrom(value);
    if (!id) return setError('Pega un enlace de playlist de YouTube (con «list=» en la dirección).');
    navigate(`/playlist/${id}`);
  };
  return (
    <form className="import-form" onSubmit={submit}>
      <label htmlFor="import-url" className="import-form__label">Enlace de la playlist de YouTube</label>
      <div className="import-form__row">
        <input id="import-url" className="text-input" inputMode="url" placeholder="https://youtube.com/playlist?list=…" value={value} onChange={(e) => { setValue(e.target.value); setError(''); }} autoFocus />
        <button className="btn btn--primary" type="submit">Abrir</button>
      </div>
      {error ? <p className="import-form__error" role="alert">{error}</p> : <p className="hint">Se abrirá la playlist; desde ahí puedes copiarla a las tuyas.</p>}
    </form>
  );
}

export function LikedScreen() {
  const { likedTracks } = useLibrary();
  return (
    <div className="page">
      <BackButton />
      <h1 className="page__title">Tus me gusta</h1>
      <div className="actions">
        <button className="play-btn" disabled={!likedTracks.length} onClick={() => player.playQueue(likedTracks, 0, { shuffle: false })} aria-label="Reproducir Tus me gusta">
          <IconPlay size={26} />
        </button>
        <button className="icon-btn" disabled={!likedTracks.length} onClick={() => player.playQueue(likedTracks, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
          <IconShuffle size={24} />
        </button>
      </div>
      {likedTracks.length === 0 ? (
        <EmptyState title="Aún no tienes canciones que te gusten" text="Pulsa el corazón ♥ de cualquier canción para guardarla aquí." />
      ) : (
        <div className="list">
          {likedTracks.map((t, i) => (
            <TrackRow key={t.id} track={t} onPlay={() => player.playQueue(likedTracks, i, { shuffle: false })} />
          ))}
        </div>
      )}
    </div>
  );
}
