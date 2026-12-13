import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconSpotify } from '../components/Icons';
import { plural } from '../components/format';
import { library } from '../library/store';
import { player } from '../player/usePlayer';
import {
  parseFile,
  parseText,
  spotify,
  spotifyConnectEnabled,
  spotifyConnected,
  spotifyDisconnect,
  spotifyLogin,
  spotifyRedirectResult,
  type ImportedPlaylist,
  type SpotifyPlaylistInfo,
} from '../import/spotify';
import { BackButton } from './PageHeader';

/** Pasar playlists de Spotify a Mile: conectando la cuenta o subiendo un archivo. */
export function ImportSpotifyScreen() {
  const navigate = useNavigate();
  const [connected, setConnected] = useState(spotifyConnected());
  const [lists, setLists] = useState<SpotifyPlaylistInfo[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [found, setFound] = useState<ImportedPlaylist[] | null>(null);
  const [text, setText] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Vuelta de Spotify: espera el código y carga tus playlists.
  useEffect(() => {
    let off = false;
    void spotifyRedirectResult().then((err) => {
      if (off) return;
      if (err) setError(err);
      setConnected(spotifyConnected());
    });
    return () => {
      off = true;
    };
  }, []);

  useEffect(() => {
    if (!connected) return;
    const ctl = new AbortController();
    setError('');
    spotify
      .myPlaylists(ctl.signal)
      .then(setLists)
      .catch((e: Error) => {
        if (e.name === 'AbortError') return;
        setError(e.message);
        setConnected(spotifyConnected());
      });
    return () => ctl.abort();
  }, [connected]);

  const save = (name: string, tracks: ImportedPlaylist['tracks']) => {
    const id = library.createPlaylist(name, tracks, 'spotify');
    player.notify(`«${name}» importada: ${plural(tracks.length, 'canción', 'canciones')}`);
    return id;
  };

  const importSpotify = async (p: SpotifyPlaylistInfo) => {
    setBusy(p.id);
    setError('');
    try {
      const tracks = await spotify.playlistTracks(p.id);
      if (!tracks.length) throw new Error('Esa playlist no tiene canciones que se puedan pasar.');
      navigate(`/my/${save(p.name, tracks)}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const res = parseFile(await file.text(), file.name);
      if (!res.length) throw new Error('No hemos encontrado canciones en ese archivo.');
      setFound(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const importFound = (p: ImportedPlaylist) => {
    save(p.name, p.tracks);
    setFound((cur) => cur?.filter((x) => x.id !== p.id) ?? null);
  };

  const importAll = () => {
    if (!found) return;
    found.forEach((p) => save(p.name, p.tracks));
    player.notify(`${plural(found.length, 'playlist importada', 'playlists importadas')}`);
    setFound(null);
    navigate('/library');
  };

  const importText = (e: React.FormEvent) => {
    e.preventDefault();
    const res = parseText(text, 'Lista importada');
    if (!res.length) return setError('Escribe una canción por línea, así: «Quevedo - Columbia».');
    setText('');
    navigate(`/my/${save(res[0].name, res[0].tracks)}`);
  };

  return (
    <div className="page import-page">
      <BackButton />
      <header className="import-head">
        <IconSpotify size={44} />
        <div>
          <h1 className="page__title">Importar de Spotify</h1>
          <p className="hint">Pasa tus playlists a Mile. Cada canción sonará con su vídeo oficial de YouTube; la primera vez que suene se busca y luego ya va directa.</p>
        </div>
      </header>

      {error && (
        <p className="import-error" role="alert">
          {error}
        </p>
      )}

      {spotifyConnectEnabled && (
        <section className="import-card">
          <h2 className="import-card__title">Con tu cuenta de Spotify</h2>
          {!connected ? (
            <>
              <p className="hint">Mile solo lee los nombres de tus playlists y sus canciones. No ve tu contraseña ni puede cambiar nada.</p>
              <button className="btn btn--spotify" onClick={() => spotifyLogin().catch((e: Error) => setError(e.message))}>
                <IconSpotify size={20} mono /> Conectar con Spotify
              </button>
            </>
          ) : !lists ? (
            <p className="hint">Cargando tus playlists…</p>
          ) : lists.length === 0 ? (
            <p className="hint">No tienes playlists creadas por ti. Spotify solo deja pasar las que has hecho tú.</p>
          ) : (
            <>
              <ul className="import-list">
                {lists.map((p) => (
                  <li key={p.id} className="import-item">
                    <span className="import-item__text">
                      <span className="import-item__name">{p.name}</span>
                      <span className="import-item__sub">{plural(p.total, 'canción', 'canciones')}</span>
                    </span>
                    <button className="btn btn--small" disabled={!!busy} onClick={() => importSpotify(p)}>
                      {busy === p.id ? 'Importando…' : 'Importar'}
                    </button>
                  </li>
                ))}
              </ul>
              <button
                className="link-btn"
                onClick={() => {
                  spotifyDisconnect();
                  setConnected(false);
                  setLists(null);
                }}
              >
                Desconectar Spotify
              </button>
            </>
          )}
        </section>
      )}

      <section className="import-card">
        <h2 className="import-card__title">Con un archivo</h2>
        <p className="hint">
          En Spotify, ve a <b>Cuenta → Privacidad → Descargar tus datos</b> y pide «Datos de la cuenta». Te llegará un correo con un archivo; sube aquí el que se llama
          <b> Playlist1.json</b>. También vale un CSV (por ejemplo, de Exportify).
        </p>
        <input ref={fileRef} type="file" accept=".json,.csv,.txt,application/json,text/csv,text/plain" className="visually-hidden" id="spotify-file" onChange={(e) => onFile(e.target.files?.[0])} />
        <label htmlFor="spotify-file" className="btn">
          Elegir archivo
        </label>

        {found && (
          <div className="import-found">
            <ul className="import-list">
              {found.map((p) => (
                <li key={p.id} className="import-item">
                  <span className="import-item__text">
                    <span className="import-item__name">{p.name}</span>
                    <span className="import-item__sub">{plural(p.tracks.length, 'canción', 'canciones')}</span>
                  </span>
                  <button className="btn btn--small" onClick={() => importFound(p)}>
                    Importar
                  </button>
                </li>
              ))}
            </ul>
            {found.length > 1 && (
              <button className="btn btn--primary" onClick={importAll}>
                Importar todas ({found.length})
              </button>
            )}
          </div>
        )}
      </section>

      <section className="import-card">
        <h2 className="import-card__title">Pegando la lista</h2>
        <form onSubmit={importText} className="import-text">
          <textarea className="text-input" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Una canción por línea:\nQuevedo - Columbia\nBad Bunny - DtMF'} aria-label="Lista de canciones" />
          <button className="btn" type="submit" disabled={!text.trim()}>
            Crear playlist
          </button>
        </form>
      </section>

      <p className="credit">Spotify es una marca de Spotify AB. Mile no está afiliada a Spotify; solo pasa los nombres de tus playlists y canciones, con tu permiso.</p>
    </div>
  );
}
