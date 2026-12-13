// Cliente mínimo de Supabase (Auth + una tabla), sin dependencias.
// La dirección y la clave «anon» son públicas: la seguridad la ponen las reglas por fila
// de supabase/schema.sql (cada usuario solo ve su fila).

const URL_ = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';
const SESSION_KEY = 'musica.auth.v1';

export const accountsEnabled = !!URL_ && !!KEY;

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** ms */
  expiresAt: number;
  user: { id: string; email?: string };
}

export class AuthError extends Error {}

function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
    return s && s.accessToken && s.refreshToken && s.user?.id ? s : null;
  } catch {
    return null;
  }
}

let session: Session | null = typeof localStorage !== 'undefined' && accountsEnabled ? readSession() : null;
const listeners = new Set<() => void>();

function setSession(s: Session | null) {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignorar */
  }
  listeners.forEach((fn) => fn());
}

export const getSession = () => session;
export function onSessionChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function call<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { apikey: KEY, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) };
  if (init.auth) {
    const s = await freshSession();
    headers.Authorization = `Bearer ${s.accessToken}`;
  }
  let res: Response;
  try {
    res = await fetch(`${URL_}${path}`, { ...init, headers });
  } catch {
    throw new AuthError('Sin conexión con el servidor de cuentas.');
  }
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = body?.msg || body?.error_description || body?.message || body?.error || `Error ${res.status}`;
    if (res.status === 429 || /rate limit/i.test(msg)) throw new AuthError('Has pedido demasiados correos seguidos. Espera unos minutos y vuelve a probar.');
    if (res.status === 401 && init.auth) setSession(null);
    throw new AuthError(msg);
  }
  return body as T;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at?: number;
  user?: { id: string; email?: string };
}

