import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../player/usePlayer';
import { useLibrary } from '../library/store';
import { LogoMark } from './Logo';

/**
 * La mascota de Mile, viva:
 * - mientras suena algo, cabecea al ritmo (0,63 s por golpe ≈ 95 BPM, el tempo del dembow);
 * - al cambiar de canción (o de vídeo) da un salto con media vuelta, una sola vez;
 * - al dar «Me gusta» a algo se encoge y rebota.
 * Con «reducir movimiento» se queda quieta.
 */
export function MascotMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  const { status, queue, index } = usePlayer();
  const id = queue[index]?.id;
  const likes = useLibrary().likedTracks.length;
  const [turns, setTurns] = useState(0);
  const [pops, setPops] = useState(0);
  const prev = useRef(id);
  const prevLikes = useRef(likes);
  useEffect(() => {
    if (id && prev.current && id !== prev.current) setTurns((n) => n + 1);
    prev.current = id;
  }, [id]);
  useEffect(() => {
    if (likes > prevLikes.current) setPops((n) => n + 1);
    prevLikes.current = likes;
  }, [likes]);
  return (
    <span className={`mascot ${status === 'playing' ? 'is-playing' : ''} ${className}`}>
      <span key={turns} className={turns ? 'mascot__turn' : undefined}>
        <span key={pops} className={pops ? 'mascot__pop' : undefined}>
          <LogoMark size={size} />
        </span>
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

/**
 * Carga dentro del botón de play (al cambiar de canción o mientras arranca):
 * la mascota mira a un lado y a otro, con un botecito, como buscando la canción.
 * Toma el color del icono del botón.
 */
export function PlayLoader({ size = 26 }: { size?: number }) {
  return (
    <span className="play-loader" aria-hidden="true">
      <LogoMark size={size} />
    </span>
  );
}
