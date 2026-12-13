import type { BackendEvents, MediaBackend } from './engine';

export type StageMode = 'hidden' | 'dock' | 'full';

interface YTPlayer {
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume?(volume: number): void;
  unMute?(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy?(): void;
}

interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;

let apiPromise: Promise<YTNamespace> | null = null;

function loadApi(): Promise<YTNamespace> {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => {
      apiPromise = null;
      reject(new Error('No se pudo cargar el reproductor de YouTube'));
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export class YouTubeBackend implements MediaBackend {
  readonly stage: HTMLDivElement;
  private player: YTPlayer | null = null;
  private ready = false;
  private pending: { id: string; autoplay: boolean; start: number } | null = null;
  private ev: BackendEvents | null = null;
  private timer = 0;
  private blockTimer = 0;
  private lastStart = 0;

  constructor() {
    this.stage = document.createElement('div');
    this.stage.className = 'yt-stage yt-stage--audio-only';
    Object.assign(this.stage.style, {
      position: 'fixed',
      left: '-9999px',
      top: '0',
      width: '200px',
      height: '200px',
      opacity: '0.01',
      pointerEvents: 'none',
      overflow: 'hidden',
    });

    const host = document.createElement('div');
    host.className = 'yt-stage__player';
    Object.assign(host.style, {
      width: '200px',
      height: '200px',
    });

    this.stage.appendChild(host);
    document.body.appendChild(this.stage);

    loadApi()
      .then((YT) => {
        this.player = new YT.Player(host, {
          width: 200,
          height: 200,
          playerVars: {
            playsinline: 1,
            controls: 0,
            rel: 0,
            iv_load_policy: 3,
            fs: 0,
            disablekb: 1,
            origin: typeof window !== 'undefined' ? window.location.origin : '',
          },
          events: {
            onReady: () => {
              this.ready = true;
              this.player?.unMute?.();
              this.player?.setVolume?.(100);
              if (this.pending) {
                const p = this.pending;
                this.pending = null;
                this.load(p.id, p.autoplay, p.start);
              }
            },
            onStateChange: (e: { data: number }) => this.onState(e.data),
            onError: (e: { data: number }) => this.onError(e.data),
          },
        });
      })
      .catch(() => this.ev?.error('failed'));
  }

  bind(events: BackendEvents) {
    this.ev = events;
  }

  setMode(_mode: StageMode) {
    this.stage.className = 'yt-stage yt-stage--audio-only';
  }

  load(id: string, autoplay: boolean, start: number) {
    if (!this.ready || !this.player) {
      this.pending = { id, autoplay, start };
      return;
    }
    this.lastStart = start;
    const opts = { videoId: id, startSeconds: start > 0 ? Math.floor(start) : undefined };
    this.player.unMute?.();
    if (autoplay) {
      this.player.loadVideoById(opts);
      this.armBlockDetection();
    } else {
      this.player.cueVideoById(opts);
    }
  }

  play() {
    if (!this.player || !this.ready) {
      if (this.pending) this.pending.autoplay = true;
      return;
    }
    this.player.unMute?.();
    this.player.playVideo();
    this.armBlockDetection();
  }

  pause() {
    if (this.pending) this.pending.autoplay = false;
    this.clearBlockDetection();
    this.player?.pauseVideo();
  }

  seek(seconds: number) {
    if (this.pending) this.pending.start = seconds;
    this.player?.seekTo(seconds, true);
  }

  currentTime() {
    try {
      return this.player?.getCurrentTime() ?? this.lastStart;
    } catch {
      return 0;
    }
  }

  duration() {
    try {
      const d = this.player?.getDuration() ?? NaN;
      return d > 0 ? d : NaN;
    } catch {
      return NaN;
    }
  }

  private onState(s: number) {
    switch (s) {
      case STATE.PLAYING:
        this.clearBlockDetection();
        this.startTimer();
        this.ev?.playing();
        break;
      case STATE.PAUSED:
        this.stopTimer();
        this.ev?.paused();
        break;
      case STATE.BUFFERING:
        this.ev?.buffering();
        break;
      case STATE.ENDED:
        this.stopTimer();
        this.ev?.ended();
        break;
      case STATE.CUED:
        this.stopTimer();
        this.ev?.paused();
        this.ev?.time();
        break;
    }
  }

  private onError(code: number) {
    this.clearBlockDetection();
    this.stopTimer();
    this.ev?.error(code === 100 || code === 101 || code === 150 ? 'unavailable' : 'failed');
  }

  private armBlockDetection() {
    this.clearBlockDetection();
    this.blockTimer = window.setTimeout(() => {
      const st = this.player?.getPlayerState();
      if (st === STATE.UNSTARTED || st === STATE.CUED) this.ev?.blocked();
    }, 4000);
  }

  private clearBlockDetection() {
    window.clearTimeout(this.blockTimer);
  }

  private startTimer() {
    this.stopTimer();
    this.timer = window.setInterval(() => this.ev?.time(), 500);
  }

  private stopTimer() {
    window.clearInterval(this.timer);
  }
}
```[cite: 2]

---

### `src/player/engine.ts` (continuidad en segundo plano, persistencia de `wantPlay` y controles en pantalla de bloqueo)

```ts
import { playableId, type Artwork, type Track } from '../api/types';

export type RepeatMode = 'off' | 'all' | 'one';
export type Status = 'idle' | 'loading' | 'playing' | 'paused';

export interface PlayerState {
  queue: Track[];
  index: number;
  status: Status;
  shuffle: boolean;
  repeat: RepeatMode;
  notice?: { id: number; text: string };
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
  error(kind: 'unavailable' | 'failed'): void;
  time(): void;
  blocked(): void;
}

export type Resolver = (track: Track) => Promise<{ videoId: string; patch?: Partial<Track> } | null>;

export class ResolveError extends Error {}

export interface MediaBackend {
  load(id: string, autoplay: boolean, start: number): void;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  currentTime(): number;
  duration(): number;
  bind(events: BackendEvents): void;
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
  private retries = 0;
  private consecutiveErrors = 0;
  private lastStartedId: string | null = null;
  private lastPersist = 0;
  private pendingPosition = 0;
  private resolver: Resolver | null = null;
  private resolveToken = 0;
  private resolving = false;

  private snapshot: PlayerState;
  private progressSnapshot: Progress = { position: 0, duration: 0 };
  private listeners = new Set<() => void>();
  private progressListeners = new Set<() => void>();
  private trackStartListeners = new Set<(t: Track) => void>();
  private coverFor: (t: Track) => Artwork | undefined = () => undefined;

  constructor(
    private backend: MediaBackend,
    private storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null,
  ) {
    this.restore();
    this.snapshot = this.buildSnapshot();

    backend.bind({
      playing: () => this.onPlaying(),
      paused: () => this.onPaused(),
      buffering: () => {
        if (this.wantPlay) this.setStatus('loading');
      },
      ended: () => this.onEnded(),
      error: (kind) => this.onError(kind),
      time: () => this.onTime(),
      blocked: () => {
        if (this.status === 'playing') return;
        this.wantPlay = false;
        this.setStatus('paused');
        this.notify('Toca reproducir para continuar');
      },
    });

    const cur = this.current;
    const vid = cur && playableId(cur);
    if (cur && vid) {
      this.loadedId = cur.id;
      this.updateMetadata(cur);
      this.registerMediaSession();
      backend.load(vid, this.wantPlay, this.pendingPosition);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.persist(true));
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          this.persist(true);
          if (document.visibilityState === 'hidden' && this.wantPlay) {
            this.registerMediaSession();
            this.updatePositionState();
            this.backend.play();
          }
        });
      }
    }
  }

  setResolver(fn: Resolver) {
    this.resolver = fn;
  }

  setCoverProvider(fn: (t: Track) => Artwork | undefined) {
    this.coverFor = fn;
  }

  refreshMetadata() {
    const cur = this.queue[this.index];
    if (cur) this.updateMetadata(cur);
  }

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

  private load(i: number, autoplay: boolean, start = 0) {
    const track = this.queue[i];
    if (!track) return;
    this.index = i;
    this.retries = 0;
    this.loadedId = track.id;
    this.pendingPosition = start;
    this.wantPlay = autoplay;
    this.progressSnapshot = { position: start, duration: track.duration };
    this.emitProgress();
    this.updateMetadata(track);
    this.registerMediaSession();
    this.setStatus(autoplay ? 'loading' : 'paused', false);
    this.commit();
    this.updatePositionState();
    this.startBackend(track, autoplay, start);
  }

  private startBackend(track: Track, autoplay: boolean, start: number) {
    const token = ++this.resolveToken;
    this.resolving = false;
    const vid = playableId(track);
    if (vid) {
      this.backend.load(vid, autoplay, start);
      return;
    }
    if (!this.resolver) {
      this.onError('unavailable');
      return;
    }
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
    if (kind === 'failed' && this.retries < 1) {
      this.retries++;
      this.startBackend(track, this.wantPlay, this.backend.currentTime() || this.pendingPosition);
      return;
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

  private setStatus(s: Status, emit = true) {
    if (this.status === s) return;
    this.status = s;
    if (emit) this.commit(false);
  }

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
      notice: this.notice,
      sleep: this.sleep,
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
      this.wantPlay = !!s.wantPlay;
      this.status = 'paused';
      this.progressSnapshot = { position: this.pendingPosition, duration: this.current?.duration ?? 0 };
    } catch {
      /* datos corruptos: empezar de cero */
    }
  }
}
```[cite: 1]

---

### `public/sw.js` y registro en entrada de app (PWA / Service Worker)

```js
const CACHE_NAME = 'mile-music-v1';
const STATIC_ASSETS = ['/', '/index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request)),
  );
});