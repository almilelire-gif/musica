// Atajos de teclado (ordenador). No actúan mientras se escribe en un campo de texto.
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toggleLike } from '../library/like';
import { player } from '../player/usePlayer';
import { ui } from './ui';

export const SHORTCUTS: [string, string][] = [
  ['Espacio', 'Reproducir / pausar'],
  ['← →', 'Retroceder / avanzar 10 segundos'],
  ['N / P', 'Siguiente / anterior'],
  ['L', 'Me gusta en la canción que suena'],
  ['S', 'Aleatorio sí / no'],
  ['F', 'Abrir o cerrar «Sonando»'],
  ['/', 'Buscar'],
];

function typing(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

export function useShortcuts() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const st = player.getState();
      const cur = st.queue[st.index];
      const onControl = e.target instanceof HTMLElement && !!e.target.closest('button, a, [role="slider"]');
      let handled = true;
      switch (e.key) {
        case ' ':
          // En un botón enfocado, el espacio lo pulsa (comportamiento normal).
          if (onControl || !cur) return;
          player.toggle();
          break;
        case 'ArrowRight':
        case 'ArrowLeft': {
          if (!cur || (e.target instanceof HTMLElement && e.target.closest('[role="slider"], input'))) return;
          const pos = player.getProgress().position;
          player.seek(Math.max(0, pos + (e.key === 'ArrowRight' ? 10 : -10)));
          break;
        }
        case 'n':
        case 'N':
          player.next();
          break;
        case 'p':
        case 'P':
          player.previous();
          break;
        case 'l':
        case 'L':
          if (cur) toggleLike(cur);
          break;
        case 's':
        case 'S':
          player.setShuffle(!st.shuffle);
          player.notify(st.shuffle ? 'Aleatorio desactivado' : 'Aleatorio activado');
          break;
        case 'f':
        case 'F':
          if (!cur) return;
          if (ui.get().playerOpen) ui.closePlayer();
          else ui.openPlayer('now');
          break;
        case '/':
          ui.closePlayer();
          navigate('/search');
          setTimeout(() => document.querySelector<HTMLInputElement>('.searchbox input')?.focus(), 50);
          break;
        default:
          handled = false;
      }
      if (handled) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
}