async function toSession(t: TokenResponse): Promise<Session> {
  let user = t.user;
  if (!user) {
    const res = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${t.access_token}` } });
    if (!res.ok) throw new AuthError('No se pudo comprobar la sesión.');
    user = await res.json();
  }
  return {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: t.expires_at ? t.expires_at * 1000 : Date.now() + t.expires_in * 1000,
    user: { id: user!.id, email: user!.email },
  };
}

let refreshing: Promise<Session> | null = null;

/** Sesión con el token de acceso vigente (lo renueva si caduca en menos de un minuto). */
async function freshSession(): Promise<Session> {
  if (!session) throw new AuthError('No has iniciado sesión.');
  if (session.expiresAt - Date.now() > 60_000) return session;
  refreshing ??= (async () => {
    try {
      const t = await call<TokenResponse>('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session!.refreshToken }) });
      const s = await toSession(t);
      setSession(s);
      return s;
    } catch (e) {
      setSession(null);
      throw e;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Dirección a la que vuelve el enlace del correo (la propia app). */
export function redirectUrl(): string {
  return `${location.origin}${location.pathname}`;
}

/** Envía el correo con el enlace para entrar (crea la cuenta si no existe). */
export async function sendMagicLink(email: string): Promise<void> {
  await call(`/auth/v1/otp?redirect_to=${encodeURIComponent(redirectUrl())}`, { method: 'POST', body: JSON.stringify({ email: email.trim(), create_user: true }) });
}

/**
 * Entrar pegando el enlace del correo (para la app instalada en iPhone, donde el enlace se abre en Safari).
 * El enlace lleva `token` (un hash de un solo uso) y `type`.
 */
export async function signInWithPastedLink(link: string): Promise<Session> {
  let u: URL;
  try {
    u = new URL(link.trim());
  } catch {
    throw new AuthError('Eso no parece el enlace del correo. Mantén pulsado el botón del correo y elige «Copiar enlace».');
  }
  const token = u.searchParams.get('token');
  const type = u.searchParams.get('type') ?? 'magiclink';
  if (!token) throw new AuthError('El enlace no tiene el código de acceso. Copia el enlace del botón del correo.');
  const t = await call<TokenResponse>('/auth/v1/verify', { method: 'POST', body: JSON.stringify({ token_hash: token, type: type === 'signup' ? 'signup' : 'magiclink' }) });
  const s = await toSession(t);
  setSession(s);
  return s;
}

/**
 * Al volver del enlace del correo, Supabase deja la sesión en el «#» de la dirección
 * (#access_token=…&refresh_token=…). Se lee antes de arrancar el router.
 * Devuelve un mensaje de error si el enlace había caducado.
 */
export async function consumeAuthRedirect(): Promise<string | null> {
  if (!accountsEnabled) return null;
  const hash = location.hash.replace(/^#\/?/, '');
  if (!/(^|&)(access_token|error_code|error)=/.test(hash)) return null;
  const p = new URLSearchParams(hash);
  history.replaceState(null, '', `${location.pathname}${location.search}#/settings`);
  if (p.get('error') || p.get('error_code')) {
    const code = p.get('error_code');
    return code === 'otp_expired' ? 'El enlace ha caducado o ya se usó. Pide otro desde Ajustes.' : p.get('error_description') ?? 'No se pudo entrar.';
  }
  try {
    setSession(await toSession({ access_token: p.get('access_token')!, refresh_token: p.get('refresh_token') ?? '', expires_in: Number(p.get('expires_in') ?? 3600), expires_at: p.get('expires_at') ? Number(p.get('expires_at')) : undefined }));
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export async function signOut(): Promise<void> {
  try {
    if (session) await call('/auth/v1/logout', { method: 'POST', auth: true });
  } catch {
    /* aunque falle, se cierra aquí */
  }
  setSession(null);
}

// ---------------- Tabla de la biblioteca ----------------

export interface RemoteLibrary {
  data: unknown;
  updated_at: string;
}

export async function fetchRemote(): Promise<RemoteLibrary | null> {
  const rows = await call<RemoteLibrary[]>('/rest/v1/libraries?select=data,updated_at', { auth: true });
  return rows[0] ?? null;
}

export async function pushRemote(data: unknown): Promise<string> {
  const s = await freshSession();
  const updated_at = new Date().toISOString();
  await call('/rest/v1/libraries?on_conflict=user_id', {
    method: 'POST',
    auth: true,
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: s.user.id, data, updated_at }),
  });
  return updated_at;
}

export async function deleteRemote(): Promise<void> {
  const s = await freshSession();
  await call(`/rest/v1/libraries?user_id=eq.${s.user.id}`, { method: 'DELETE', auth: true });
}

// ---------------- Vídeos de las canciones del catálogo (caché compartida) ----------------
// Tabla `video_map` (ver supabase/schema.sql): canción → vídeo de YouTube. La lee cualquiera
// y solo escriben usuarios con cuenta. Así cada canción se busca en YouTube una sola vez para todos.

export interface VideoMapRow {
  key: string;
  video_id: string;
  updated_at: string;
}

export async function fetchVideoMap(keys: string[]): Promise<VideoMapRow[]> {
  if (!accountsEnabled || !keys.length) return [];
  const list = keys.map((k) => `"${k.replace(/["\\]/g, '')}"`).join(',');
  return call<VideoMapRow[]>(`/rest/v1/video_map?select=key,video_id,updated_at&key=in.(${encodeURIComponent(list)})`);
}

export async function saveVideoMap(keys: string[], videoId: string): Promise<void> {
  if (!accountsEnabled || !session || !keys.length) return;
  const now = new Date().toISOString();
  await call('/rest/v1/video_map?on_conflict=key', {
    method: 'POST',
    auth: true,
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(keys.map((key) => ({ key, video_id: videoId, updated_at: now }))),
  });
}

/** Portada oficial de una canción (disco de MusicBrainz), compartida entre usuarios. '' = no tiene. */
export interface CoverMapRow {
  key: string;
  release_group: string;
  updated_at: string;
}

export async function fetchCoverMap(keys: string[]): Promise<CoverMapRow[]> {
  if (!accountsEnabled || !keys.length) return [];
  const list = keys.map((k) => `"${k.replace(/["\\]/g, '')}"`).join(',');
  return call<CoverMapRow[]>(`/rest/v1/cover_map?select=key,release_group,updated_at&key=in.(${encodeURIComponent(list)})`);
}

export async function saveCoverMap(keys: string[], releaseGroup: string): Promise<void> {
  if (!accountsEnabled || !session || !keys.length) return;
  const now = new Date().toISOString();
  await call('/rest/v1/cover_map?on_conflict=key', {
    method: 'POST',
    auth: true,
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(keys.map((key) => ({ key, release_group: releaseGroup, updated_at: now }))),
  });
}
