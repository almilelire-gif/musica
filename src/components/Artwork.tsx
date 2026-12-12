import { useEffect, useState } from 'react';
import type { Artwork as Art } from '../api/types';
import { IconMusic, IconUser } from './Icons';

type Size = 'small' | 'medium' | 'large';

function pick(art: Art, size: Size): string | undefined {
  if (size === 'small') return art.small ?? art.medium ?? art.large;
  if (size === 'medium') return art.medium ?? art.large ?? art.small;
  return art.large ?? art.medium ?? art.small;
}

/** Sustituye el servidor de la URL por uno de los espejos. */
function withMirror(url: string, mirror: string): string {
  try {
    const u = new URL(url);
    const m = new URL(mirror);
    u.protocol = m.protocol;
    u.host = m.host;
    return u.toString();
  } catch {
    return url;
  }
}

interface Props {
  art: Art;
  size?: Size;
  alt?: string;
  round?: boolean;
  className?: string;
  eager?: boolean;
}

/** Imagen con reintento automático en los servidores espejo de Audius. */
export function Artwork({ art, size = 'medium', alt = '', round, className = '', eager }: Props) {
  const base = pick(art, size);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => setAttempt(0), [base]);

  const src = !base ? undefined : attempt === 0 ? base : art.mirrors[attempt - 1] ? withMirror(base, art.mirrors[attempt - 1]) : undefined;
  const cls = `artwork ${round ? 'artwork--round' : ''} ${className}`;

  if (!src) {
    return (
      <div className={`${cls} artwork--empty`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        {round ? <IconUser size={28} /> : <IconMusic size={28} />}
      </div>
    );
  }
  return (
    <img
      className={cls}
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      onError={() => setAttempt((a) => a + 1)}
    />
  );
}
