// Modelo de datos propio de la app. Ninguna pantalla depende del formato de Audius:
// si mañana se añade otra fuente (Jamendo, servidor propio...), solo cambia el adaptador.

export interface Artwork {
  small?: string; // ~150px
  medium?: string; // ~480px
  large?: string; // ~1000px
  /** Servidores alternativos que sirven la misma imagen si el principal falla. */
  mirrors: string[];
}

export interface ArtistRef {
  id: string;
  name: string;
}

export interface Track {
  id: string;
  title: string;
  artist: ArtistRef;
  artwork: Artwork;
  /** Duración en segundos. */
  duration: number;
  genre?: string;
  /** Enlace a la canción en la plataforma de origen (atribución). */
  permalink?: string;
}

export interface Playlist {
  id: string;
  name: string;
  isAlbum: boolean;
  description?: string;
  artwork: Artwork;
  owner: ArtistRef;
  trackCount: number;
  permalink?: string;
}

export interface Artist {
  id: string;
  name: string;
  handle: string;
  avatar: Artwork;
  cover?: string;
  bio?: string;
  followers: number;
  trackCount: number;
  verified: boolean;
  permalink?: string;
}

export type TrendingTime = 'week' | 'month' | 'year' | 'allTime';
