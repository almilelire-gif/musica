// Motor de reproducción. Independiente de React.
//
// Decisiones pensadas para iOS/WebKit (ver docs/ios-audio.md):
//  1. Un ÚNICO <audio> para toda la sesión. Cambiar de canción = cambiar `src` del mismo elemento.
//     iOS trata el elemento como sesión de audio "multimedia" y la mantiene viva en segundo plano.
//  2. NUNCA se usa Web Audio (AudioContext): iOS lo suspende al bloquear la pantalla.
//  3. Al terminar una canción, la siguiente se carga y se llama a play() de forma SÍNCRONA dentro
//     del evento `ended`, sin esperar a ninguna petición. Por eso el `src` es la URL de redirección
//     de Audius y no una URL que haya que pedir antes.
//  4. Los manejadores de Media Session se (re)registran cada vez que empieza a sonar: iOS ignora
//     los que se registran antes de que la página sea la que "está reproduciendo".
//  5. No se registran seekbackward/seekforward, para que la pantalla de bloqueo muestre
//     anterior/siguiente en lugar de "±10 s".

import { streamUrl } from '../api/audius';
import type { Track } from '../api/types';

export type RepeatMode = 'off' | 'all' | 'one';
export type Status = 'idle' | 'loading' | 'playing' | 'paused';

export interface PlayerState {
  queue: Track[];
  index: number;
  status: Status;
  shuffle: boolean;
  repeat: RepeatMode;
  /** Mensaje breve para mostrar al usuario (errores, avisos). */
  notice?: { id: number; text: string };
}

export interface Progress {
  position: number;
  duration: number;
  buffered: number;
}

const STORAGE_KEY = 'musica.player.v1';
const MAX_PERSISTED = 300;
const MAX_CONSECUTIVE_ERRORS = 3;

