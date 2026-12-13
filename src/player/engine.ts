// Motor de reproducción: cola, aleatorio, repetir, Media Session y persistencia.
// No sabe nada de YouTube: controla un `MediaBackend` (ver player/youtube.ts).

import { directAudioUrl, playableId, type Artwork, type Track } from '../api/types';

export type RepeatMode = 'off' | 'all' | 'one';
export type Status = 'idle' | 'loading' | 'playing' | 'paused';

export interface PlayerState {
  queue: Track[];
  index: number;
  status: Status;
  shuffle: boolean;
  repeat: RepeatMode;
  backend: BackendKind;
  /** Mensaje breve para el usuario (errores, avisos). */
  notice?: { id: number; text: string };
  /** Temporizador de apagado: a una hora (ms) o al terminar la canción. */
  sleep?: Sleep;
}

export type Sleep = { until: number } | { endOfTrack: true };

export interface Progress {
  position: number;
  duration: number;
}

export interface BackendEvents {
  playing(): void;
  paused(): void;
  buffering(): void;
  ended(): void;
  /** `unavailable`: el vídeo no existe o no se puede reproducir fuera de YouTube. */
  error(kind: 'unavailable' | 'failed'): void;
  time(): void;
  /** El navegador no dejó empezar sin un toque directo (típico de iPhone). */
  blocked(): void;
}

/**
 * Busca el vídeo de una canción del catálogo. Devuelve el id del vídeo (y, si quiere,
 * datos para completar la canción: miniatura, enlace…) o null si no hay ninguno.
 */
export type Resolver = (track: Track) => Promise<{ videoId: string; patch?: Partial<Track> } | null>;
export type AudioSourceResolver = (track: Track) => Promise<string | null>;

/** Error del buscador de vídeos que hay que enseñar tal cual (p. ej. cupo agotado). */
export class ResolveError extends Error {}

export type BackendKind = 'youtube' | 'html';

export function backendKindForTrack(track: Track, htmlAvailable = true): BackendKind {
  return directAudioUrl(track) && htmlAvailable ? 'html' : 'youtube';
}

export interface MediaBackend {
  /** Carga una fuente. Con autoplay=false solo la deja preparada. */
  load(source: string, autoplay: boolean, start: number): void;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setVolume?(volume: number): void;
  currentTime(): number;
  duration(): number;
  bind(events: BackendEvents): void;
  destroy?(): void;
}

const STORAGE_KEY = 'musica.player.v2';
const MAX_PERSISTED = 300;
const MAX_CONSECUTIVE_ERRORS = 4;

