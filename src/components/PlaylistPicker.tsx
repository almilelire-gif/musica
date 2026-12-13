import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { plural } from './format';
import { IconPlus, IconSpotify } from './Icons';
import { PlaylistCover } from './PlaylistCover';
import { ui, useUi } from './ui';
import { library, useLibrary } from '../library/store';
import { player } from '../player/usePlayer';

/** Hoja para añadir canciones a una playlist propia o crear una nueva. */
export function PlaylistPicker() {
  const { picker } = useUi();
  const { playlists } = useLibrary();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  useEffect(() => {
    if (!picker) return;
    const onlyCreate = picker.tracks.length === 0 || playlists.length === 0;
    setCreating(onlyCreate);
    setName(picker.suggestedName ?? '');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && ui.closePicker();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Solo al abrir la hoja.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picker]);

  if (!picker) return null;
  const { tracks } = picker;
  const close = () => ui.closePicker();
  const what = tracks.length === 1 ? `«${tracks[0].title}»` : plural(tracks.length, 'canción', 'canciones');

  const addTo = (id: string, plName: string) => {
    const added = library.addToPlaylist(id, tracks);
    player.notify(added === 0 ? `Ya estaba en «${plName}»` : `${tracks.length === 1 ? 'Añadida' : plural(added, 'canción añadida', 'canciones añadidas')} a «${plName}»`);
    close();
  };

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    const id = library.createPlaylist(name || 'Mi playlist', tracks);
    player.notify(`Playlist «${name.trim() || 'Mi playlist'}» creada`);
    close();
    if (tracks.length === 0) {
      ui.closePlayer();
      navigate(`/my/${id}`);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={tracks.length ? 'Añadir a playlist' : 'Nueva playlist'} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__title sheet__title--big">{tracks.length ? `Añadir ${what} a…` : 'Nueva playlist'}</div>
        {creating ? (
          <form className="new-pl" onSubmit={create}>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre de la playlist" maxLength={80} aria-label="Nombre de la playlist" />
            <button className="btn btn--primary" type="submit">
              Crear
            </button>
          </form>
        ) : (
          <>
            <button className="sheet__item" onClick={() => setCreating(true)}>
              <span className="pl-cover pl-cover--empty pl-cover--sm" aria-hidden="true">
                <IconPlus size={22} />
              </span>
              Nueva playlist
            </button>
            {tracks.length === 0 && (
              <button
                className="sheet__item"
                onClick={() => {
                  close();
                  ui.closePlayer();
                  navigate('/import/spotify');
                }}
              >
                <span className="pl-cover pl-cover--spotify pl-cover--sm" aria-hidden="true">
                  <IconSpotify size={26} />
                </span>
                Importar de Spotify
              </button>
            )}
            <div className="sheet__scroll">
              {playlists.map((p) => (
                <button key={p.id} className="sheet__item" onClick={() => addTo(p.id, p.name)}>
                  <PlaylistCover tracks={p.tracks} className="pl-cover--sm" />
                  <span className="sheet__item-text">
                    <span>{p.name}</span>
                    <span className="sheet__sub">{plural(p.tracks.length, 'canción', 'canciones')}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        <button className="sheet__cancel" onClick={close}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
