// Mantener la pantalla encendida (Screen Wake Lock API) mientras el «Modo bolsillo» está activo.
//
// Cómo se comporta el navegador:
// - Solo se concede con la página visible. Si bloqueas el móvil o cambias de app, el sistema lo retira.
// - Al volver a Mile se vuelve a pedir (lo que la especificación recomienda). No toca la reproducción:
//   si iOS pausó el vídeo al bloquear, se queda en pausa.
// - iPhone: Safari lo admite desde iOS 16.4. En la app instalada en la pantalla de inicio no funcionó
//   hasta versiones posteriores de iOS; si no se concede, Mile avisa y propone la alternativa manual.
import { useSyncExternalStore } from 'react';

type WakeLockSentinelLike = { released: boolean; release(): Promise<void>; addEventListener(type: 'release', fn: () => void): void };
type WakeLockLike = { request(type: 'screen'): Promise<WakeLockSentinelLike> };

export type WakeState = 'off' | 'on' | 'unsupported' | 'denied';

const api = (): WakeLockLike | undefined => (typeof navigator !== 'undefined' ? (navigator as unknown as { wakeLock?: WakeLockLike }).wakeLock : undefined);

let sentinel: WakeLockSentinelLike | null = null;
let wanted = false;
let state: WakeState = 'off';
const listeners = new Set<() => void>();
const setState = (s: WakeState) => {
  state = s;
  listeners.forEach((fn) => fn());
};

async function acquire() {
  const wl = api();
  if (!wl) return setState('unsupported');
  if (document.visibilityState !== 'visible') return;
  try {
    sentinel = await wl.request('screen');
    sentinel.addEventListener('release', () => {
      sentinel = null;
      // Retirado por el sistema (pantalla bloqueada, otra app): se vuelve a pedir al volver.
      if (state === 'on') setState('off');
    });
    if (!wanted) {
      // Se desactivó mientras se pedía.
      await sentinel.release();
      return;
    }
    setState('on');
  } catch {
    setState('denied');
  }
}

function onVisibility() {
  if (wanted && document.visibilityState === 'visible' && !sentinel) void acquire();
}

export const wakeLock = {
  supported: () => !!api(),
  async enable() {
    if (wanted) return;
    wanted = true;
    document.addEventListener('visibilitychange', onVisibility);
    await acquire();
  },
  async disable() {
    wanted = false;
    document.removeEventListener('visibilitychange', onVisibility);
    const s = sentinel;
    sentinel = null;
    setState('off');
    if (s && !s.released) await s.release().catch(() => {});
  },
  getState: () => state,
};

export function useWakeLock(): WakeState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
    () => state,
  );
}
