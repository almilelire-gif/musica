import { useEffect, useRef, useState } from 'react';

/**
 * Cuenta las veces que `on` pasa de falso a verdadero para la misma cosa (`id`).
 * Sirve para animar «Me gusta» solo al darlo, no al cambiar de canción ni al abrir una pantalla.
 * Devuelve la clase que reinicia la animación cada vez (alterna dos nombres iguales).
 */
export function usePop(on: boolean, id?: string): string {
  const [n, setN] = useState(0);
  const prev = useRef({ on, id });
  useEffect(() => {
    if (on && !prev.current.on && prev.current.id === id) setN((x) => x + 1);
    prev.current = { on, id };
  }, [on, id]);
  return n === 0 ? '' : n % 2 ? 'pop-a' : 'pop-b';
}
