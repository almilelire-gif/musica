// Preferencias del usuario guardadas en el dispositivo.
import { useSyncExternalStore } from 'react';
import { defaultRegion, REGIONS } from './api/youtube';

const KEY = 'musica.region';
const listeners = new Set<() => void>();

function read(): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v && REGIONS.some((r) => r.id === v)) return v;
  } catch {
    /* ignorar */
  }
  return defaultRegion();
}

let region = typeof localStorage !== 'undefined' ? read() : 'ES';

export function setRegion(r: string) {
  region = r;
  try {
    localStorage.setItem(KEY, r);
  } catch {
    /* ignorar */
  }
  listeners.forEach((fn) => fn());
}

export function useRegion(): string {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => region,
    () => region,
  );
}
