import { useCallback, useEffect, useRef, useState } from 'react';

// Caché en memoria muy simple: evita volver a pedir lo mismo al navegar atrás/adelante.
const cache = new Map<string, { at: number; value: unknown }>();
const TTL = 10 * 60 * 1000;

export interface QueryState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/**
 * Ejecuta `fn` cuando cambia `key`. Si `key` es null, no hace nada (útil para búsquedas vacías).
 */
export function useQuery<T>(key: string | null, fn: (signal: AbortSignal) => Promise<T>): QueryState<T> {
  const cached = key ? (cache.get(key) as { at: number; value: T } | undefined) : undefined;
  const fresh = cached && Date.now() - cached.at < TTL ? cached.value : undefined;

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
    const hit = cache.get(key) as { at: number; value: T } | undefined;
    if (nonce === 0 && hit && Date.now() - hit.at < TTL) {
      setState({ key, data: hit.value, loading: false });
      return;
    }
    const ctrl = new AbortController();
    setState((s) => ({ key, data: s.key === key ? s.data : undefined, loading: true }));
    fnRef
      .current(ctrl.signal)
      .then((value) => {
        cache.set(key, { at: Date.now(), value });
        setState({ key, data: value, loading: false });
      })
      .catch((error: Error) => {
        if (error.name === 'AbortError') return;
        setState({ key, error, loading: false });
      });
    return () => ctrl.abort();
  }, [key, nonce]);

  const reload = useCallback(() => {
    if (key) cache.delete(key);
    setNonce((n) => n + 1);
  }, [key]);

  // Mientras llega la nueva clave, no mostrar datos de la anterior.
  const sameKey = state.key === key;
  return {
    data: sameKey ? state.data : fresh,
    error: sameKey ? state.error : undefined,
    loading: sameKey ? state.loading : !!key && fresh === undefined,
    reload,
  };
}
