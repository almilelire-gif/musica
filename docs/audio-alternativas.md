# Escuchar con la pantalla bloqueada: alternativas legales

Mile reproduce hoy con el reproductor incrustado de YouTube. Ese reproductor **no** puede sonar con el
iPhone bloqueado: iOS pausa los vídeos incrustados al bloquear, y las normas de YouTube para apps prohíben
la reproducción en segundo plano. Mile no intenta saltarse esa pausa (ni reintentos, ni trucos).

Este documento recoge cómo dar audio en segundo plano **sin** depender del iframe de YouTube, y lo que
exige cada opción en iOS.

## 1. Qué hace falta en iOS para sonar en segundo plano

| Dónde suena | ¿Sigue con la pantalla bloqueada? | Requisitos |
|---|---|---|
| Iframe de YouTube (lo actual) | No | — (prohibido por YouTube aunque se pudiera) |
| `<audio>` de HTML en Safari | Sí, normalmente | El audio debe venir de una URL directa (no de un iframe de terceros) y con permiso para usarse así. Media Session para los controles de la pantalla de bloqueo. |
| `<audio>` en la app instalada (PWA) | Irregular según la versión de iOS | Igual que arriba; hay que probarlo en cada versión. |
| App nativa (Swift o Capacitor) | Sí | `UIBackgroundModes = audio` en `Info.plist`, `AVAudioSession` en modo `.playback`, y `AVPlayer` o MusicKit. Cuenta de Apple Developer (99 $/año) y revisión de la App Store. |
| App de otro servicio (Spotify, Apple Music…) | Sí | Mile solo abre la canción en esa app; la reproducción es suya. |

**Regla de oro:** el segundo plano solo es posible con audio cuyo proveedor permita usarlo así
(licencia o API que lo autorice). El origen técnico (iframe, `<audio>`, nativo) no lo hace legal por sí solo.

## 2. Opciones

### A. Apple Music (MusicKit)
- **Qué da:** catálogo completo, portadas oficiales, sin vídeo, segundo plano (seguro en app nativa;
  en web, probable pero sin garantía en iPhone).
- **Requisitos:** Apple Developer Program (≈99 $/año) para el token de desarrollador; cada usuario con
  suscripción a Apple Music (si no, fragmentos de 30 s). Hay informes de que la reproducción completa en apps
  de la App Store exige cuenta de empresa.
- **Encaje en Mile:** proveedor «apple» que, si el usuario ha conectado Apple Music, toma la canción por
  ISRC o por búsqueda (artista + título + duración).

### B. Spotify
- **Web Playback SDK:** exige Premium y no funciona en Safari de iPhone. Además, sin ser empresa con
  250.000 usuarios al mes, la app queda limitada a 5 usuarios.
- **Lo viable para un grupo pequeño:** «abrir en Spotify». Mile copia las playlists a la cuenta de Spotify
  de cada uno y abre canciones o playlists en la app de Spotify. Spotify gratuito permite elegir canciones
  en el móvil (con anuncios y límites) y suena con la pantalla bloqueada.
- **Contras:** la música suena en Spotify, no en Mile; máximo 5 personas.

### C. SoundCloud
- **Requisitos:** suscripción Artist Pro para registrar la app; la clave secreta debe quedarse en un
  servidor (p. ej., una función de Supabase) que entregue tokens.
- **Qué da:** streams HLS/MP3 reproducibles con `<audio>` (segundo plano en Safari) y portadas.
  Obligatorio citar y enlazar a SoundCloud.
- **Contras:** las canciones de discográficas grandes suelen salir como fragmentos de 30 s por la API.
  Hay que comprobarlo con canciones reales antes de invertir.

### D. Audius
- **Qué da:** gratis, canciones enteras, `<audio>`, portadas.
- **Contras:** casi solo artistas independientes. Hay muchas cuentas que resuben música de otros: solo se
  pueden usar cuentas **verificadas cuyo nombre coincide con el artista**.

### E. Radios en directo con licencia
- **Qué da:** emisoras reales (directorio Radio Browser) por `<audio>`, gratis y en segundo plano.
- **Contras:** no se elige la canción. Solo emisoras con stream HTTPS (Mile se sirve por HTTPS).

### F. «Tu música» (archivos propios)
- **Qué da:** cada usuario sube sus MP3 comprados a su cuenta (Supabase Storage) y Mile los reproduce con
  `<audio>` y URLs firmadas, en segundo plano.
- **Contras:** hay que tener las canciones; no se pueden compartir entre usuarios.

### G. Proveedores con licencia para empresas
- Feed.fm (estilo radio, con grandes discográficas) o Tuned Global (plataforma a la carta). Precio de
  empresa; para la carta completa hacen falta además contratos con discográficas.

## 3. Arquitectura propuesta: proveedores de reproducción

El catálogo (buscar, éxitos, géneros) sigue saliendo de YouTube. Lo que cambia es **desde dónde suena**
cada canción: un «resolvedor» elige el primer proveedor permitido que la tenga.

```ts
/** Qué sabe hacer un proveedor. */
interface ProviderCaps {
  /** Puede seguir sonando con la pantalla bloqueada. */
  background: boolean;
  /** Exige un vídeo visible (YouTube). */
  needsVisibleVideo: boolean;
}

interface PlaybackProvider {
  id: 'apple' | 'soundcloud' | 'audius' | 'own' | 'youtube';
  caps: ProviderCaps;
  /** ¿Está disponible para este usuario (cuenta conectada, suscripción…)? */
  available(): boolean;
  /** Busca la misma canción. Debe ser la oficial (artista verificado/propietario) y durar lo mismo (±3 s). */
  resolve(track: Track, signal: AbortSignal): Promise<PlayableSource | null>;
}

type PlayableSource =
  | { kind: 'audio'; url: string; artwork?: string; attribution?: { name: string; href: string } }
  | { kind: 'youtube'; videoId: string };
```

Y el motor de reproducción (`PlayerEngine`) usaría un backend compuesto:

- `AudioBackend` (un `<audio>` con Media Session) para `kind: 'audio'`.
- `YouTubeBackend` (el actual) para `kind: 'youtube'`.

### Reglas para que sea estable y cumpla las normas

1. **Orden de preferencia:** proveedores con `background: true` primero; YouTube el último.
2. **Coincidencia segura:** por ISRC cuando el proveedor lo ofrezca (Apple Music); si no, artista + título
   normalizados + duración ±3 s, y **solo** cuentas oficiales. Ante la duda, YouTube.
3. **Resolver por adelantado:** la canción actual y las dos siguientes de la cola, con caché, para que el
   cambio sea inmediato y el primer toque del usuario arranque el audio (requisito de iOS).
4. **Con la pantalla bloqueada:** si la siguiente canción solo existe en YouTube, la cola **se detiene** ahí
   (no se fuerza nada); al volver a la app el usuario decide.
5. **Atribución:** mostrar de dónde viene cada canción (SoundCloud y Audius lo exigen).

## 4. Qué haría primero

1. Comprobar cobertura real (Apple Music o SoundCloud) con 50 canciones de las que escucháis.
2. Si la cobertura es buena, implementar `AudioBackend` + el resolvedor con ese proveedor.
3. Si hace falta segundo plano garantizado en iPhone, envolver Mile en una app nativa (Capacitor) con
   `UIBackgroundModes = audio`, usando el mismo código web.
