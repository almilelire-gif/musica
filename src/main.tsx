import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { registerServiceWorker } from './updates';
import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Service worker: solo cachea la propia app (para que abra rápido y funcione como PWA).
// No toca el audio ni la API: interceptar streams de audio da problemas en iOS.
if (import.meta.env.PROD) registerServiceWorker();
