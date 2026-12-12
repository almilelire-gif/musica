// Colores de los bloques de género: saturados, pensados para el fondo índigo.
// `ink` es el color del texto que se lee bien encima.
export const GENRE_STYLES: { bg: string; ink: string }[] = [
  { bg: '#ffb21a', ink: '#1f1405' }, // mango
  { bg: '#ff4f9a', ink: '#2a0617' }, // flamenco
  { bg: '#19c3b4', ink: '#03201d' }, // laguna
  { bg: '#7c5cff', ink: '#ffffff' }, // violeta
  { bg: '#ff7a1a', ink: '#2a1103' }, // mandarina
  { bg: '#b8e04a', ink: '#172003' }, // lima
  { bg: '#3ba7ff', ink: '#03182b' }, // cielo
  { bg: '#d63af9', ink: '#ffffff' }, // fucsia
];

export const genreStyle = (i: number) => GENRE_STYLES[i % GENRE_STYLES.length];
