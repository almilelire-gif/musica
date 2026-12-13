import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatTotal, plural } from '../components/format';
import { IconDrag, IconEdit, IconPause, IconPlay, IconShare, IconShuffle, IconTrash, IconSpotify } from '../components/Icons';
import { PlaylistCover } from '../components/PlaylistCover';
import { EmptyState } from '../components/States';
import { TrackRow } from '../components/TrackRow';
import { Artwork } from '../components/Artwork';
import { library, useUserPlaylist } from '../library/store';
import { shareLink, shareUrl } from '../library/share';
import { player, usePlayer } from '../player/usePlayer';
import { BackButton } from './PageHeader';

/** Una playlist propia: reproducir, renombrar, ordenar, quitar canciones, compartir y borrar. */
export function UserPlaylistScreen() {
  const { id = '' } = useParams();
  const p = useUserPlaylist(id);
  const navigate = useNavigate();
  const { queue, index, status } = usePlayer();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!p) {
    return (
      <div className="page">
        <BackButton />
        <EmptyState title="Esta playlist ya no existe" text="Puede que la hayas borrado." />
      </div>
    );
  }

  const list = p.tracks;
  const total = list.reduce((acc, t) => acc + t.duration, 0);
  const isThisPlaying = list.length > 0 && !!queue[index] && list.some((t) => t.id === queue[index].id) && (status === 'playing' || status === 'loading');

  const startEdit = () => {
    setName(p.name);
    setEditing(true);
  };
  const finishEdit = () => {
    library.renamePlaylist(p.id, name);
    setEditing(false);
    setConfirmDelete(false);
  };
  const share = async () => {
    const msg = await shareLink(p.name, shareUrl(p.name, list));
    if (msg) player.notify(msg);
  };
  const remove = () => {
    library.deletePlaylist(p.id);
    player.notify(`Playlist «${p.name}» borrada`);
    navigate('/library');
  };

  return (
    <div className="page">
      <BackButton />
      <header className="hero">
        <PlaylistCover tracks={list} className="hero__art" />
        <div className="hero__text">
          <span className="hero__kind">Tu playlist</span>
          {p.from === 'spotify' && (
            <span className="from-spotify">
              <IconSpotify size={16} /> Importada de Spotify
            </span>
          )}
          {editing ? (
            <input className="hero__title-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Nombre de la playlist" autoFocus />
          ) : (
            <h1 className="hero__title">{p.name}</h1>
          )}
          <span className="hero__meta">
            {plural(list.length, 'canción', 'canciones')}
            {total ? `, ${formatTotal(total)}` : ''}
          </span>
        </div>
      </header>

      <div className="actions">
        {editing ? (
          <>
            <button className="btn btn--primary" onClick={finishEdit}>
              Listo
            </button>
            {confirmDelete ? (
              <button className="btn btn--danger" onClick={remove}>
                Sí, borrar playlist
              </button>
            ) : (
              <button className="btn" onClick={() => setConfirmDelete(true)}>
                <IconTrash size={18} /> Borrar playlist
              </button>
            )}
          </>
        ) : (
          <>
            <button className="play-btn" disabled={!list.length} onClick={() => (isThisPlaying ? player.pause() : player.playQueue(list, 0, { shuffle: false }))} aria-label={isThisPlaying ? 'Pausar' : 'Reproducir playlist'}>
              {isThisPlaying ? <IconPause size={26} /> : <IconPlay size={26} />}
            </button>
            <button className="icon-btn" disabled={!list.length} onClick={() => player.playQueue(list, 0, { shuffle: true })} aria-label="Reproducir en aleatorio">
              <IconShuffle size={24} />
            </button>
            <button className="icon-btn" onClick={startEdit} aria-label="Editar playlist">
              <IconEdit size={22} />
            </button>
            <button className="icon-btn" disabled={!list.length} onClick={share} aria-label="Compartir playlist">
              <IconShare size={22} />
            </button>
          </>
        )}
      </div>

      {list.length === 0 ? (
        <EmptyState title="Playlist vacía" text="Busca canciones y usa «Añadir a playlist» en el menú ··· de cada una.">
          <Link className="btn btn--primary" to="/search">
            Buscar canciones
          </Link>
        </EmptyState>
      ) : editing ? (
        <div className="list">
          {list.map((t, i) => (
            <div className="edit-row" key={`${t.id}-${i}`}>
              <IconDrag size={18} className="edit-row__grip" />
              <Artwork art={t.artwork} size="small" className="edit-row__art" />
              <span className="edit-row__text">
                <span className="track-row__title">{t.title}</span>
                <span className="track-row__sub">{t.artist.name}</span>
              </span>
              <button className="icon-btn" disabled={i === 0} onClick={() => library.movePlaylistTrack(p.id, i, i - 1)} aria-label={`Subir ${t.title}`}>
                ↑
              </button>
              <button className="icon-btn" disabled={i === list.length - 1} onClick={() => library.movePlaylistTrack(p.id, i, i + 1)} aria-label={`Bajar ${t.title}`}>
                ↓
              </button>
              <button className="icon-btn" onClick={() => library.removeFromPlaylist(p.id, i)} aria-label={`Quitar ${t.title}`}>
                <IconTrash size={18} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="list">
          {list.map((t, i) => (
            <TrackRow key={`${t.id}-${i}`} track={t} onPlay={() => player.playQueue(list, i, { shuffle: false })} />
          ))}
        </div>
      )}
    </div>
  );
}
