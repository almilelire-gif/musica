# Musica

Reproductor de música **gratuito, en el navegador**, con canciones completas. Funciona en ordenador y en iPhone/Android, y se puede añadir a la pantalla de inicio como si fuera una app. Sin App Store, sin cuentas y sin servidores propios.

**Web:** https://almilelire-gif.github.io/musica/

## De dónde sale la música

De [Audius](https://audius.co), una plataforma de streaming gratuita y legal en la que los artistas suben su música. Su API es pública, no pide clave y permite reproducir las canciones completas desde el navegador. La app no guarda ni aloja ningún archivo de audio.

**Ojo con el catálogo:** Audius es música de artistas independientes, DJs, remixes y productores. **No incluye el catálogo de las discográficas** (los originales de Bad Bunny, Rosalía, etc.). Ningún servicio gratuito y legal ofrece ese catálogo completo a apps de terceros.

## Funciones

- Inicio: tendencias de la semana, playlists populares, descubrimientos underground y escuchado recientemente.
- Buscar canciones, artistas y playlists, y explorar por género con tendencias por semana, mes, año o de siempre.
- Pantallas de playlist/álbum y de artista.
- Reproductor completo: aleatorio, repetir (todo / una), barra de progreso y cola editable ("a continuación", "añadir a la cola", quitar).
- Biblioteca en el dispositivo: favoritos, playlists guardadas, artistas seguidos e historial.
- Al volver a abrir la app se recupera la cola y la posición.
- Controles en la pantalla de bloqueo, el centro de control y las teclas multimedia (Media Session): título, artista, carátula, play/pausa, anterior/siguiente y saltar a un punto.
- PWA: se puede instalar en la pantalla de inicio.

## Instalar en iPhone

1. Abre la web en **Safari**.
2. Pulsa el botón de compartir y luego **«Añadir a pantalla de inicio»**.
3. Abre Musica desde el icono.

Antes de usarla como app, lee [docs/ios-audio.md](docs/ios-audio.md): explica qué esperar del audio en segundo plano en iOS y cómo probarlo.

## Desarrollo

Requiere Node 22 o superior.

```bash
npm install
npm run dev        # servidor local en http://localhost:5173
npm test           # pruebas unitarias del reproductor y del adaptador
npm run build      # compilación de producción en dist/
npm run icons      # regenera los PNG del icono a partir de public/icons/icon.svg
```

Cada push a `main` o a `claude/nice-rubin-3h7nb9` compila, pasa las pruebas y publica en GitHub Pages (`.github/workflows/deploy.yml`).

## Estructura

```
src/
  api/types.ts        Modelo de datos propio (Track, Playlist, Artist)
  api/audius.ts       Adaptador de Audius: la única parte que conoce el formato de Audius
  api/useQuery.ts     Peticiones con caché en memoria
  player/engine.ts    Motor de reproducción (cola, aleatorio, repetir, Media Session, persistencia)
  player/usePlayer.ts Conexión del motor con React
  library/store.ts    Biblioteca en localStorage
  components/         Interfaz reutilizable (mini-reproductor, reproductor completo, filas, tarjetas…)
  screens/            Pantallas (Inicio, Buscar, Playlist, Artista, Género, Biblioteca)
public/
  manifest.webmanifest, sw.js, icons/   PWA
```

Para añadir otra fuente de música (por ejemplo Jamendo o un servidor propio), basta con escribir otro adaptador que devuelva los tipos de `api/types.ts`.

## Origen

Inspirado en [Gopalakrishnan-V/spotify-clone](https://github.com/Gopalakrishnan-V/spotify-clone) (React Native). Esta versión es una app web nueva: aquel proyecto dependía de los fragmentos de 30 s de la API de Spotify, que ya no están disponibles para apps nuevas, y no tenía versión web.
