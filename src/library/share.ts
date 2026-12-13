// Compartir una playlist propia con un enlace, sin servidor: el enlace lleva el nombre y los
// identificadores de los vídeos (#/shared?n=Nombre&v=id1,id2,...). Quien lo abre ve las canciones
// (se piden a YouTube: 1 unidad de cupo por cada 50) y puede guardarlas como playlist suya.

import type { Track } from '../api/types';
import { cachedVideo } from '../catalog/resolve';

const MAX = 200;

export function shareUrl(name: string, tracks: Track[]): string {
  // Las canciones del catálogo van con su vídeo si ya se conoce (las que aún no han sonado no se pueden compartir así).
  const ids = tracks.map(cachedVideo).filter((id): id is string => !!id);
  const params = new URLSearchParams({ n: name, v: ids.slice(0, MAX).join(',') });
  const base = `${location.origin}${location.pathname}`;
  return `${base}#/shared?${params.toString()}`;
}

export function parseShared(search: URLSearchParams): { name: string; ids: string[] } {
  const ids = (search.get('v') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[\w-]{3,20}$/.test(s))
    .slice(0, MAX);
  return { name: (search.get('n') ?? 'Playlist compartida').slice(0, 80), ids };
}

/** Comparte con el menú del sistema (iPhone) o copia el enlace. Devuelve el texto del aviso. */
export async function shareLink(title: string, url: string): Promise<string | null> {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return null;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Enlace copiado';
  } catch {
    window.prompt('Copia este enlace:', url);
    return null;
  }
}
