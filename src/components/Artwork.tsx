import { useEffect, useState } from 'react';
import type { Artwork as Art } from '../api/types';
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
}

/** Imagen con alternativas: si una resolución falla, prueba la siguiente. */
export function Artwork({ art, size = 'medium', alt = '', round, className = '', eager }: Props) {
  const list = candidates(art, size);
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
