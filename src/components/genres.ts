// Colores de los bloques de género y de las mezclas: tintas planas de cartel,
// con texto en negro tinta encima (o papel sobre el gris carbón).
// `ink` es el color del texto que se lee bien encima.
export const GENRE_STYLES: { bg: string; ink: string }[] = [
  { bg: '#FF5A1F', ink: '#0F0E11' }, // naranja Mile
  { bg: '#B9A4FF', ink: '#0F0E11' }, // lila
  { bg: '#F1EBDF', ink: '#0F0E11' }, // papel
  { bg: '#FFD23F', ink: '#0F0E11' }, // amarillo
  { bg: '#6FE3B4', ink: '#0F0E11' }, // menta
  { bg: '#FF8FB1', ink: '#0F0E11' }, // rosa
  { bg: '#7CC4FF', ink: '#0F0E11' }, // cielo
  { bg: '#3A3640', ink: '#F1EBDF' }, // carbón claro
];

export const genreStyle = (i: number) => GENRE_STYLES[i % GENRE_STYLES.length];
