# Mile

Reproductor de música **gratuito, en el navegador**, con el catálogo de YouTube. Funciona en ordenador y en iPhone/Android, y se puede añadir a la pantalla de inicio como si fuera una app. Sin App Store, sin cuentas y sin servidores propios.

**Web:** https://almilelire-gif.github.io/musica/

## De dónde sale la música

De **YouTube**: todo el catálogo que haya allí (reguetón, urbano, artistas emergentes, listas de éxitos por país…). La app solo usa las herramientas oficiales de YouTube:

- la **API de datos de YouTube (v3)** para buscar, ver listas de éxitos, playlists y artistas;
- el **reproductor oficial de YouTube** incrustado para reproducir.

No descarga, guarda ni aloja ningún archivo. Por eso se aplican las reglas de YouTube: el vídeo tiene que verse mientras suena, puede haber anuncios y algunas canciones no se pueden incrustar (la app las salta).

### Catálogo de discos

Además, las discografías (álbumes, EP y singles con sus canciones y portadas) vienen de **[MusicBrainz](https://musicbrainz.org)**, la base de datos abierta de música (datos de dominio público, CC0), y las portadas de **[Cover Art Archive](https://coverartarchive.org)**. No necesita clave ni gasta cupo de YouTube.

Al tocar una canción de un disco (o de una playlist importada), Mile busca su **vídeo oficial** en YouTube (canal del artista o su canal «Topic», mismo título, duración parecida y sin directos ni versiones) y suena con el reproductor de YouTube. El vídeo encontrado se guarda en el dispositivo y en una **caché compartida** en Supabase (tabla `video_map`), así que cada canción solo se busca una vez para todos. Se vuelve a comprobar a los 30 días.

**Portadas oficiales en toda la app.** Cualquier canción (del top, de la búsqueda, de una playlist importada…) busca su portada en MusicBrainz por ISRC o por título y artista, y se queda con el disco o single **oficial más antiguo** que la contiene (nunca recopilatorios, directos, remixes ni bandas sonoras). La portada sale de Cover Art Archive; si no hay, se queda la miniatura de YouTube. Se busca de una en una (MusicBrainz pide una petición por segundo), se guarda en el dispositivo (180 días; si no hay, se reintenta a los 14) y en la tabla compartida `cover_map` de Supabase. También se usa en la pantalla de bloqueo.

Se eligió MusicBrainz porque las condiciones de otros catálogos no lo permiten: las de Deezer prohíben combinar sus datos con vídeo, asociarlos a otras marcas y montar apps de música a la carta; las de Spotify prohíben integrar su catálogo con contenido de otro servicio.

### Importar de Spotify

En la Biblioteca (y al crear una playlist) está **Importar de Spotify**. La política de desarrolladores de Spotify permite llevar a otro servicio los metadatos de las playlists **propias** del usuario, y eso es lo único que se lee: nombre de la playlist, título, artistas, duración e ISRC. Ni audio ni portadas de Spotify.

- **Con un archivo** (para cualquiera): en Spotify, *Cuenta → Privacidad → Descargar tus datos* y subir `Playlist1.json`; también vale un CSV (Exportify) o una lista pegada «Artista - Canción».
- **Conectando la cuenta** (botón verde): necesita una app en [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) con la Web API, redirect URI `https://almilelire-gif.github.io/musica/` y su *Client ID* guardado como **variable** del repositorio `SPOTIFY_CLIENT_ID` (no es secreto). Las apps *Personal* de Spotify exigen que el dueño tenga Premium y solo admiten al dueño y a 5 personas añadidas en *User Management*. Sin esa variable el botón no aparece y queda la opción del archivo.

**Necesita una clave gratuita de la API de YouTube.** Cómo crearla y guardarla como secreto de GitHub: [docs/youtube-api-key.md](docs/youtube-api-key.md). Sin la clave, la web muestra esas instrucciones.

## Marca

Los logotipos están en [`brand/`](brand/): versión naranja (icono de la app), versión oscura y la mascota sola, en SVG (vectorial, cualquier tamaño) y PNG de 2048 px. Los iconos de la app se regeneran con `npm run icons`.

## Funciones

- Inicio: el número 1 de tu país en grande y del 2 al 6 debajo (España, México, Colombia, Argentina, Puerto Rico, Chile, Perú, EE. UU.), lo que estabas escuchando, géneros y éxitos de otros países.
- 16 géneros: reguetón, urbano, emergentes, bachata, salsa, cumbia, corridos, pop latino, rap en español, flamenco, dembow, pop, rock, electrónica, hip hop y R&B.
- Sin repetidos: cada canción sale una vez (se prefiere el canal oficial), sin versiones «letra», «8D» o «slowed» salvo que las busques, y cada artista una sola vez (canal, VEVO y «Topic» se juntan).
- Buscar canciones, artistas y playlists (al pulsar «Buscar», para ahorrar cupo), con búsquedas recientes.
- Pantallas de playlist y de artista (lo último que ha subido, su discografía completa y sus playlists).
- Discos: cada álbum, EP o single con todas sus canciones; en Buscar salen los discos del artista buscado.
- Importar playlists de Spotify (archivo de datos de la cuenta, CSV, lista pegada o conectando la cuenta).
- Reproductor: la portada manda; el vídeo de YouTube (200×200, el mínimo) va en una ficha debajo, junto al título, igual que en el mini-reproductor; aleatorio, repetir (todo / una), cola editable y temporizador de apagado.
- Me gusta en cualquier canción.
- Cuenta con tu correo (sin contraseña) para sincronizar la biblioteca entre dispositivos.
- Hecho para ti: mezclas de los artistas que más escuchas, novedades de tus artistas y radio a partir de cualquier canción (menú ···).
- «Tu mes en Mile»: minutos, artistas y canciones que más has escuchado (calculado en el dispositivo), con opción de crear una playlist o compartirlo.
- Playlists propias: crear, añadir desde el menú ··· de cualquier canción, guardar la cola, renombrar, ordenar, borrar, compartir con un enlace y copiar o importar playlists de YouTube.
- Biblioteca en el dispositivo, con copia de seguridad para pasarla a otro móvil u ordenador (Ajustes).
- Al volver a abrir la app se recupera la cola y la posición.
- Atajos de teclado en ordenador (lista en Ajustes), teclas multimedia y controles del sistema (Media Session).
- PWA: se puede instalar en la pantalla de inicio; avisa cuando hay una versión nueva.

## Limitaciones

- **En iPhone la música se para al bloquear la pantalla o cambiar de app.** Escuchar en segundo plano es de YouTube Premium. Detalles en [docs/ios-audio.md](docs/ios-audio.md); alternativas legales en [docs/audio-alternativas.md](docs/audio-alternativas.md).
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

Cada push a `main` o a `claude/nice-rubin-3h7nb9` compila, pasa las pruebas y publica en GitHub Pages (`.github/workflows/deploy.yml`). La clave se toma del secreto `YOUTUBE_API_KEY`. Si usas cuentas, ejecuta `supabase/schema.sql` en el *SQL Editor* de Supabase (crea `libraries`, `video_map` y `cover_map`).

## Estructura

```
src/
  api/types.ts        Modelo de datos propio (Track, Playlist, Artist)
  api/youtube.ts      Adaptador de la API de YouTube (búsqueda, éxitos, playlists, artistas, limpieza de títulos)
  api/useQuery.ts     Peticiones con caché en memoria y en el dispositivo
  player/engine.ts    Motor de reproducción (cola, aleatorio, repetir, Media Session, persistencia)
  player/youtube.ts   Reproductor oficial de YouTube (IFrame API) detrás de una interfaz MediaBackend
  player/usePlayer.ts Conexión del motor con React
  catalog/musicbrainz.ts  Catálogo abierto: discografías, discos y búsqueda de discos (1 petición/s, caché 1 día)
  catalog/resolve.ts  Canción del catálogo → vídeo oficial de YouTube (caché local + compartida)
  import/spotify.ts   Importar playlists de Spotify (PKCE, Playlist1.json, CSV, texto)
  library/store.ts    Biblioteca en localStorage
  components/         Interfaz reutilizable (mini-reproductor, reproductor completo, filas, tarjetas…)
  screens/            Pantallas (Inicio, Buscar, Playlist, Artista, Género, Biblioteca)
public/
  manifest.webmanifest, sw.js, icons/   PWA
```

El motor no sabe nada de YouTube: habla con un `MediaBackend`. Otra fuente de música solo necesita su adaptador (`api/`) y su backend (`player/`).

## Origen

Inspirado en [Gopalakrishnan-V/spotify-clone](https://github.com/Gopalakrishnan-V/spotify-clone) (React Native). Esta versión es una app web nueva: aquel proyecto dependía de los fragmentos de 30 s de la API de Spotify, que ya no están disponibles para apps nuevas, y no tenía versión web.
