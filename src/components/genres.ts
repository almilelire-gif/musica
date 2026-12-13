// Colores de los bloques de género: la familia cálida del logotipo naranja,
// con un turquesa y un ciruela para que la cuadrícula no sea monótona.
// `ink` es el color del texto que se lee bien encima.
export const GENRE_STYLES: { bg: string; ink: string }[] = [
  { bg: '#ff6a3d', ink: '#1f070d' }, // brasa
  { bg: '#ffb33d', ink: '#2a1503' }, // ámbar
  { bg: '#ff5c7a', ink: '#2a0610' }, // coral
  { bg: '#1fb5a6', ink: '#03201d' }, // turquesa
  { bg: '#f2d3b3', ink: '#2a1a0c' }, // arena
  { bg: '#b8235a', ink: '#ffffff' }, // frambuesa
  { bg: '#c2412b', ink: '#ffffff' }, // teja
  { bg: '#6d2e5a', ink: '#ffffff' }, // ciruela
];

export const genreStyle = (i: number) => GENRE_STYLES[i % GENRE_STYLES.length];
