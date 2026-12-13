import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIsLiked } from '../library/store';
import { toggleLike } from '../library/like';
import { player } from '../player/usePlayer';
import { Artwork } from './Artwork';
import { IconExternal, IconHeart, IconListAdd, IconPlus, IconQueue, IconRadio, IconUser } from './Icons';
import { ui, useUi } from './ui';
import { cachedVideo } from '../catalog/resolve';

/** Página del artista (canal de YouTube) o, si es una canción del catálogo sin canal, su búsqueda. */
export const artistPath = (a: { id: string; name: string }) => (a.id.startsWith('UC') ? `/artist/${a.id}` : `/search?q=${encodeURIComponent(a.name)}`);

/** Hoja de acciones para una canción (se abre con el botón "···"). */
export function TrackMenu() {
  const { menuTrack: track } = useUi();
  const liked = useIsLiked(track?.id);
  const navigate = useNavigate();

  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && ui.closeTrackMenu();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track]);

  if (!track) return null;
  const radioId = cachedVideo(track);
  const close = () => ui.closeTrackMenu();
  const act = (fn: () => void) => () => {
    fn();
    close();
  };

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Opciones de ${track.title}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <Artwork art={track.artwork} size="small" />
          <div>
            <div className="sheet__title">{track.title}</div>
            <div className="sheet__sub">{track.artist.name}</div>
          </div>
        </div>
        <button className="sheet__item" onClick={act(() => toggleLike(track))}>
          <IconHeart size={22} filled={liked} /> {liked ? 'Quitar de Tus me gusta' : 'Me gusta'}
        </button>
        <button className="sheet__item" onClick={() => ui.openPicker([track])}>
          <IconListAdd size={22} /> Añadir a playlist
        </button>
        <button className="sheet__item" onClick={act(() => player.playNext(track))}>
          <IconPlus size={22} /> Reproducir a continuación
        </button>
        <button className="sheet__item" onClick={act(() => player.addToQueue(track))}>
          <IconQueue size={22} /> Añadir a la cola
        </button>
        {radioId && (
          <button
            className="sheet__item"
            onClick={act(() => {
              ui.closePlayer();
              navigate(`/radio/${radioId}`);
            })}
          >
            <IconRadio size={22} /> Radio de esta canción
          </button>
        )}
        <button
          className="sheet__item"
          onClick={act(() => {
            ui.closePlayer();
            navigate(artistPath(track.artist));
          })}
        >
          <IconUser size={22} /> Ir al artista
        </button>
        {track.permalink && (
          <a className="sheet__item" href={track.permalink} target="_blank" rel="noreferrer" onClick={close}>
            <IconExternal size={22} /> Abrir en YouTube
          </a>
        )}
        <button className="sheet__cancel" onClick={close}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
