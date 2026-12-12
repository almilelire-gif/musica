import { useCallback, useEffect, useRef, useState } from 'react';

// Caché en dos niveles:
//  - memoria: evita repetir peticiones al navegar atrás/adelante;
//  - localStorage (opcional, `persistMs`): ahorra cupo de YouTube entre visitas. Una búsqueda cuesta
//    100 unidades del cupo diario compartido, así que se guarda 24 h en el dispositivo.

const memory = new Map<string, { at: number; value: unknown }>();
const MEMORY_TTL = 10 * 60 * 1000;
// Cambiar la versión invalida lo guardado cuando cambia el formato de los datos.
const PREFIX = 'musica.cache.v2.';
const MAX_PERSISTED = 60;

// Borra la caché de versiones anteriores.
try {
  for (const k of Object.keys(localStorage)) if (k.startsWith('musica.cache.') && !k.startsWith(PREFIX)) localStorage.removeItem(k);
} catch {
  /* sin localStorage */
}

function readPersisted<T>(key: string, ttl: number): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return undefined;
    const { at, value } = JSON.parse(raw);
    if (Date.now() - at > ttl) {
      localStorage.removeItem(PREFIX + key);
      return undefined;
    }
    return value as T;
  } catch {
    return undefined;
  }
}

function writePersisted(key: string, value: unknown) {
  const entry = JSON.stringify({ at: Date.now(), value });
  try {
    localStorage.setItem(PREFIX + key, entry);
  } catch {
    // Lleno: borrar las entradas más antiguas y reintentar una vez.
    prune(MAX_PERSISTED / 2);
    try {
      localStorage.setItem(PREFIX + key, entry);
    } catch {
      /* sin espacio: se queda solo en memoria */
    }
  }
  prune(MAX_PERSISTED);
}

function prune(max: number) {
  try {
    const entries: { k: string; at: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) {
        try {
          entries.push({ k, at: JSON.parse(localStorage.getItem(k) ?? '{}').at ?? 0 });
        } catch {
          entries.push({ k, at: 0 });
        }
      }
    }
    entries.sort((a, b) => a.at - b.at);
    for (const e of entries.slice(0, Math.max(0, entries.length - max))) localStorage.removeItem(e.k);
  } catch {
    /* ignorar */
  }
}

function lookup<T>(key: string, persistMs?: number): T | undefined {
  const m = memory.get(key);
  if (m && Date.now() - m.at < Math.max(MEMORY_TTL, persistMs ?? 0)) return m.value as T;
  if (persistMs) {
    const p = readPersisted<T>(key, persistMs);
    if (p !== undefined) {
      memory.set(key, { at: Date.now(), value: p });
      return p;
    }
  }
  return undefined;
}

export interface QueryState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/**
 * Ejecuta `fn` cuando cambia `key`. Si `key` es null no hace nada (búsqueda vacía, pestaña cerrada…).
 */
export function useQuery<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>, opts: { persistMs?: number } = {}): QueryState<T> {
  const { persistMs } = opts;
  const fresh = key ? lookup<T>(key, persistMs) : undefined;

  const [state, setState] = useState<{ key: string | null; data?: T; error?: Error; loading: boolean }>({
    key,
    data: fresh,
    loading: !!key && fresh === undefined,
  });
  const [nonce, setNonce] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!key) {
      setState({ key, loading: false });
      return;
    }
    const hit = nonce === 0 ? lookup<T>(key, persistMs) : undefined;
    if (hit !== undefined) {
      setState({ key, data: hit, loading: false });
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ key, data: s.key === key ? s.data : undefined, loading: true }));
    fnRef
      .current(ctrl.signal)
      .then((value) => {
        memory.set(key, { at: Date.now(), value });
        if (persistMs) writePersisted(key, value);
        setState({ key, data: value, loading: false });
      })
      .catch((error: Error) => {
        if (error.name === 'AbortError') return;
        setState({ key, error, loading: false });
      });
    return () => ctrl.abort();
  }, [key, nonce, persistMs]);

  const reload = useCallback(() => {
    if (key) {
      memory.delete(key);
      try {
        localStorage.removeItem(PREFIX + key);
      } catch {
        /* ignorar */
      }
    }
    setNonce((n) => n + 1);
  }, [key]);

  const sameKey = state.key === key;
  return {
    data: sameKey ? state.data : fresh,
    error: sameKey ? state.error : undefined,
    loading: sameKey ? state.loading : !!key && fresh === undefined,
    reload,
  };
}

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
