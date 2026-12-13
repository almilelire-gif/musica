import type { BackendEvents, MediaBackend } from './engine';

/** Adaptador de reproducción basado en HTMLAudioElement. */
export class HtmlAudioBackend implements MediaBackend {
  private audio: HTMLAudioElement;
  private events: BackendEvents | null = null;
  private wantPlay = false;
  private loadedUrl: string | null = null;
  private destroyed = false;

  constructor() {
    this.audio = document.createElement('audio');
    this.audio.preload = 'auto';
    this.audio.setAttribute('playsinline', '');

    this.audio.addEventListener('play', this.onPlay);
    this.audio.addEventListener('playing', this.onPlaying);
    this.audio.addEventListener('pause', this.onPause);
    this.audio.addEventListener('waiting', this.onWaiting);
    this.audio.addEventListener('canplay', this.onCanPlay);
    this.audio.addEventListener('ended', this.onEnded);
    this.audio.addEventListener('error', this.onError);
    this.audio.addEventListener('timeupdate', this.onTime);
  }

  private onPlay = () => {
    // Mantener el estado de intención: el evento `play` precede a `playing`.
  };

  private onPlaying = () => this.events?.playing();
  private onPause = () => {
    if (!this.wantPlay) this.events?.paused();
  };
  private onWaiting = () => {
    if (this.wantPlay) this.events?.buffering();
  };
  private onCanPlay = () => {
    if (this.wantPlay && this.audio.paused) {
      void this.startPlayback();
    }
  };
  private onEnded = () => {
    this.wantPlay = false;
    this.events?.ended();
  };
  private onError = () => {
    this.events?.error('failed');
  };
  private onTime = () => this.events?.time();

  bind(events: BackendEvents) {
    this.events = events;
  }

  load(url: string, autoplay: boolean, start: number) {
    if (this.destroyed) return;
    this.wantPlay = autoplay;
    const normalized = url.trim();

    if (this.loadedUrl !== normalized) {
      this.audio.pause();
      this.loadedUrl = normalized;
      this.audio.src = normalized;
      this.audio.load();
    }

    const seekStart = Number.isFinite(start) ? Math.max(0, start) : 0;
    if (seekStart > 0) {
      if (this.audio.readyState >= 1) this.audio.currentTime = seekStart;
      else {
        const setStart = () => {
          this.audio.currentTime = seekStart;
          this.audio.removeEventListener('loadedmetadata', setStart);
        };
        this.audio.addEventListener('loadedmetadata', setStart);
      }
    }

    if (autoplay) void this.startPlayback();
  }

  private async startPlayback() {
    if (this.destroyed) return;
    this.wantPlay = true;
    try {
      await this.audio.play();
    } catch (error) {
      if (error instanceof DOMException && (error.name === 'AbortError' || error.name === 'NotAllowedError')) {
        if (error.name === 'NotAllowedError') {
          this.wantPlay = false;
          this.events?.blocked();
        }
        return;
      }
      this.events?.error('failed');
    }
  }

  play() {
    void this.startPlayback();
  }

  pause() {
    this.wantPlay = false;
    this.audio.pause();
  }

  seek(seconds: number) {
    if (!Number.isFinite(seconds)) return;
    const duration = this.duration();
    const target = duration > 0 ? Math.max(0, Math.min(seconds, duration)) : Math.max(0, seconds);
    if (this.audio.readyState >= 1) this.audio.currentTime = target;
  }

  setVolume(volume: number) {
    if (!Number.isFinite(volume)) return;
    this.audio.volume = Math.max(0, Math.min(1, volume));
  }

  currentTime(): number {
    const value = this.audio.currentTime;
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }

  duration(): number {
    const value = this.audio.duration;
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.wantPlay = false;
    this.audio.pause();
    this.audio.removeEventListener('play', this.onPlay);
    this.audio.removeEventListener('playing', this.onPlaying);
    this.audio.removeEventListener('pause', this.onPause);
    this.audio.removeEventListener('waiting', this.onWaiting);
    this.audio.removeEventListener('canplay', this.onCanPlay);
    this.audio.removeEventListener('ended', this.onEnded);
    this.audio.removeEventListener('error', this.onError);
    this.audio.removeEventListener('timeupdate', this.onTime);
    this.audio.removeAttribute('src');
    this.audio.load();
  }
}