export function shuffled<T>(list: T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class PlayerEngine {
  readonly audio: HTMLAudioElement;

  private queue: Track[] = [];
  /** Orden original de la cola, para volver a él al desactivar el modo aleatorio. */
  private originalQueue: Track[] = [];
  private index = -1;
  private status: Status = 'idle';
  private shuffle = false;
  private repeat: RepeatMode = 'off';
  private notice?: { id: number; text: string };

  /** Id de la canción cargada actualmente en el <audio>. */
  private loadedId: string | null = null;
  /** El usuario quiere que suene (distingue pausas propias de cortes del sistema). */
  private wantPlay = false;
  private pendingSeek = 0;
  private retries = 0;
  private consecutiveErrors = 0;
  private lastStartedId: string | null = null;
  private lastPersist = 0;
  private audioSessionSet = false;

  private snapshot: PlayerState;
  private progressSnapshot: Progress = { position: 0, duration: 0, buffered: 0 };
  private listeners = new Set<() => void>();
  private progressListeners = new Set<() => void>();
  private trackStartListeners = new Set<(t: Track) => void>();
  private storage: Storage | null;

  constructor(audio?: HTMLAudioElement, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null) {
    this.storage = storage;
    this.audio = audio ?? document.createElement('audio');
    this.audio.preload = 'auto';
    this.audio.setAttribute('playsinline', '');
    this.audio.setAttribute('aria-hidden', 'true');
    if (!this.audio.isConnected && typeof document !== 'undefined') {
      this.audio.style.display = 'none';
      document.body.appendChild(this.audio);
    }
    this.restore();
    this.snapshot = this.buildSnapshot();
    this.bindAudioEvents();
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.persist(true));
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.persist(true);
      });
    }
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

  // ---------------- Acciones públicas ----------------

  /**
   * Sustituye la cola y empieza a sonar. Debe llamarse directamente desde un toque/clic
   * (iOS exige un gesto del usuario para el primer play()).
   */
  playQueue(tracks: Track[], startIndex = 0, opts: { shuffle?: boolean } = {}) {
    if (!tracks.length) return;
    if (opts.shuffle !== undefined) this.shuffle = opts.shuffle;
    this.originalQueue = tracks.slice();
    let start = Math.min(Math.max(startIndex, 0), tracks.length - 1);
    if (this.shuffle) {
      // Con "aleatorio" desde el botón general se empieza por una canción al azar.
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
    if (this.loadedId !== track.id || !this.audio.src) {
      this.load(this.index, true, this.pendingSeek);
      return;
    }
    this.startAudio();
  }

  pause() {
    this.wantPlay = false;
    this.audio.pause();
  }

  toggle() {
    if (this.status === 'playing' || this.status === 'loading') this.pause();
    else this.play();
  }

  next(fromEnded = false) {
    if (!this.queue.length) return;
    let i = this.index + 1;
    if (i >= this.queue.length) {
      if (this.repeat === 'all') i = 0;
      else {
        if (fromEnded) {
          this.wantPlay = false;
          this.setStatus('paused');
        }
        return;
      }
    }
    this.load(i, fromEnded ? this.wantPlay : true);
  }

  previous() {
    if (!this.queue.length) return;
    if (this.audio.currentTime > 3 || (this.index === 0 && this.repeat !== 'all')) {
      this.seek(0);
      if (this.status !== 'playing') this.play();
      return;
    }
    const i = this.index - 1 < 0 ? this.queue.length - 1 : this.index - 1;
    this.load(i, true);
  }

  playAt(i: number) {
    if (i >= 0 && i < this.queue.length) this.load(i, true);
  }

  seek(seconds: number) {
    if (!Number.isFinite(seconds)) return;
    if (this.loadedId !== this.current?.id) {
      this.pendingSeek = Math.max(0, seconds);
      this.progressSnapshot = { ...this.progressSnapshot, position: this.pendingSeek };
      this.emitProgress();
      return;
    }
    const d = this.audio.duration;
    this.audio.currentTime = Math.max(0, Number.isFinite(d) ? Math.min(seconds, d - 0.25) : seconds);
    this.updatePositionState();
    this.emitProgress();
  }

  /** Añade justo después de la canción actual. */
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
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.queue = [];
    this.originalQueue = [];
    this.index = -1;
    this.loadedId = null;
    this.status = 'idle';
    this.progressSnapshot = { position: 0, duration: 0, buffered: 0 };
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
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

  clearNotice(id: number) {
    if (this.notice?.id === id) {
      this.notice = undefined;
      this.commit(false);
    }
  }

  // ---------------- Internos ----------------

  private load(i: number, autoplay: boolean, seekTo = 0) {
    const track = this.queue[i];
    if (!track) return;
    this.index = i;
    this.retries = 0;
    this.pendingSeek = seekTo;
    this.loadedId = track.id;
    this.audio.src = streamUrl(track.id);
    this.progressSnapshot = { position: seekTo, duration: track.duration, buffered: 0 };
    this.emitProgress();
    this.updateMetadata(track);
    if (autoplay) this.startAudio();
    else this.setStatus('paused', false);
    this.commit();
  }

  private startAudio() {
    this.wantPlay = true;
    this.setupAudioSession();
    if (this.status !== 'playing') this.setStatus('loading', false);
    let p: Promise<void> | undefined;
    try {
      p = this.audio.play();
    } catch {
      /* navegadores antiguos */
    }
    p?.catch((err: DOMException) => {
      if (err?.name === 'NotAllowedError') {
        // El navegador exige un toque del usuario (típico al restaurar la sesión).
        this.wantPlay = false;
        this.setStatus('paused');
      }
      // AbortError: se cambió de canción antes de empezar; no es un error real.
    });
  }

  /** iOS 16.4+/17: declara que esto es reproducción multimedia (suena aunque el interruptor esté en silencio). */
  private setupAudioSession() {
    if (this.audioSessionSet) return;
    this.audioSessionSet = true;
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    try {
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch {
      /* no soportado */
    }
  }

  private bindAudioEvents() {
    const a = this.audio;

    a.addEventListener('playing', () => {
      this.consecutiveErrors = 0;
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
      this.updatePositionState();
    });

    a.addEventListener('pause', () => {
      // 'pause' también se dispara justo antes de 'ended'; el estado se corrige en 'ended'.
      if (!a.ended) this.wantPlay = false;
      if (this.status !== 'idle') this.setStatus('paused');
      this.updatePositionState();
      this.persist(true);
    });

    a.addEventListener('waiting', () => {
      if (this.wantPlay) this.setStatus('loading');
    });

    a.addEventListener('ended', () => {
      // IMPORTANTE: todo síncrono. Nada de await/setTimeout antes de play() o iOS puede
      // cerrar la sesión de audio con la pantalla bloqueada.
      this.wantPlay = true;
      if (this.repeat === 'one') {
        a.currentTime = 0;
        this.startAudio();
      } else {
        this.next(true);
      }
    });

    a.addEventListener('loadedmetadata', () => {
      if (this.pendingSeek > 0 && Number.isFinite(a.duration)) {
        a.currentTime = Math.min(this.pendingSeek, a.duration - 1);
      }
      this.pendingSeek = 0;
      this.onTime();
      this.updatePositionState();
    });

    a.addEventListener('error', () => this.onError());
    a.addEventListener('timeupdate', () => this.onTime());
    a.addEventListener('durationchange', () => {
      this.onTime();
      this.updatePositionState();
    });
    a.addEventListener('progress', () => this.onTime());
    a.addEventListener('seeked', () => {
      this.onTime();
      this.updatePositionState();
    });
  }

  private onTime() {
    const a = this.audio;
    if (this.loadedId !== this.current?.id) return;
    const duration = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : this.current?.duration ?? 0;
    let buffered = 0;
    try {
      if (a.buffered.length) buffered = a.buffered.end(a.buffered.length - 1);
    } catch {
      /* ignorar */
    }
    const position = this.pendingSeek > 0 ? this.pendingSeek : a.currentTime;
    const prev = this.progressSnapshot;
    if (Math.abs(prev.position - position) < 0.2 && prev.duration === duration && Math.abs(prev.buffered - buffered) < 1) return;
    this.progressSnapshot = { position, duration, buffered };
    this.emitProgress();
    this.persist();
  }

  private onError() {
    const a = this.audio;
    if (!a.getAttribute('src') || !this.current) return;
    const track = this.current;
    // 1.º intento: volver a pedir la redirección (el servidor puede elegir otro nodo).
    if (this.retries < 1) {
      this.retries++;
      const pos = a.currentTime || this.pendingSeek;
      this.pendingSeek = pos;
      a.src = streamUrl(track.id, this.retries);
      if (this.wantPlay) this.startAudio();
      return;
    }
    this.consecutiveErrors++;
    this.notify(`No se pudo reproducir «${track.title}»`);
    const hasNext = this.index + 1 < this.queue.length || this.repeat === 'all';
    if (this.wantPlay && hasNext && this.consecutiveErrors < MAX_CONSECUTIVE_ERRORS) {
      this.next(true);
    } else {
      this.wantPlay = false;
      this.setStatus('paused');
      if (this.consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        this.notify('Varias canciones seguidas han fallado. Revisa tu conexión.');
      }
    }
  }

  // ---------------- Media Session (pantalla de bloqueo / centro de control) ----------------

  private updateMetadata(track: Track) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const art = track.artwork;
    const artwork = [
      art.small && { src: art.small, sizes: '150x150', type: 'image/jpeg' },
      art.medium && { src: art.medium, sizes: '480x480', type: 'image/jpeg' },
      art.large && { src: art.large, sizes: '1000x1000', type: 'image/jpeg' },
    ].filter(Boolean) as MediaImage[];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist.name,
        album: track.genre ?? 'Musica',
        artwork,
      });
    } catch {
      /* ignorar */
    }
  }

  private registerMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* acción no soportada en este navegador */
      }
    };
    set('play', () => this.play());
    set('pause', () => this.pause());
    set('stop', () => this.pause());
    set('previoustrack', () => this.previous());
    set('nexttrack', () => this.next());
    set('seekto', (d) => {
      if (d.seekTime !== undefined) this.seek(d.seekTime);
    });
    set('seekbackward', null);
    set('seekforward', null);
  }

  private updatePositionState() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    try {
      ms.playbackState = this.status === 'playing' || this.status === 'loading' ? 'playing' : this.status === 'paused' ? 'paused' : 'none';
      const d = this.audio.duration;
      if (ms.setPositionState && Number.isFinite(d) && d > 0) {
        ms.setPositionState({
          duration: d,
          playbackRate: this.audio.playbackRate || 1,
          position: Math.min(Math.max(this.audio.currentTime, 0), d),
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

  private notify(text: string) {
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
      notice: this.notice,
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
      // Se guarda una ventana de la cola alrededor de la canción actual.
      const start = Math.max(0, Math.min(this.index - 50, this.queue.length - MAX_PERSISTED));
      const queue = this.queue.slice(start, start + MAX_PERSISTED);
      const original = this.originalQueue.length <= MAX_PERSISTED ? this.originalQueue : [];
      this.storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          queue,
          originalIds: original.map((t) => queue.indexOf(t)),
          index: this.index - start,
          position: this.loadedId === this.current?.id ? this.audio.currentTime || this.pendingSeek : this.pendingSeek,
          shuffle: this.shuffle,
          repeat: this.repeat,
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
      this.queue = s.queue;
      const orig = Array.isArray(s.originalIds) ? (s.originalIds as number[]).map((i) => this.queue[i]).filter(Boolean) : [];
      this.originalQueue = orig.length === this.queue.length ? orig : this.queue.slice();
      this.index = Math.min(Math.max(0, s.index | 0), this.queue.length - 1);
      this.shuffle = !!s.shuffle;
      this.repeat = ['off', 'all', 'one'].includes(s.repeat) ? s.repeat : 'off';
      this.pendingSeek = Number(s.position) > 0 ? Number(s.position) : 0;
      this.status = 'paused';
      this.progressSnapshot = { position: this.pendingSeek, duration: this.current?.duration ?? 0, buffered: 0 };
    } catch {
      /* datos corruptos: empezar de cero */
    }
  }
}
