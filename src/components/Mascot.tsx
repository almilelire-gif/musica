import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../player/usePlayer';
import { LogoMark } from './Logo';

/**
 * La mascota de Mile, viva:
 * - mientras suena algo, cabecea al ritmo (0,63 s por golpe ≈ 95 BPM, el tempo del dembow);
 * - al cambiar de canción (o de vídeo) da un salto con media vuelta, una sola vez.
 * Con «reducir movimiento» se queda quieta.
 */
export function MascotMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  const { status, queue, index } = usePlayer();
  const id = queue[index]?.id;
  const [turns, setTurns] = useState(0);
  const prev = useRef(id);
  useEffect(() => {
    if (id && prev.current && id !== prev.current) setTurns((n) => n + 1);
    prev.current = id;
  }, [id]);
  return (
    <span className={`mascot ${status === 'playing' ? 'is-playing' : ''} ${className}`}>
      <span key={turns} className={turns ? 'mascot__turn' : undefined}>
        <LogoMark size={size} />
      </span>
    </span>
  );
}

/** Indicador de carga: la mascota bota sobre su sombra. */
export function MascotLoader({ size = 44 }: { size?: number }) {
  return (
    <span className="mascot-loader" aria-hidden="true" style={{ width: size }}>
      <span className="mascot-loader__hop">
        <LogoMark size={size} />
      </span>
      <span className="mascot-loader__shadow" />
    </span>
  );
}
