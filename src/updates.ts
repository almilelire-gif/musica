// Registro del service worker y aviso de «versión nueva».
// El service worker se activa solo (skipWaiting); cuando toma el control una versión nueva
// mientras la app está abierta, ofrecemos recargar en vez de hacerlo por sorpresa (cortaría la música).
import { useSyncExternalStore } from 'react';

let updateReady = false;
const listeners = new Set<() => void>();

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // primera instalación: no hay nada que actualizar
    updateReady = true;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        // Busca versiones nuevas al volver a la app (iPhone la mantiene abierta días).
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      })
      .catch(() => {
        /* sin service worker la app sigue funcionando */
      });
  });
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => updateReady,
    () => false,
  );
}

/** Solo para pruebas. */
export function __setUpdateReady(v: boolean) {
  updateReady = v;
  listeners.forEach((fn) => fn());
}
