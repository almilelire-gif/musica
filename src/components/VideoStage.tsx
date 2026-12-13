import { useEffect } from 'react';
import { backend, player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { ui, useUi } from './ui';
import { directAudioUrl } from '../api/types';

/**
 * Coloca el reproductor de YouTube (que vive fuera de React, para no recargarse nunca):
 * navegando ('dock') o en el reproductor ('full') va en el mismo sitio, el que digan
 * --video-top / --video-right en styles.css; u oculto (y entonces la música se pausa).
 */
export function VideoStage() {
  const track = useCurrentTrack();
  const { status } = usePlayer();
  const { playerOpen, dockCollapsed } = useUi();

  const isDirect = !!track && !!directAudioUrl(track);
  const mode = !track || isDirect ? 'hidden' : playerOpen ? 'full' : dockCollapsed ? 'hidden' : 'dock';

  useEffect(() => {
    backend.setMode(mode);
  }, [mode]);

  // Si el vídeo se oculta mientras suena, se pausa (YouTube exige que sea visible).
  // Solo reacciona al cambio de modo: empezar a reproducir con el vídeo recogido lo vuelve a mostrar (abajo).
  useEffect(() => {
    const s = player.getState().status;
    if (mode === 'hidden' && player.current && !directAudioUrl(player.current) && (s === 'playing' || s === 'loading')) player.pause();
  }, [mode]);

  // Al reproducir con el vídeo recogido, se vuelve a mostrar.
  useEffect(() => {
    if ((status === 'playing' || status === 'loading') && ui.get().dockCollapsed) ui.setDockCollapsed(false);
  }, [status]);

  return null;
}
