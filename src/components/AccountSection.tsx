import { useEffect, useState } from 'react';
import { AuthError, sendMagicLink, signInWithPastedLink } from '../account/supabase';
import { signOut, syncNow, useAccount } from '../account/sync';
import { player } from '../player/usePlayer';

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function ago(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'hace un momento';
  const m = Math.round(s / 60);
  return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
}

/** Ajustes → Tu cuenta: entrar con un enlace por correo y sincronizar la biblioteca. */
export function AccountSection() {
  const acc = useAccount();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [, tick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!acc.enabled) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof AuthError ? e.message : 'Algo ha fallado. Vuelve a probar.');
    } finally {
      setBusy(false);
    }
  };

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return setError('Escribe un correo válido.');
    void run(async () => {
      await sendMagicLink(v);
      setSentTo(v);
    });
  };

  const paste = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await signInWithPastedLink(link);
      setSentTo(null);
      setLink('');
      player.notify('Has entrado. Sincronizando tu biblioteca…');
    });
  };

  if (acc.signedIn) {
    return (
      <section className="settings__group account">
        <h2 className="section__title">Tu cuenta</h2>
        <p className="account__who">
          Has entrado como <strong>{acc.email ?? 'tu cuenta'}</strong>
        </p>
        <p className="hint" role="status">
          {acc.syncing ? 'Sincronizando…' : acc.error ? `No se pudo sincronizar: ${acc.error}` : acc.lastSync ? `Biblioteca sincronizada ${ago(acc.lastSync)}.` : 'Tu biblioteca se guarda en tu cuenta.'}
        </p>
        <div className="settings__row">
          <button className="btn" disabled={acc.syncing} onClick={() => void syncNow()}>
            Sincronizar ahora
          </button>
          <button className="btn" onClick={() => void run(async () => { await signOut(); player.notify('Has cerrado la sesión'); })}>
            Cerrar sesión
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="settings__group account">
      <h2 className="section__title">Tu cuenta</h2>
      <p className="hint">Entra con tu correo para tener tus me gusta, playlists y artistas en todos tus dispositivos. No hace falta contraseña.</p>
      {!sentTo ? (
        <form className="account__form" onSubmit={send}>
          <input className="text-input" type="email" inputMode="email" autoComplete="email" placeholder="tu@correo.com" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} aria-label="Correo electrónico" />
          <button className="btn btn--primary" type="submit" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar enlace'}
          </button>
        </form>
      ) : (
        <div className="account__sent" role="status">
          <p>
            Te hemos enviado un correo a <strong>{sentTo}</strong>. Abre el enlace <strong>desde este dispositivo</strong> para entrar. Si no llega, mira en «Spam».
          </p>
          <button className="link-btn" onClick={() => setSentTo(null)}>
            Usar otro correo
          </button>
        </div>
      )}
      {(sentTo || isStandalone()) && (
        <form className="account__paste" onSubmit={paste}>
          <label htmlFor="magic-link">¿Tienes Mile instalada en el iPhone? El enlace se abrirá en Safari: mantén pulsado el botón del correo, elige «Copiar enlace» y pégalo aquí.</label>
          <div className="import-form__row">
            <input id="magic-link" className="text-input" inputMode="url" placeholder="Pega el enlace del correo" value={link} onChange={(e) => { setLink(e.target.value); setError(''); }} />
            <button className="btn btn--primary" type="submit" disabled={busy || !link.trim()}>
              Entrar
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="import-form__error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
