import { useState } from 'react';
import { Link } from 'react-router-dom';
import { REGIONS } from '../api/youtube';
import { library } from '../library/store';
import { player } from '../player/usePlayer';
import { setRegion, useRegion } from '../settings';
import { BackButton } from './PageHeader';

export function SettingsScreen() {
  const region = useRegion();
  const [confirm, setConfirm] = useState(false);

  const clearAll = () => {
    library.clearAll();
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('musica.')) localStorage.removeItem(k);
    } catch {
      /* sin almacenamiento */
    }
    setConfirm(false);
    player.notify('Datos borrados de este dispositivo');
  };

  return (
    <div className="page settings">
      <BackButton />
      <h1 className="page__title">Ajustes</h1>

      <section className="settings__group">
        <h2 className="section__title">País</h2>
        <p className="hint">Para las listas de lo más escuchado y los resultados de búsqueda.</p>
        <div className="chips" role="radiogroup" aria-label="País">
          {REGIONS.map((r) => (
            <button key={r.id} role="radio" aria-checked={r.id === region} className={`chip ${r.id === region ? 'is-active' : ''}`} onClick={() => setRegion(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </section>

      <section className="settings__group">
        <h2 className="section__title">Tus datos</h2>
        <p className="hint">Tus me gusta, playlists e historial se guardan solo en este dispositivo.</p>
        {confirm ? (
          <div className="settings__row">
            <button className="btn btn--danger" onClick={clearAll}>
              Sí, borrarlo todo
            </button>
            <button className="btn" onClick={() => setConfirm(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button className="btn" onClick={() => setConfirm(true)}>
            Borrar mis datos
          </button>
        )}
      </section>

      <section className="settings__group">
        <h2 className="section__title">Información</h2>
        <Link className="settings__link" to="/privacy">
          Privacidad y condiciones
        </Link>
        <a className="settings__link" href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">
          Condiciones del Servicio de YouTube
        </a>
        <a className="settings__link" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Política de Privacidad de Google
        </a>
      </section>
    </div>
  );
}
