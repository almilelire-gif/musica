import { dedupeArtists } from '../api/dedupe';
import { Link } from 'react-router-dom';
import { ArtistCard, PlaylistCard, Section, Shelf } from '../components/Cards';
import { IconHeart, IconPlay, IconShuffle } from '../components/Icons';
import { EmptyState } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { library, useLibrary } from '../library/store';
import { player } from '../player/usePlayer';
import { plural } from '../components/format';
import { BackButton } from './PageHeader';

export function LibraryScreen() {
  const lib = useLibrary();
  const nothing = !lib.likedTracks.length && !lib.savedPlaylists.length && !lib.followedArtists.length && !lib.recents.length;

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
