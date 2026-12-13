import { useEffect, useState } from 'react';
import type { Artwork as Art, Track } from '../api/types';
import { useCover } from '../catalog/covers';
import { IconMusic, IconUser } from './Icons';

type Size = 'small' | 'medium' | 'large';

function candidates(art: Art, size: Size): string[] {
  const order = size === 'small' ? [art.small, art.medium, art.large] : size === 'medium' ? [art.medium, art.large, art.small] : [art.large, art.medium, art.small];
  return [...new Set(order.filter((u): u is string => !!u))];
}

interface Props {
  art: Art;
  size?: Size;
  alt?: string;
  round?: boolean;
  className?: string;
  eager?: boolean;
  /** Imagen de respaldo si ninguna de `art` carga (p. ej. la miniatura del vídeo bajo la portada oficial). */
  fallback?: Art;
}

/** Imagen con alternativas: si una resolución falla, prueba la siguiente. */
export function Artwork({ art, size = 'medium', alt = '', round, className = '', eager, fallback }: Props) {
  const list = [...new Set([...candidates(art, size), ...(fallback ? candidates(fallback, size) : [])])];
  const [attempt, setAttempt] = useState(0);
  const key = list.join('|');
  useEffect(() => setAttempt(0), [key]);
  const src = list[attempt];
  const cls = `artwork ${round ? 'artwork--round' : ''} ${className}`;

  if (!src) {
    return (
      <div className={`${cls} artwork--empty`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        {round ? <IconUser size={28} /> : <IconMusic size={28} />}
      </div>
    );
  }
  return <img className={cls} src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} referrerPolicy="no-referrer" onError={() => setAttempt((a) => a + 1)} />;
}

/**
 * Carátula de una canción: la portada oficial de su disco si se conoce (o en cuanto se encuentra),
 * y si no, o si no carga, la miniatura del vídeo de YouTube.
 */
export function TrackArt({ track, size = 'medium', className = '', eager }: { track: Track; size?: Size; className?: string; eager?: boolean }) {
  const cover = useCover(track);
  return <Artwork art={cover ?? track.artwork} fallback={cover ? track.artwork : undefined} size={size} eager={eager} className={`${cover ? 'artwork--cover' : ''} ${className}`} />;
}
