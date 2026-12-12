# Musica

Reproductor de música **gratuito, en el navegador**, con el catálogo de YouTube. Funciona en ordenador y en iPhone/Android, y se puede añadir a la pantalla de inicio como si fuera una app. Sin App Store, sin cuentas y sin servidores propios.

**Web:** https://almilelire-gif.github.io/musica/

## De dónde sale la música

De **YouTube**: todo el catálogo que haya allí (reguetón, urbano, artistas emergentes, listas de éxitos por país…). La app solo usa las herramientas oficiales de YouTube:

- la **API de datos de YouTube (v3)** para buscar, ver listas de éxitos, playlists y artistas;
- el **reproductor oficial de YouTube** incrustado para reproducir.

No descarga, guarda ni aloja ningún archivo. Por eso se aplican las reglas de YouTube: el vídeo tiene que verse mientras suena, puede haber anuncios y algunas canciones no se pueden incrustar (la app las salta).

**Necesita una clave gratuita de la API de YouTube.** Cómo crearla y guardarla como secreto de GitHub: [docs/youtube-api-key.md](docs/youtube-api-key.md). Sin la clave, la web muestra esas instrucciones.

## Funciones

- Inicio: lo más escuchado en tu país (España, México, Colombia, Argentina, Puerto Rico, Chile, Perú, EE. UU.), géneros y escuchado recientemente.
- 16 géneros: reguetón, urbano, emergentes, bachata, salsa, cumbia, corridos, pop latino, rap en español, flamenco, dembow, pop, rock, electrónica, hip hop y R&B.
- Buscar canciones, artistas y playlists (al pulsar «Buscar», para ahorrar cupo).
- Pantallas de playlist y de artista (lo último que ha subido y sus playlists).
- Reproductor: vídeo en la parte de abajo o a pantalla completa, aleatorio, repetir (todo / una), barra de progreso y cola editable.
- Biblioteca en el dispositivo: favoritos, playlists guardadas, artistas seguidos e historial.
- Al volver a abrir la app se recupera la cola y la posición.
- Teclas multimedia y controles del sistema (Media Session) en ordenador.
- PWA: se puede instalar en la pantalla de inicio.

## Limitaciones

- **En iPhone la música se para al bloquear la pantalla o cambiar de app.** Escuchar en segundo plano es de YouTube Premium. Detalles en [docs/ios-audio.md](docs/ios-audio.md).
- **Cupo diario compartido:** unas 90–100 búsquedas nuevas al día entre todos los usuarios (las listas, playlists y artistas gastan muy poco, y los resultados se guardan en el dispositivo). Se renueva a las 9:00, hora de España.

## Instalar en iPhone

1. Abre la web en **Safari**.
2. Pulsa el botón de compartir y luego **«Añadir a pantalla de inicio»**.
3. Abre Musica desde el icono.

Lee [docs/ios-audio.md](docs/ios-audio.md) para saber qué esperar en iPhone.

## Desarrollo

Requiere Node 22 o superior.

```bash
npm install
echo 'VITE_YOUTUBE_API_KEY=tu-clave' > .env.local   # ver docs/youtube-api-key.md
npm run dev        # servidor local en http://localhost:5173
npm test           # pruebas unitarias del reproductor y del adaptador
npm run build      # compilación de producción en dist/
npm run icons      # regenera los PNG del icono a partir de public/icons/icon.svg
```

Cada push a `main` o a `claude/nice-rubin-3h7nb9` compila, pasa las pruebas y publica en GitHub Pages (`.github/workflows/deploy.yml`). La clave se toma del secreto `YOUTUBE_API_KEY`.

## Estructura

```
src/
  api/types.ts        Modelo de datos propio (Track, Playlist, Artist)
  api/youtube.ts      Adaptador de la API de YouTube (búsqueda, éxitos, playlists, artistas, limpieza de títulos)
  api/useQuery.ts     Peticiones con caché en memoria y en el dispositivo
  player/engine.ts    Motor de reproducción (cola, aleatorio, repetir, Media Session, persistencia)
  player/youtube.ts   Reproductor oficial de YouTube (IFrame API) detrás de una interfaz MediaBackend
  player/usePlayer.ts Conexión del motor con React
  library/store.ts    Biblioteca en localStorage
  components/         Interfaz reutilizable (mini-reproductor, reproductor completo, filas, tarjetas…)
  screens/            Pantallas (Inicio, Buscar, Playlist, Artista, Género, Biblioteca)
public/
  manifest.webmanifest, sw.js, icons/   PWA
```

El motor no sabe nada de YouTube: habla con un `MediaBackend`. Otra fuente de música solo necesita su adaptador (`api/`) y su backend (`player/`).

## Origen

Inspirado en [Gopalakrishnan-V/spotify-clone](https://github.com/Gopalakrishnan-V/spotify-clone) (React Native). Esta versión es una app web nueva: aquel proyecto dependía de los fragmentos de 30 s de la API de Spotify, que ya no están disponibles para apps nuevas, y no tenía versión web.
