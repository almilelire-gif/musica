# Configurar la clave de la API de YouTube

La app busca canciones, listas de éxitos, artistas y playlists con la **API de datos de YouTube (v3)**, que es gratuita pero necesita una clave. Solo hay que crearla una vez y tarda unos 5 minutos.

> **No pegues nunca la clave en un chat, un issue o un commit.** Va solo en un secreto de GitHub (paso 3).

## 1. Crear la clave en Google Cloud

1. Entra en <https://console.cloud.google.com/> con tu cuenta de Google.
2. Arriba, en el selector de proyectos, pulsa **Proyecto nuevo**. Ponle por nombre `musica` y créalo. No hace falta tarjeta ni facturación.
3. Con el proyecto seleccionado, ve a **APIs y servicios → Biblioteca**, busca **YouTube Data API v3** y pulsa **Habilitar**.
4. Ve a **APIs y servicios → Credenciales → Crear credenciales → Clave de API**. Google te enseña la clave: **no la cierres todavía**.

## 2. Restringir la clave (importante)

La clave queda dentro del JavaScript de la web, así que cualquiera puede verla. Las restricciones hacen que solo funcione desde tu web y solo para YouTube:

1. En la lista de credenciales, pulsa la clave que acabas de crear.
2. **Restricciones de aplicaciones → Sitios web.** Añade:
   - `https://almilelire-gif.github.io/*`
   - (opcional, para desarrollar en tu Mac) `http://localhost:5173/*`
3. **Restricciones de API → Restringir clave** y marca solo **YouTube Data API v3**.
4. **Guardar.** Los cambios pueden tardar unos minutos en aplicarse.

## 3. Guardar la clave en GitHub

1. Abre <https://github.com/almilelire-gif/musica/settings/secrets/actions>.
2. **New repository secret.**
3. Nombre: `YOUTUBE_API_KEY`. Valor: la clave. **Add secret.**
4. Ve a la pestaña **Actions**, abre **Publicar en GitHub Pages** y pulsa **Run workflow**, o simplemente haz un push. En un par de minutos la web ya busca en YouTube.

## Para desarrollar en local

Crea un archivo `.env.local` en la raíz del proyecto (Git lo ignora, no se sube):

```
VITE_YOUTUBE_API_KEY=tu-clave
```

y ejecuta `npm run dev`.

## El cupo diario

Google da **10.000 unidades al día por proyecto**, compartidas por todas las personas que usen tu web:

| Acción en la app | Coste aproximado |
|---|---|
| Una búsqueda (o abrir un género por primera vez) | ~102 unidades |
| Lista de éxitos de un país | 1 unidad |
| Abrir una playlist o un artista | 2–5 unidades |

Es decir, unas **90–100 búsquedas nuevas al día** en total, más miles de aperturas de listas, playlists y artistas. La app guarda los resultados en el dispositivo (búsquedas y géneros 24 h, listas de éxitos 3 h, playlists y artistas 6 h) y solo busca al pulsar **Buscar**, no a cada letra.

Si se agota, la app lo dice con un mensaje claro. El cupo se renueva a medianoche, hora del Pacífico (las 9:00 en España). Reproducir no gasta cupo: el reproductor de YouTube no usa la API de datos.

Si se queda corto, se puede pedir más cupo gratis a Google en **APIs y servicios → YouTube Data API v3 → Cuotas** (rellenando un formulario de auditoría), o crear otro proyecto con su propia clave.
