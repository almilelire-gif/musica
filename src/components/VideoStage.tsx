import { useEffect } from 'react';
import { backend, player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { ui, useUi } from './ui';

/**
 * Coloca el reproductor de YouTube (que vive fuera de React, para no recargarse nunca)
 * en el sitio que toca: mini-reproductor, pantalla completa u oculto.
 */
export function VideoStage() {
  const track = useCurrentTrack();
  const { status } = usePlayer();
  const { playerOpen, dockCollapsed, pocket } = useUi();

  const mode = !track ? 'hidden' : pocket ? 'pocket' : playerOpen ? 'full' : dockCollapsed ? 'hidden' : 'dock';

  useEffect(() => {
    backend.setMode(mode);
    document.body.classList.toggle('has-dock-video', mode === 'dock');
  }, [mode]);

  // Si el vídeo se oculta mientras suena, se pausa (YouTube exige que sea visible).
  // Solo reacciona al cambio de modo: empezar a reproducir con el vídeo recogido lo vuelve a mostrar (abajo).
  useEffect(() => {
    const s = player.getState().status;
    if (mode === 'hidden' && player.current && (s === 'playing' || s === 'loading')) player.pause();
  }, [mode]);

  // Al reproducir con el vídeo recogido, se vuelve a mostrar.
  useEffect(() => {
    if ((status === 'playing' || status === 'loading') && ui.get().dockCollapsed) ui.setDockCollapsed(false);
  }, [status]);

  return null;
}
