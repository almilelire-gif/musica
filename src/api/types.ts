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
  /** Id del vídeo de YouTube. */
  id: string;
  title: string;
  artist: ArtistRef;
  artwork: Artwork;
  /** Duración en segundos. */
  duration: number;
  /** Enlace al vídeo en YouTube. */
  permalink?: string;
  /** Nombre del canal que subió el vídeo (para saber si es oficial). */
  channel?: string;
  /** Reproducciones en YouTube. */
  views?: number;
  /** Fecha de publicación (ISO). */
  published?: string;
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
