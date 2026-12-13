import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { registerServiceWorker } from './updates';
import { consumeAuthRedirect, getSession } from './account/supabase';
import { startSync } from './account/sync';
import { player } from './player/usePlayer';
import { consumeSpotifyRedirect } from './import/spotify';
// Letra de cartel para los titulares y una grotesca con carácter para el resto.
import '@fontsource/anton/latin-400.css';
import '@fontsource-variable/bricolage-grotesque';
import './styles.css';

// Vuelta del enlace del correo (#access_token=…): se lee antes de arrancar el router.
void consumeAuthRedirect().then((err) => {
  if (err) player.notify(err);
  else if (getSession()) player.notify('Has entrado. Sincronizando tu biblioteca…');
});
startSync();
// Vuelta de Spotify (?code=…): se cambia por el acceso y se abre la pantalla de importar.
consumeSpotifyRedirect();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker: solo cachea la propia app (para que abra rápido y funcione como PWA).
// No toca el audio ni la API: interceptar streams de audio da problemas en iOS.
if (import.meta.env.PROD) registerServiceWorker();
