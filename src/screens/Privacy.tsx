import { BackButton } from './PageHeader';

/**
 * Política de privacidad y condiciones.
 * Las normas de la API de YouTube exigen que la app la tenga, que diga que usa los servicios
 * de la API de YouTube y que enlace a las Condiciones de YouTube y a la Política de Privacidad de Google.
 */
export function PrivacyScreen() {
  return (
    <div className="page prose">
      <BackButton />
      <h1 className="page__title">Privacidad y condiciones</h1>
      <p className="hint">Última actualización: diciembre de 2026.</p>

      <h2>Qué es esta app</h2>
      <p>
        Mile es un reproductor web gratuito que usa los <strong>Servicios de la API de YouTube</strong>: busca y muestra contenido de YouTube con la
        API de datos de YouTube y lo reproduce con el reproductor oficial de YouTube. No aloja, descarga ni modifica ningún vídeo o audio.
      </p>

      <h2>Condiciones de YouTube</h2>
      <p>
        Al usar Mile aceptas las{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          Condiciones del Servicio de YouTube
        </a>
        . El contenido que ves pertenece a sus autores y se reproduce en YouTube, con sus anuncios.
      </p>

      <h2>Qué datos se guardan</h2>
      <ul>
        <li>
          <strong>En tu dispositivo</strong> (almacenamiento local del navegador): tus me gusta, playlists, artistas seguidos, historial, cola de
          reproducción, ajustes y una copia temporal de resultados de YouTube para ir más rápido.
        </li>
        <li>
          <strong>En tu cuenta, solo si entras con tu correo</strong>: tu correo y una copia de tu biblioteca (me gusta, playlists, artistas,
          historial y estadísticas de escucha), guardados en Supabase (servidores en la Unión Europea) para sincronizarlos entre tus dispositivos.
          Nadie más puede leerlos. «Borrar mis datos» en Ajustes borra esa copia; para borrar también la cuenta, pídelo en GitHub.
        </li>
        <li>
          <strong>Vídeos de las canciones de los discos</strong>: cuando Mile encuentra el vídeo de YouTube de una canción, guarda la pareja
          «canción → vídeo» en tu dispositivo y, si tienes cuenta, en una lista compartida para que nadie tenga que volver a buscarla. Esa lista
          no contiene nada tuyo (ni quién la añadió).
        </li>
        <li>
          <strong>Spotify, solo si importas</strong>: con un archivo, se lee en tu dispositivo y no se envía a ningún sitio. Si conectas tu cuenta,
          Mile solo lee los nombres de tus playlists y sus canciones; el permiso se guarda en esta pestaña del navegador y se olvida al cerrarla. No
          ve tu contraseña ni puede cambiar nada en Spotify.
        </li>
        <li>Los datos de YouTube guardados se actualizan cada 7 días; lo que ya no existe en YouTube se borra. La cola guardada caduca a los 30 días.</li>
        <li>Mile no usa cookies propias ni herramientas de seguimiento o publicidad, y no vende ni comparte tus datos.</li>
      </ul>

      <h2>Qué datos recibe Google</h2>
      <p>
        Para buscar y reproducir, tu navegador se conecta directamente con YouTube y Google, que reciben datos técnicos como tu dirección IP, y el
        reproductor de YouTube puede usar cookies. Google los trata según su{' '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Política de Privacidad
        </a>
        .
      </p>

      <h2>Otros servicios</h2>
      <p>
        Las discografías y las portadas oficiales vienen de{' '}
        <a href="https://musicbrainz.org" target="_blank" rel="noreferrer">
          MusicBrainz
        </a>{' '}
        y las portadas de{' '}
        <a href="https://coverartarchive.org" target="_blank" rel="noreferrer">
          Cover Art Archive
        </a>
        : tu navegador se conecta con ellos (reciben tu dirección IP) y, para encontrar la portada de una canción, se les manda su título, su
        artista y su ISRC, nunca quién eres. La portada encontrada se guarda en tu dispositivo y, si hay cuentas, en una lista compartida de
        canción → portada que no dice quién la escuchó. Si importas desde Spotify conectando tu
        cuenta, Spotify aplica su{' '}
        <a href="https://www.spotify.com/legal/privacy-policy/" target="_blank" rel="noreferrer">
          política de privacidad
        </a>
        .
      </p>

      <h2>Borrar tus datos</h2>
      <p>
        Puedes borrarlo todo en <strong>Ajustes → Borrar mis datos</strong>, o borrando los datos de este sitio en tu navegador. Si conectas tu cuenta
        de Google en el futuro, podrás retirar el permiso en{' '}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
          la configuración de seguridad de Google
        </a>
        .
      </p>

      <h2>Contacto</h2>
      <p>
        Para cualquier duda, abre una consulta en{' '}
        <a href="https://github.com/almilelire-gif/musica/issues" target="_blank" rel="noreferrer">
          el repositorio del proyecto
        </a>
        .
      </p>
    </div>
  );
}
