import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { REGIONS } from '../api/youtube';
import { library } from '../library/store';
import { searches } from '../library/searches';
import { stats } from '../library/stats';
import { SHORTCUTS } from '../components/shortcuts';
import { AccountSection } from '../components/AccountSection';
import { deleteAccountData } from '../account/sync';
import { player } from '../player/usePlayer';
import { setRegion, useRegion } from '../settings';
import { BackButton } from './PageHeader';

export function SettingsScreen() {
  const region = useRegion();
  const [confirm, setConfirm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ ...library.exportData(), stats: stats.get() }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mile-copia-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    player.notify('Copia descargada');
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      const added = library.importData(json);
      stats.importMonths(json.stats);
      player.notify(added ? `Copia importada: ${added} cosas nuevas` : 'Copia importada: ya tenías todo');
    } catch (e) {
      player.notify(e instanceof SyntaxError ? 'Este archivo no es una copia de Mile.' : (e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const clearAll = async () => {
    try {
      await deleteAccountData();
    } catch {
      player.notify('No se pudo borrar la copia de tu cuenta. Revisa la conexión.');
      return;
    }
    library.clearAll();
    searches.clear();
    stats.clear();
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('musica.')) localStorage.removeItem(k);
      for (const k of Object.keys(sessionStorage)) if (k.startsWith('musica.')) sessionStorage.removeItem(k);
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

      <AccountSection />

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
        <p className="hint">Tus me gusta, playlists e historial se guardan en este dispositivo (y en tu cuenta si has entrado). También puedes descargar una copia. «Borrar mis datos» los borra de aquí y de tu cuenta.</p>
        <div className="settings__row">
          <button className="btn" onClick={exportBackup}>
            Descargar copia
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Importar copia
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void importBackup(e.target.files?.[0])} aria-label="Archivo de copia" />
        </div>
        {confirm ? (
          <div className="settings__row">
            <button className="btn btn--danger" onClick={() => void clearAll()}>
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

      <section className="settings__group settings__keys">
        <h2 className="section__title">Atajos de teclado</h2>
        <p className="hint">En el ordenador.</p>
        <dl className="keys">
          {SHORTCUTS.map(([k, what]) => (
            <div key={k} className="keys__row">
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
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
