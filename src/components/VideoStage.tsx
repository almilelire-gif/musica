import { useEffect, useLayoutEffect } from 'react';
import { backend, player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { ui, useUi } from './ui';

/**
 * Coloca el reproductor de YouTube (que vive fuera de React, para no recargarse nunca):
 *  - navegando ('dock'): donde digan --video-top / --video-right en styles.css;
 *  - en el reproductor ('full'): centrado encima del elemento marcado con data-video-anchor
 *    (la portada grande en «Sonando», su hueco en «Cola»);
 *  - u oculto (y entonces la música se pausa).
 */
export function VideoStage() {
  const track = useCurrentTrack();
  const { status } = usePlayer();
  const { playerOpen, playerTab, dockCollapsed } = useUi();

  const mode = !track ? 'hidden' : playerOpen ? 'full' : dockCollapsed ? 'hidden' : 'dock';

  useEffect(() => {
    backend.setMode(mode);
  }, [mode]);

  // En el reproductor, el vídeo se centra encima de su ancla. Se recoloca durante la animación de
  // apertura, al cambiar de pestaña y cuando cambia el tamaño de la ventana o del ancla.
  useLayoutEffect(() => {
    const stage = document.querySelector<HTMLElement>('.yt-stage');
    if (!stage) return;
    const reset = () => {
      stage.style.top = stage.style.left = stage.style.right = stage.style.bottom = '';
    };
    if (mode !== 'full') {
      reset();
      return;
    }
    const place = () => {
      const anchor = document.querySelector<HTMLElement>('[data-video-anchor]');
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      stage.style.left = `${Math.round(r.left + (r.width - stage.offsetWidth) / 2)}px`;
      stage.style.top = `${Math.round(r.top + (r.height - stage.offsetHeight) / 2)}px`;
      stage.style.right = stage.style.bottom = 'auto';
    };
    place();
    let frame = 0;
    const until = performance.now() + 600;
    const follow = () => {
      place();
      if (performance.now() < until) frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    const ro = new ResizeObserver(place);
    const anchor = document.querySelector<HTMLElement>('[data-video-anchor]');
    if (anchor) ro.observe(anchor);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener('resize', place);
      reset();
    };
  }, [mode, playerTab]);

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
