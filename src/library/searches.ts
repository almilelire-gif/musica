// Últimas búsquedas (solo en este dispositivo). Repetir una sale de la caché: no gasta cupo.
import { useSyncExternalStore } from 'react';

const KEY = 'musica.searches';
const MAX = 8;
const listeners = new Set<() => void>();

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, MAX) : [];
  } catch {
    return [];
  }
}

let list = typeof localStorage !== 'undefined' ? read() : [];

function save(next: string[]) {
  list = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignorar */
  }
  listeners.forEach((fn) => fn());
}

export const searches = {
  add(q: string) {
    const v = q.trim();
    if (!v) return;
    save([v, ...list.filter((x) => x.toLowerCase() !== v.toLowerCase())].slice(0, MAX));
  },
  remove(q: string) {
    save(list.filter((x) => x !== q));
  },
  clear() {
    save([]);
  },
};

export function useSearches(): string[] {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => list,
    () => list,
  );
}
