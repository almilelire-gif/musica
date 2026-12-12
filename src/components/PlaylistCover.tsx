import type { Track } from '../api/types';
import { Artwork } from './Artwork';
import { IconMusic } from './Icons';

/** Portada de una playlist propia: mosaico con las 4 primeras canciones. */
export function PlaylistCover({ tracks, className = '' }: { tracks: Track[]; className?: string }) {
  const firsts = tracks.slice(0, 4);
  if (firsts.length === 0) {
    return (
      <span className={`pl-cover pl-cover--empty ${className}`} aria-hidden="true">
        <IconMusic size={30} />
      </span>
    );
  }
  if (firsts.length < 4) {
    return (
      <span className={`pl-cover ${className}`} aria-hidden="true">
        <Artwork art={firsts[0].artwork} size="medium" />
      </span>
    );
  }
  return (
    <span className={`pl-cover pl-cover--grid ${className}`} aria-hidden="true">
      {firsts.map((t) => (
        <Artwork key={t.id} art={t.artwork} size="small" />
      ))}
    </span>
  );
}
