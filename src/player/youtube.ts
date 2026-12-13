// Adaptador del reproductor embebido de YouTube (IFrame API) a `MediaBackend`.
// El vídeo se ve siempre mientras suena, a 200×200 px como mínimo, encima de su hueco.

import type { BackendEvents, MediaBackend } from './engine';

export type StageMode = 'hidden' | 'dock' | 'full';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          width?: number | string;
          height?: number | string;
          videoId?: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        },
      ) => YTPlayer;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayer {
  loadVideoById(args: { videoId: string; startSeconds?: number } | string, startSeconds?: number): void;
  cueVideoById(args: { videoId: string; startSeconds?: number } | string, startSeconds?: number): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setVolume?(volume: number): void;
  destroy?(): void;
}

const MIN_STAGE_SIZE = 200;

let apiPromise: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  });
  return apiPromise;
}

export class YouTubeBackend implements MediaBackend {
  private stage: HTMLDivElement;
  private host: HTMLDivElement;
  private player: YTPlayer | null = null;
  private ready = false;
  private events: BackendEvents | null = null;

  private pendingLoad: { id: string; autoplay: boolean; start: number } | null = null;
  private wantPlay = false;
  private mode: StageMode = 'dock';
  private destroyed = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private container: HTMLElement = document.body) {
    this.stage = document.createElement('div');
    this.stage.className = 'yt-stage yt-stage--dock';
    this.stage.setAttribute('aria-hidden', 'true');
    // La posición la pone la hoja de estilos según el modo (.yt-stage--dock / --full / --hidden):
    // el vídeo se ve encima de su hueco en el mini-reproductor o en «Sonando».

    this.host = document.createElement('div');
    this.host.className = 'yt-host';
    Object.assign(this.host.style, {
      width: `${MIN_STAGE_SIZE}px`,
      height: `${MIN_STAGE_SIZE}px`,
    });

    this.stage.appendChild(this.host);
    this.container.appendChild(this.stage);

    void this.initPlayer();
    this.startTimePoll();
  }

  private async initPlayer() {
    await loadYouTubeApi();
    if (this.destroyed || !window.YT?.Player) return;
    this.player = new window.YT.Player(this.host, {
      width: MIN_STAGE_SIZE,
      height: MIN_STAGE_SIZE,
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: () => {
          this.ready = true;
          if (this.pendingLoad) {
            const next = this.pendingLoad;
            this.pendingLoad = null;
            this.applyLoad(next.id, next.autoplay, next.start);
          } else if (this.wantPlay) {
            this.player?.playVideo();
          }
        },
        onStateChange: (e) => {
          this.handleStateChange(e.data);
        },
        onError: (e) => {
          const code = Number(e?.data);
          if (code === 100 || code === 101 || code === 150) {
            this.events?.error('unavailable');
          } else {
            this.events?.error('failed');
          }
        },
      },
    });
  }

  private handleStateChange(state: number) {
    const PS = window.YT?.PlayerState;
    if (state === (PS?.PLAYING ?? 1)) {
      this.events?.playing();
    } else if (state === (PS?.PAUSED ?? 2)) {
      this.events?.paused();
    } else if (state === (PS?.BUFFERING ?? 3)) {
      this.events?.buffering();
    } else if (state === (PS?.ENDED ?? 0)) {
      this.events?.ended();
    }
  }

  private startTimePoll() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (this.ready && this.player && this.wantPlay) {
        this.events?.time();
      }
    }, 500);
  }

  setMode(mode: StageMode) {
    this.mode = mode;
    this.stage.className = `yt-stage yt-stage--${this.mode}`;
  }

  load(id: string, autoplay: boolean, start: number) {
    this.wantPlay = autoplay;
    if (!this.ready || !this.player) {
      this.pendingLoad = { id, autoplay, start };
      return;
    }
    this.applyLoad(id, autoplay, start);
  }

  private applyLoad(id: string, autoplay: boolean, start: number) {
    const s = Math.max(0, Math.floor(start || 0));
    if (autoplay) {
      this.player?.loadVideoById({ videoId: id, startSeconds: s });
      this.player?.playVideo();
    } else {
      this.player?.cueVideoById({ videoId: id, startSeconds: s });
    }
  }

  play() {
    this.wantPlay = true;
    if (!this.ready || !this.player) {
      if (this.pendingLoad) this.pendingLoad.autoplay = true;
      return;
    }
    this.player.playVideo();
  }

  pause() {
    this.wantPlay = false;
    if (!this.ready || !this.player) {
      if (this.pendingLoad) this.pendingLoad.autoplay = false;
      return;
    }
    this.player.pauseVideo();
  }

  seek(seconds: number) {
    if (!Number.isFinite(seconds)) return;
    const t = Math.max(0, seconds);
    if (!this.ready || !this.player) {
      if (this.pendingLoad) this.pendingLoad.start = t;
      return;
    }
    this.player.seekTo(t, true);
  }

  currentTime(): number {
    if (!this.ready || !this.player || typeof this.player.getCurrentTime !== 'function') return 0;
    const t = this.player.getCurrentTime();
    return Number.isFinite(t) && t >= 0 ? t : 0;
  }

  duration(): number {
    if (!this.ready || !this.player || typeof this.player.getDuration !== 'function') return 0;
    const d = this.player.getDuration();
    return Number.isFinite(d) && d > 0 ? d : 0;
  }

  setVolume(volume: number) {
    if (!Number.isFinite(volume) || !this.ready || !this.player) return;
    this.player.setVolume?.(Math.max(0, Math.min(1, volume)) * 100);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.wantPlay = false;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
    this.pendingLoad = null;
    this.player?.destroy?.();
    this.player = null;
    this.ready = false;
    this.stage.remove();
  }

  bind(events: BackendEvents) {
    this.events = events;
  }
}