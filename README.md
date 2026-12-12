# Mile

Reproductor de música **gratuito, en el navegador**, con el catálogo de YouTube. Funciona en ordenador y en iPhone/Android, y se puede añadir a la pantalla de inicio como si fuera una app. Sin App Store, sin cuentas y sin servidores propios.

**Web:** https://almilelire-gif.github.io/musica/

## De dónde sale la música

De **YouTube**: todo el catálogo que haya allí (reguetón, urbano, artistas emergentes, listas de éxitos por país…). La app solo usa las herramientas oficiales de YouTube:

- la **API de datos de YouTube (v3)** para buscar, ver listas de éxitos, playlists y artistas;
- el **reproductor oficial de YouTube** incrustado para reproducir.

No descarga, guarda ni aloja ningún archivo. Por eso se aplican las reglas de YouTube: el vídeo tiene que verse mientras suena, puede haber anuncios y algunas canciones no se pueden incrustar (la app las salta).

**Necesita una clave gratuita de la API de YouTube.** Cómo crearla y guardarla como secreto de GitHub: [docs/youtube-api-key.md](docs/youtube-api-key.md). Sin la clave, la web muestra esas instrucciones.

## Marca

Los logotipos están en [`brand/`](brand/): versión naranja (icono de la app), versión oscura y la mascota sola, en SVG (vectorial, cualquier tamaño) y PNG de 2048 px. Los iconos de la app se regeneran con `npm run icons`.

## Funciones

- Inicio: el número 1 de tu país en grande y del 2 al 6 debajo (España, México, Colombia, Argentina, Puerto Rico, Chile, Perú, EE. UU.), lo que estabas escuchando, géneros y éxitos de otros países.
- 16 géneros: reguetón, urbano, emergentes, bachata, salsa, cumbia, corridos, pop latino, rap en español, flamenco, dembow, pop, rock, electrónica, hip hop y R&B.
- Sin repetidos: cada canción sale una vez (se prefiere el canal oficial), sin versiones «letra», «8D» o «slowed» salvo que las busques, y cada artista una sola vez (canal, VEVO y «Topic» se juntan).
- Buscar canciones, artistas y playlists (al pulsar «Buscar», para ahorrar cupo), con búsquedas recientes.
- Pantallas de playlist y de artista (lo último que ha subido y sus playlists).
- Reproductor: portada grande con el vídeo de YouTube (200×200) en su esquina, aleatorio, repetir (todo / una), cola editable y temporizador de apagado.
- Me gusta en cualquier canción.
- Modo bolsillo: pantalla negra con el vídeo visible y toques bloqueados, para llevar el móvil en el bolsillo con la música sonando (sin bloquearlo).
- Cuenta con tu correo (sin contraseña) para sincronizar la biblioteca entre dispositivos.
- Hecho para ti: mezclas de los artistas que más escuchas, novedades de tus artistas y radio a partir de cualquier canción (menú ···).
- «Tu mes en musica»: minutos, artistas y canciones que más has escuchado (calculado en el dispositivo), con opción de crear una playlist o compartirlo.
- Playlists propias: crear, añadir desde el menú ··· de cualquier canción, guardar la cola, renombrar, ordenar, borrar, compartir con un enlace y copiar o importar playlists de YouTube.
- Biblioteca en el dispositivo, con copia de seguridad para pasarla a otro móvil u ordenador (Ajustes).
- Al volver a abrir la app se recupera la cola y la posición.
- Atajos de teclado en ordenador (lista en Ajustes), teclas multimedia y controles del sistema (Media Session).
- PWA: se puede instalar en la pantalla de inicio; avisa cuando hay una versión nueva.

## Limitaciones

- **En iPhone la música se para al bloquear la pantalla o cambiar de app.** Escuchar en segundo plano es de YouTube Premium. Detalles en [docs/ios-audio.md](docs/ios-audio.md); alternativas legales en [docs/audio-alternativas.md](docs/audio-alternativas.md). Para llevarlo en el bolsillo, usa el modo bolsillo.
- **Cupo diario compartido:** unas 90–100 búsquedas nuevas al día entre todos los usuarios (las listas, playlists y artistas gastan muy poco, y los resultados se guardan en el dispositivo). Se renueva a las 9:00, hora de España.

## Instalar en iPhone

1. Abre la web en **Safari**.
2. Pulsa el botón de compartir y luego **«Añadir a pantalla de inicio»**.
3. Abre Mile desde el icono.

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
