// Modelo de datos propio de la app. Las pantallas no dependen del formato de YouTube:
// solo el adaptador (api/youtube.ts) lo conoce.

export interface Artwork {
  small?: string;
  medium?: string;
  large?: string;
}

export interface ArtistRef {
  id: string;
  name: string;
}

export interface Track {
  /** Id del vídeo de YouTube, o «mb:…» / «sp:…» para canciones del catálogo. */
  id: string;
  title: string;
  artist: ArtistRef;
  artwork: Artwork;
  /** Duración en segundos. */
  duration: number;
  /** Enlace al vídeo en YouTube. */
  permalink?: string;
  /** URL directa de audio (archivo o stream compatible) que tiene prioridad sobre YouTube. */
  audioUrl?: string;
  /** Nombre del canal que subió el vídeo (para saber si es oficial). */
  channel?: string;
  /** Reproducciones en YouTube. */
  views?: number;
  /** Fecha de publicación (ISO). */
  published?: string;
  /**
   * 'catalog': canción que viene de un catálogo musical (MusicBrainz, una playlist importada…),
   * no de un vídeo. Su vídeo de YouTube se busca al reproducirla (ver catalog/resolve.ts).
   */
  source?: 'catalog';
  /** Vídeo de YouTube con el que suena una canción del catálogo, una vez encontrado. */
  videoId?: string;
  /** Código ISRC de la grabación (identifica la canción en todos los catálogos). */
  isrc?: string;
  /** Disco al que pertenece (catálogo). */
  album?: { id: string; title: string };
}

/** Id del vídeo de YouTube con el que suena la canción, si ya se conoce. */
export function playableId(t: Track): string | undefined {
  return t.source === 'catalog' ? t.videoId : t.id;
}

export const isCatalog = (t: Track) => t.source === 'catalog';

/** URL de audio directo de una pista, si está disponible. */
export function directAudioUrl(t: Track): string | undefined {
  const url = t.audioUrl?.trim();
  return url ? url : undefined;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  artwork: Artwork;
  owner: ArtistRef;
  trackCount: number;
  permalink?: string;
}

export interface Artist {
  /** Id del canal de YouTube. */
  id: string;
  name: string;
  avatar: Artwork;
  banner?: string;
  description?: string;
  subscribers?: number;
  videoCount: number;
  /** Lista de reproducción con todos los vídeos subidos por el canal. */
  uploadsId?: string;
  permalink?: string;
}
