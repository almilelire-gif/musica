// Sincroniza la biblioteca y las estadísticas con la cuenta (una fila por usuario en Supabase).
// - Primera vez en un dispositivo: se une lo local con lo de la cuenta.
// - Cambios locales: se suben a los 2 s.
// - Al abrir o volver a la app: si otro dispositivo cambió algo, se baja.
// - Si cambiaron los dos a la vez: se unen (las playlists, la versión más reciente).
import { useSyncExternalStore } from 'react';
import { library, parseLibrary, type LibraryData, type UserPlaylist } from '../library/store';
import { stats } from '../library/stats';
import { accountsEnabled, deleteRemote, fetchRemote, getSession, onSessionChange, pushRemote, signOut as authSignOut } from './supabase';

const REC_KEY = 'musica.sync.v1';

interface SyncRecord {
  userId: string;
  /** updated_at de la fila remota la última vez que coincidimos. */
  remoteAt: string | null;
  /** Hay cambios locales sin subir. */
  dirty: boolean;
}

export interface AccountState {
  enabled: boolean;
  email?: string;
  signedIn: boolean;
  syncing: boolean;
  lastSync?: number;
  error?: string;
}

let state: AccountState = { enabled: accountsEnabled, signedIn: false, syncing: false };
const listeners = new Set<() => void>();
const setState = (patch: Partial<AccountState>) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
    () => state,
  );
}

function readRec(): SyncRecord | null {
  try {
    return JSON.parse(localStorage.getItem(REC_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function writeRec(r: SyncRecord | null) {
  try {
    if (r) localStorage.setItem(REC_KEY, JSON.stringify(r));
    else localStorage.removeItem(REC_KEY);
  } catch {
    /* ignorar */
  }
}

/** Une dos bibliotecas: lo de `a` primero; playlists repetidas → la editada más recientemente. */
export function mergeForSync(a: LibraryData, b: LibraryData): LibraryData {
  const union = <T extends { id: string }>(x: T[], y: T[]) => [...x, ...y.filter((i) => !x.some((j) => j.id === i.id))];
  const playlists: UserPlaylist[] = union(a.playlists, b.playlists).map((p) => {
    const other = b.playlists.find((q) => q.id === p.id);
    return other && other.updatedAt > p.updatedAt ? other : p;
  });
  return {
    likedTracks: union(a.likedTracks, b.likedTracks),
    playlists,
    savedPlaylists: union(a.savedPlaylists, b.savedPlaylists),
    followedArtists: union(a.followedArtists, b.followedArtists),
    recents: union(a.recents, b.recents).slice(0, 50),
    refreshedAt: a.refreshedAt,
  };
}

const payload = () => ({ v: 1, library: { ...library.get(), refreshedAt: undefined }, stats: stats.get() });

let applying = false;
function apply(remote: { library?: unknown; stats?: unknown }, base: LibraryData | null) {
  applying = true;
  try {
    const lib = parseLibrary(remote.library);
    library.replace(base ? mergeForSync(base, lib) : lib);
    stats.mergeFrom(remote.stats);
  } finally {
    applying = false;
  }
}

let running: Promise<void> | null = null;
let again = false;

/** Sincroniza ahora. Si ya hay una en marcha, se encadena otra al terminar. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    const s = getSession();
    if (!s) return;
    setState({ syncing: true, error: undefined });
    try {
      const rec = readRec();
      const first = !rec || rec.userId !== s.user.id;
      const remote = await fetchRemote();
      const data = (remote?.data ?? null) as { library?: unknown; stats?: unknown } | null;
      if (!remote || !data) {
        await push(s.user.id);
      } else if (first || (rec!.dirty && remote.updated_at !== rec!.remoteAt)) {
        // Primera vez aquí, o cambios en los dos lados: se unen y se sube el resultado.
        apply(data, library.get());
        await push(s.user.id);
      } else if (remote.updated_at !== rec!.remoteAt) {
        apply(data, null);
        writeRec({ userId: s.user.id, remoteAt: remote.updated_at, dirty: false });
      } else if (rec!.dirty) {
        await push(s.user.id);
      }
      setState({ lastSync: Date.now() });
    } catch (e) {
      setState({ error: (e as Error).message });
    } finally {
      setState({ syncing: false });
    }
  })().finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
}

async function push(userId: string) {
  const at = await pushRemote(payload());
  writeRec({ userId, remoteAt: at, dirty: false });
}

let timer: ReturnType<typeof setTimeout> | undefined;
function localChanged(delay: number) {
  if (applying || !getSession()) return;
  const rec = readRec();
  const uid = getSession()!.user.id;
  writeRec({ userId: rec?.userId ?? uid, remoteAt: rec?.remoteAt ?? null, dirty: true });
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

let started = false;
let lastVisibleSync = 0;

/** Arranca la sincronización (una vez, al iniciar la app). */
export function startSync() {
  if (started || !accountsEnabled) return;
  started = true;
  const refreshState = () => {
    const s = getSession();
    setState({ signedIn: !!s, email: s?.user.email });
  };
  refreshState();
  onSessionChange(() => {
    const was = state.signedIn;
    refreshState();
    if (!was && state.signedIn) void syncNow();
  });
  library.subscribe(() => localChanged(2000));
  stats.subscribe(() => localChanged(15000));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !getSession()) return;
    if (Date.now() - lastVisibleSync < 30_000) return;
    lastVisibleSync = Date.now();
    void syncNow();
  });
  if (getSession()) void syncNow();
}

export async function signOut() {
  clearTimeout(timer);
  if (readRec()?.dirty) await syncNow().catch(() => {});
  await authSignOut();
  writeRec(null);
  setState({ lastSync: undefined, error: undefined });
}

/** Borra la copia de la cuenta (para «Borrar mis datos»). */
export async function deleteAccountData() {
  if (getSession()) await deleteRemote();
  writeRec(null);
}
