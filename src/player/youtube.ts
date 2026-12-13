// Backend de reproducción con el reproductor OFICIAL de YouTube (IFrame Player API).
//
// Normas de YouTube que se respetan aquí (Required Minimum Functionality):
//  - El reproductor mantiene un tamaño mínimo de 200×200 px y no usa display:none.
//  - Un único reproductor en la página.
//  - No se separa el audio del vídeo ni se bloquean anuncios.

import type { BackendEvents, MediaBackend } from './engine';

export type StageMode = 'hidden' | 'dock' | 'full';

// Tipos mínimos de la API de YouTube que usamos.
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
            playsinline: 1, // en iPhone, dentro de la página y no a pantalla completa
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
    // 100: no existe o es privado · 101/150: el propietario no permite reproducirlo fuera de YouTube
    this.ev?.error(code === 100 || code === 101 || code === 150 ? 'unavailable' : 'failed');
  }

  /** Si tras pedir reproducir el vídeo no arranca, el navegador exige un toque directo. */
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