// Colores de los bloques de género: tonos apagados y oscuros, con texto blanco,
// para que el naranja de la marca siga destacando sobre el fondo negro.
// `ink` es el color del texto que se lee bien encima.
export const GENRE_STYLES: { bg: string; ink: string }[] = [
  { bg: '#3a2f2b', ink: '#ffffff' }, // tierra
  { bg: '#26343f', ink: '#ffffff' }, // pizarra
  { bg: '#352c3d', ink: '#ffffff' }, // ciruela
  { bg: '#24362f', ink: '#ffffff' }, // pino
  { bg: '#3d3526', ink: '#ffffff' }, // bronce
  { bg: '#3d2930', ink: '#ffffff' }, // vino
  { bg: '#2f3329', ink: '#ffffff' }, // oliva
  { bg: '#2c2d33', ink: '#ffffff' }, // grafito
];

export const genreStyle = (i: number) => GENRE_STYLES[i % GENRE_STYLES.length];