export function shuffled<T>(list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class PlayerEngine {
  private queue: Track[] = [];
  private originalQueue: Track[] = [];
  private index = -1;
  private status: Status = 'idle';
  private shuffle = false;
  private repeat: RepeatMode = 'off';
  private notice?: { id: number; text: string };
  private sleep?: Sleep;
  private sleepTimer?: ReturnType<typeof setTimeout>;

  private loadedId: string | null = null;
  private wantPlay = false;
  private consecutiveErrors = 0;
  private lastStartedId: string | null = null;
  private lastPersist = 0;
  private pendingPosition = 0;
  private resolveToken = 0;
  private activeBackendKind: BackendKind = 'youtube';
  private switchingBackend = false;
  private readonly youtubeBackend: MediaBackend;
  private resolver: Resolver | null = null;
  private audioSourceResolver: AudioSourceResolver | null = null;
  private invalidateAudioSource: ((track: Track) => void) | null = null;
  /** Buscando el vídeo de una canción del catálogo: la pausa del vídeo anterior no cuenta. */
  private resolving = false;

  private snapshot: PlayerState;
  private progressSnapshot: Progress = { position: 0, duration: 0 };
  private listeners = new Set<() => void>();
  private progressListeners = new Set<() => void>();
  private trackStartListeners = new Set<(t: Track) => void>();
  /** Portada oficial (cuadrada) de una canción, si se conoce: para la pantalla de bloqueo. */
  private coverFor: (t: Track) => Artwork | undefined = () => undefined;

  constructor(
    private backend: MediaBackend,
    private storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null,
    private htmlBackend: MediaBackend | null = null,
  ) {
    this.youtubeBackend = backend;
    this.restore();
    this.snapshot = this.buildSnapshot();

    this.bindBackend('youtube', backend);
    if (htmlBackend) this.bindBackend('html', htmlBackend);

    const cur = this.current;
    if (cur) {
      this.loadedId = cur.id;
      this.updateMetadata(cur);
      this.registerMediaSession();
      this.startBackend(cur, false, this.pendingPosition);
      this.snapshot = this.buildSnapshot();
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.persist(true));
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          this.persist(true);
          if (document.visibilityState === 'hidden' && this.wantPlay) {
            this.registerMediaSession();
            this.updatePositionState();
          }
        });
      }
    }
  }

  /** Quién busca el vídeo de las canciones del catálogo. */
  setResolver(fn: Resolver) {
    this.resolver = fn;
  }

  setAudioSourceResolver(fn: AudioSourceResolver, invalidate?: (track: Track) => void) {
    this.audioSourceResolver = fn;
    this.invalidateAudioSource = invalidate ?? null;
  }

  setCoverProvider(fn: (t: Track) => Artwork | undefined) {
    this.coverFor = fn;
  }

  /** Vuelve a poner los datos de la canción en la pantalla de bloqueo (p. ej. al llegar su portada). */
  refreshMetadata() {
    const cur = this.queue[this.index];
    if (cur) this.updateMetadata(cur);
  }

  // ---------------- Suscripción (para React) ----------------

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.snapshot;

  subscribeProgress = (fn: () => void) => {
    this.progressListeners.add(fn);
    return () => this.progressListeners.delete(fn);
  };
  getProgress = () => this.progressSnapshot;

  onTrackStart(fn: (t: Track) => void) {
    this.trackStartListeners.add(fn);
    return () => this.trackStartListeners.delete(fn);
  }

  get current(): Track | undefined {
    return this.queue[this.index];
  }

  get activeBackend(): BackendKind {
    return this.activeBackendKind;
  }

  // ---------------- Acciones ----------------

  /** Sustituye la cola y empieza a sonar. Llamar directamente desde un toque/clic. */
  playQueue(tracks: Track[], startIndex = 0, opts: { shuffle?: boolean } = {}) {
    if (!tracks.length) return;
    if (opts.shuffle !== undefined) this.shuffle = opts.shuffle;
    this.originalQueue = tracks.slice();
    let start = Math.min(Math.max(startIndex, 0), tracks.length - 1);
    if (this.shuffle) {
      if (opts.shuffle) start = Math.floor(Math.random() * tracks.length);
      const first = tracks[start];
      this.queue = [first, ...shuffled(tracks.filter((_, i) => i !== start))];
      start = 0;
    } else {
      this.queue = tracks.slice();
    }
    this.load(start, true);
  }

  play() {
    const track = this.current;
    if (!track) return;
    this.wantPlay = true;
    this.registerMediaSession();
    if (this.loadedId !== track.id) {
      this.load(this.index, true, this.pendingPosition);
      return;
    }
    if (this.status !== 'playing') this.setStatus('loading');
    this.updatePositionState();
    this.backend.play();
  }

  pause() {
    this.wantPlay = false;
    this.backend.pause();
    this.setStatus('paused');
    this.updatePositionState();
    this.persist(true);
  }

  toggle() {
    if (this.status === 'playing' || this.status === 'loading') this.pause();
    else this.play();
  }

  next(auto = false) {
    if (!this.queue.length) return;
    let i = this.index + 1;
    if (i >= this.queue.length) {
      if (this.repeat === 'all') i = 0;
      else {
        if (auto) {
          this.wantPlay = false;
          this.setStatus('paused');
        }
        return;
      }
    }
    this.load(i, true);
  }

  previous() {
    if (!this.queue.length) return;
    if (this.backend.currentTime() > 3 || (this.index === 0 && this.repeat !== 'all')) {
      this.seek(0);
      if (this.status !== 'playing') this.play();
      return;
    }
    this.load(this.index - 1 < 0 ? this.queue.length - 1 : this.index - 1, true);
  }

  playAt(i: number) {
    if (i >= 0 && i < this.queue.length) this.load(i, true);
  }

  seek(seconds: number) {
    if (!Number.isFinite(seconds)) return;
    const d = this.backend.duration();
    const t = Math.max(0, Number.isFinite(d) && d > 0 ? Math.min(seconds, d - 0.5) : seconds);
    this.backend.seek(t);
    this.pendingPosition = t;
    this.progressSnapshot = { ...this.progressSnapshot, position: t };
    this.emitProgress();
    this.updatePositionState();
  }

  playNext(track: Track) {
    if (!this.queue.length) return this.playQueue([track]);
    this.queue.splice(this.index + 1, 0, track);
    const cur = this.current;
    const oi = cur ? this.originalQueue.indexOf(cur) : -1;
    this.originalQueue.splice(oi + 1, 0, track);
    this.notify(`«${track.title}» sonará a continuación`);
    this.commit();
  }

  addToQueue(track: Track) {
    if (!this.queue.length) return this.playQueue([track]);
    this.queue.push(track);
    this.originalQueue.push(track);
    this.notify(`«${track.title}» añadida a la cola`);
    this.commit();
  }

  removeAt(i: number) {
    if (i < 0 || i >= this.queue.length) return;
    const [removed] = this.queue.splice(i, 1);
    const oi = this.originalQueue.indexOf(removed);
    if (oi >= 0) this.originalQueue.splice(oi, 1);
    if (i < this.index) this.index--;
    else if (i === this.index) {
      if (!this.queue.length) return this.clear();
      this.load(Math.min(i, this.queue.length - 1), this.wantPlay);
      return;
    }
    this.commit();
  }

  clear() {
    this.wantPlay = false;
    this.backend.pause();
    this.queue = [];
    this.originalQueue = [];
    this.index = -1;
    this.loadedId = null;
    this.status = 'idle';
    this.progressSnapshot = { position: 0, duration: 0 };
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    }
    this.emitProgress();
    this.commit();
  }

  setShuffle(on: boolean) {
    if (on === this.shuffle) return;
    this.shuffle = on;
    const cur = this.current;
    if (cur) {
      if (on) {
        this.originalQueue = this.queue.slice();
        this.queue = [cur, ...shuffled(this.queue.filter((_, i) => i !== this.index))];
        this.index = 0;
      } else if (this.originalQueue.length) {
        this.queue = this.originalQueue.slice();
        this.index = Math.max(0, this.queue.indexOf(cur));
      }
    }
    this.commit();
  }

  cycleRepeat() {
    this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
    this.commit();
  }

  /** Temporizador de apagado: minutos, 'track' (al acabar la canción) o null para quitarlo. */
  setSleep(when: number | 'track' | null) {
    clearTimeout(this.sleepTimer);
    this.sleepTimer = undefined;
    if (when === null) {
      this.sleep = undefined;
    } else if (when === 'track') {
      this.sleep = { endOfTrack: true };
    } else {
      const ms = when * 60_000;
      this.sleep = { until: Date.now() + ms };
      this.sleepTimer = setTimeout(() => this.sleepNow(), ms);
    }
    this.commit(false);
  }

  private sleepNow() {
    this.sleep = undefined;
    this.sleepTimer = undefined;
    if (this.status === 'playing' || this.status === 'loading') this.pause();
    this.notify('Temporizador: música en pausa. Buenas noches');
  }

  clearNotice(id: number) {
    if (this.notice?.id === id) {
      this.notice = undefined;
      this.commit(false);
    }
  }

  // ---------------- Internos ----------------

  private load(i: number, autoplay: boolean, start = 0) {
    const track = this.queue[i];
    if (!track) return;
    this.index = i;
    this.loadedId = track.id;
    this.pendingPosition = start;
    this.wantPlay = autoplay;
    this.progressSnapshot = { position: start, duration: track.duration };
    this.emitProgress();
    this.updateMetadata(track);
    this.registerMediaSession();
    // El estado se fija ANTES de pedir el vídeo: el reproductor puede avisar de "sonando" enseguida.
    this.setStatus(autoplay ? 'loading' : 'paused', false);
    this.commit();
    this.updatePositionState();
    this.startBackend(track, autoplay, start);
  }

  /** Pide el vídeo al reproductor; si es una canción del catálogo sin vídeo, antes lo busca. */
  private startBackend(track: Track, autoplay: boolean, start: number) {
    const token = ++this.resolveToken;
    this.resolving = false;
    const audioUrl = directAudioUrl(track);
    if (audioUrl && this.htmlBackend) {
      this.switchBackend(track);
      this.backend.load(audioUrl, autoplay, start);
      return;
    }
    this.switchBackend(track);
    const vid = playableId(track);
    if (vid) {
      if (this.audioSourceResolver) {
        this.resolving = true;
        this.backend.pause();
        const stillCurrent = () => token === this.resolveToken && this.current?.id === track.id && this.loadedId === track.id;
        this.audioSourceResolver(track).then(
          (url) => {
            if (!stillCurrent()) return;
            this.resolving = false;
            if (url) {
              const resolved: Track = { ...track, audioUrl: url };
              this.replaceTrack(track, resolved);
              this.updateMetadata(resolved);
              this.commit();
              this.switchBackend(resolved);
              this.backend.load(url, this.wantPlay, start);
            } else {
              this.switchBackend(track);
              this.backend.load(vid, this.wantPlay, start);
            }
          },
          () => {
            if (!stillCurrent()) return;
            this.resolving = false;
            this.switchBackend(track);
            this.backend.load(vid, this.wantPlay, start);
          },
        );
        return;
      }
      this.backend.load(vid, autoplay, start);
      return;
    }
    if (!this.resolver) {
      this.onError('unavailable');
      return;
    }
    // Mientras se busca, el reproductor no debe seguir con la canción anterior.
    this.resolving = true;
    this.backend.pause();
    const stillCurrent = () => token === this.resolveToken && this.current?.id === track.id && this.loadedId === track.id;
    this.resolver(track).then(
      (found) => {
        if (!stillCurrent()) return;
        this.resolving = false;
        if (!found) {
          this.onError('unavailable');
          return;
        }
        const resolved: Track = { ...track, ...found.patch, videoId: found.videoId };
        this.replaceTrack(track, resolved);
        this.updateMetadata(resolved);
        this.commit();
        this.backend.load(found.videoId, this.wantPlay, start);
      },
      (e: unknown) => {
        if (!stillCurrent()) return;
        this.resolving = false;
        if (e instanceof ResolveError) {
          this.wantPlay = false;
          this.setStatus('paused');
          this.notify(e.message);
          return;
        }
        this.onError('failed');
      },
    );
  }

  /** Cambia una canción de la cola por su versión con vídeo (en las dos colas). */
  private replaceTrack(old: Track, next: Track) {
    const i = this.queue.indexOf(old);
    if (i >= 0) this.queue[i] = next;
    const oi = this.originalQueue.indexOf(old);
    if (oi >= 0) this.originalQueue[oi] = next;
  }

  private onPlaying() {
    this.consecutiveErrors = 0;
    this.wantPlay = true;
    this.setStatus('playing');
    this.registerMediaSession();
    const cur = this.current;
    if (cur) {
      this.updateMetadata(cur);
      if (this.lastStartedId !== cur.id) {
        this.lastStartedId = cur.id;
        this.trackStartListeners.forEach((fn) => fn(cur));
      }
    }
    this.onTime();
    this.updatePositionState();
  }

  private onPaused() {
    if (this.resolving) return;
    if (this.status !== 'idle') this.setStatus('paused');
    this.updatePositionState();
    this.persist(true);
  }

  private onEnded() {
    if (this.sleep && 'endOfTrack' in this.sleep) {
      this.wantPlay = false;
      this.setStatus('paused', false);
      this.sleepNow();
      return;
    }
    // Síncrono: la siguiente se pide en el mismo evento.
    if (this.repeat === 'one') {
      this.backend.seek(0);
      this.backend.play();
    } else {
      this.next(true);
    }
  }

  private onError(kind: 'unavailable' | 'failed') {
    const track = this.current;
    if (!track) return;
    if (kind === 'failed' && this.activeBackendKind === 'html' && directAudioUrl(track)) {
      this.invalidateAudioSource?.(track);
      const fallback: Track = { ...track, audioUrl: undefined };
      this.replaceTrack(track, fallback);
      this.switchBackend(fallback);
      const vid = playableId(fallback);
      if (vid) {
        this.backend.load(vid, this.wantPlay, this.pendingPosition);
        return;
      }
    }
    this.consecutiveErrors++;
    this.notify(
      kind === 'unavailable'
        ? `«${track.title}» no se puede reproducir aquí; pasando a la siguiente`
        : `No se pudo reproducir «${track.title}»`,
    );
    const hasNext = this.index + 1 < this.queue.length || this.repeat === 'all';
    if (hasNext && this.consecutiveErrors < MAX_CONSECUTIVE_ERRORS) {
      this.next(true);
    } else {
      this.wantPlay = false;
      this.setStatus('paused');
      if (this.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        this.notify('Varias canciones seguidas han fallado. Revisa tu conexión.');
      }
    }
  }

  private onTime() {
    if (this.loadedId !== this.current?.id) return;
    const d = this.backend.duration();
    const duration = Number.isFinite(d) && d > 0 ? d : this.current?.duration ?? 0;
    const position = this.backend.currentTime();
    const prev = this.progressSnapshot;
    if (Math.abs(prev.position - position) < 0.2 && prev.duration === duration) return;
    this.pendingPosition = position;
    this.progressSnapshot = { position, duration };
    this.emitProgress();
    this.persist();
  }

  // ---------------- Media Session ----------------

  private updateMetadata(track: Track) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const cover = this.coverFor(track);
    const art = track.artwork;
    const artwork = (
      cover
        ? [
            cover.medium && { src: cover.medium, sizes: '500x500', type: 'image/jpeg' },
            cover.large && { src: cover.large, sizes: '1200x1200', type: 'image/jpeg' },
            art.large && { src: art.large, sizes: '1280x720', type: 'image/jpeg' },
          ]
        : [
            art.medium && { src: art.medium, sizes: '320x180', type: 'image/jpeg' },
            art.large && art.large !== art.medium && { src: art.large, sizes: '1280x720', type: 'image/jpeg' },
          ]
    ).filter(Boolean) as MediaImage[];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist.name,
        album: 'Mile',
        artwork,
      });
    } catch {
      /* ignorar */
    }
  }

  private registerMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* no soportado */
      }
    };
    set('play', () => this.play());
    set('pause', () => this.pause());
    set('previoustrack', () => this.previous());
    set('nexttrack', () => this.next());
    set('seekto', (d) => {
      if (d.seekTime !== undefined) this.seek(d.seekTime);
    });
    set('seekbackward', (d) => this.seek(this.backend.currentTime() - (d.seekOffset ?? 10)));
    set('seekforward', (d) => this.seek(this.backend.currentTime() + (d.seekOffset ?? 10)));
  }

  private updatePositionState() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.playbackState =
        this.status === 'playing' || this.status === 'loading'
          ? 'playing'
          : this.status === 'paused'
            ? 'paused'
            : 'none';
      const d = this.backend.duration();
      if (ms.setPositionState && Number.isFinite(d) && d > 0) {
        ms.setPositionState({
          duration: d,
          playbackRate: 1,
          position: Math.min(Math.max(this.backend.currentTime(), 0), d),
        });
      }
    } catch {
      /* ignorar */
    }
  }

  // ---------------- Estado / persistencia ----------------

  private setStatus(s: Status, emit = true) {
    if (this.status === s) return;
    this.status = s;
    if (emit) this.commit(false);
  }

  /** Muestra un aviso breve (toast). */
  notify(text: string) {
    this.notice = { id: Date.now() + Math.random(), text };
    this.commit(false);
  }

  private buildSnapshot(): PlayerState {
    return {
      queue: this.queue.slice(),
      index: this.index,
      status: this.status,
      shuffle: this.shuffle,
      repeat: this.repeat,
      backend: this.activeBackendKind,
    };
  }

  private commit(persist = true) {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((fn) => fn());
    if (persist) this.persist(true);
  }

  private emitProgress() {
    this.progressListeners.forEach((fn) => fn());
  }

  private persist(force = false) {
    if (!this.storage) return;
    const now = Date.now();
    if (!force && now - this.lastPersist < 5000) return;
    this.lastPersist = now;
    try {
      const start = Math.max(0, Math.min(this.index - 50, this.queue.length - MAX_PERSISTED));
      const queue = this.queue.slice(start, start + MAX_PERSISTED);
      const original = this.originalQueue.length <= MAX_PERSISTED ? this.originalQueue : [];
      this.storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          queue,
          originalIdx: original.map((t) => queue.indexOf(t)),
          index: this.index - start,
          position: this.pendingPosition,
          shuffle: this.shuffle,
          repeat: this.repeat,
          wantPlay: this.wantPlay,
          savedAt: now,
        }),
      );
    } catch {
      /* almacenamiento lleno o bloqueado */
    }
  }

  private restore() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (!Array.isArray(s.queue) || !s.queue.length) return;
      // Normas de la API de YouTube: no guardar sus datos más de 30 días sin refrescarlos.
      if (typeof s.savedAt === 'number' && Date.now() - s.savedAt > 30 * 24 * 3600 * 1000) {
        this.storage.removeItem(STORAGE_KEY);
        return;
      }
      this.queue = s.queue;
      const orig = Array.isArray(s.originalIdx)
        ? (s.originalIdx as number[]).map((i) => this.queue[i]).filter(Boolean)
        : [];
      this.originalQueue = orig.length === this.queue.length ? orig : this.queue.slice();
      this.index = Math.min(Math.max(0, s.index | 0), this.queue.length - 1);
      this.shuffle = !!s.shuffle;
      this.repeat = ['off', 'all', 'one'].includes(s.repeat) ? s.repeat : 'off';
      this.pendingPosition = Number(s.position) > 0 ? Number(s.position) : 0;
      this.wantPlay = false;
      this.status = 'paused';
      this.progressSnapshot = { position: this.pendingPosition, duration: this.current?.duration ?? 0 };
    } catch {
      /* datos corruptos: empezar de cero */
    }
  }

  setVolume(volume: number) {
    this.backend.setVolume?.(volume);
  }

  // ---------------- Selección de backend ----------------

  private bindBackend(kind: BackendKind, backend: MediaBackend) {
    backend.bind({
      playing: () => {
        if (!this.switchingBackend && this.activeBackendKind === kind) this.onPlaying();
      },
      paused: () => {
        if (!this.switchingBackend && this.activeBackendKind === kind) this.onPaused();
      },
      buffering: () => {
        if (!this.switchingBackend && this.activeBackendKind === kind && this.wantPlay) this.setStatus('loading');
      },
      ended: () => {
        if (!this.switchingBackend && this.activeBackendKind === kind) this.onEnded();
      },
      error: (errorKind) => {
        if (!this.switchingBackend && this.activeBackendKind === kind) this.onError(errorKind);
      },
      time: () => {
        if (!this.switchingBackend && this.activeBackendKind === kind) this.onTime();
      },
      blocked: () => {
        if (this.switchingBackend || this.activeBackendKind !== kind) return;
        if (this.status === 'playing') return;
        this.wantPlay = false;
        this.setStatus('paused');
        this.notify('Toca el reproductor para empezar a reproducir');
      },
    });
  }

  private switchBackend(track: Track) {
    const desired = backendKindForTrack(track, !!this.htmlBackend);
    if (this.activeBackendKind === desired) return;

    this.switchingBackend = true;
    this.backend.pause();
    if (this.htmlBackend) this.htmlBackend.pause();
    this.backend = desired === 'html' && this.htmlBackend ? this.htmlBackend : this.youtubeBackend;
    this.activeBackendKind = desired;
    this.switchingBackend = false;
  }
}