// Descubrimiento sin servicios externos: se basa en lo que te gusta y en lo que suben tus artistas.
// - Novedades: lo que tus artistas han publicado en las últimas semanas.
// - Mezclas: lo mejor de un artista que escuchas mucho, con tus me gusta de otros artistas.
// - Radio: a partir de una canción, su artista + lo que suena en tu país + tus me gusta.
import type { LibraryData } from '../library/store';
import { artistKey, dedupeTracks, diversify, isOfficial, songKey } from './dedupe';
import type { Track } from './types';

export interface TasteArtist {
  id: string;
  name: string;
  score: number;
}

/** Artistas que más escuchas (seguidos > me gusta > recientes), uno por nombre, con su canal. */
export function tasteArtists(lib: Pick<LibraryData, 'followedArtists' | 'likedTracks' | 'recents'>, max = 8): TasteArtist[] {
  const by = new Map<string, TasteArtist>();
  const add = (id: string, name: string, w: number) => {
    if (!id.startsWith('UC')) return;
    const k = artistKey(name) || id;
    const cur = by.get(k);
    if (cur) cur.score += w;
    else by.set(k, { id, name, score: w });
  };
  for (const a of lib.followedArtists) add(a.id, a.name, 5);
  for (const t of lib.likedTracks) if (isOfficial(t)) add(t.artist.id, t.artist.name, 3);
  for (const t of lib.recents) if (isOfficial(t)) add(t.artist.id, t.artist.name, 1);
  return [...by.values()].sort((a, b) => b.score - a.score).slice(0, max);
}

/** Toma de cada lista por turnos según `pattern` (p. ej. [2, 1] = 2 de la primera, 1 de la segunda…). */
export function interleave(lists: Track[][], pattern: number[]): Track[] {
  const queues = lists.map((l) => l.slice());
  const out: Track[] = [];
  while (queues.some((q) => q.length)) {
    queues.forEach((q, i) => out.push(...q.splice(0, pattern[i] ?? 1)));
  }
  return out;
}

const byViews = (list: Track[]) => list.slice().sort((a, b) => (b.views ?? 0) - (a.views ?? 0));

function shuffle<T>(list: T[], seed: number): T[] {
  // Barajado estable durante el día: la mezcla no cambia cada vez que entras.
  const a = list.slice();
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const daySeed = () => Math.floor(Date.now() / 86_400_000);

function unique(list: Track[], exclude: Track[] = []): Track[] {
  const seen = new Set(exclude.map(songKey));
  return dedupeTracks(list, { hideVariants: true }).filter((t) => {
    const k = songKey(t);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Lo publicado en los últimos `days` días por tus artistas, lo más nuevo primero. */
export function newReleases(uploads: Track[][], days = 60, now = Date.now()): Track[] {
  const since = now - days * 86_400_000;
  const recent = uploads.flat().filter((t) => t.published && Date.parse(t.published) >= since);
  recent.sort((a, b) => Date.parse(b.published!) - Date.parse(a.published!));
  return diversify(unique(recent), 2).slice(0, 30);
}

/** Mezcla de un artista: sus canciones más vistas, con tus me gusta de otros artistas intercalados. */
export function artistMix(artistName: string, uploads: Track[], liked: Track[]): Track[] {
  const own = byViews(unique(uploads)).slice(0, 25);
  const k = artistKey(artistName);
  const others = shuffle(liked.filter((t) => artistKey(t.artist.name) !== k), daySeed());
  return diversify(unique(interleave([shuffle(own, daySeed() + 1), others], [2, 1])), 2).slice(0, 40);
}

/** Radio de una canción: empieza por ella; luego su artista, lo que suena en tu país y tus me gusta. */
export function radio(seed: Track, artistUploads: Track[], chart: Track[], liked: Track[]): Track[] {
  const own = byViews(unique(artistUploads, [seed])).slice(0, 15);
  const s = daySeed() + seed.id.length;
  const mixed = interleave([shuffle(own, s), shuffle(chart, s + 1), shuffle(liked, s + 2)], [1, 1, 1]);
  return [seed, ...diversify(unique(mixed, [seed]), 2)].slice(0, 50);
}
