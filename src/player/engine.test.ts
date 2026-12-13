import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../api/types';
import { backendKindForTrack, PlayerEngine, type BackendEvents, type MediaBackend } from './engine';

function track(overrides: Partial<Track> = {}): Track {
  return {
    id: 'track-1',
    title: 'Prueba',
    artist: { id: 'artist', name: 'Artista' },
    artwork: {},
    duration: 180,
    ...overrides,
  };
}

class MockBackend implements MediaBackend {
  events: BackendEvents | null = null;
  loads: Array<{ source: string; autoplay: boolean; start: number }> = [];
  pause = vi.fn();
  play = vi.fn();
  seek = vi.fn();
  setVolume = vi.fn();
  currentTime = vi.fn(() => 12);
  duration = vi.fn(() => 180);

  load(source: string, autoplay: boolean, start: number) {
    this.loads.push({ source, autoplay, start });
  }

  bind(events: BackendEvents) {
    this.events = events;
  }
}

describe('selección de backend', () => {
  it('usa HTML Audio cuando existe audioUrl', () => {
    expect(backendKindForTrack(track({ audioUrl: 'https://example.com/audio.mp3' }))).toBe('html');
  });

  it('mantiene YouTube como fallback sin audio directo', () => {
    expect(backendKindForTrack(track())).toBe('youtube');
  });

  it('usa YouTube si el backend HTML no está disponible', () => {
    expect(backendKindForTrack(track({ audioUrl: 'https://example.com/audio.mp3' }), false)).toBe('youtube');
  });

  it('cambia de fuente al cargar una pista directa y limpia el backend anterior', () => {
    const youtube = new MockBackend();
    const html = new MockBackend();
    const player = new PlayerEngine(youtube, null, html);

    player.playQueue([track({ audioUrl: 'https://example.com/audio.mp3' })]);

    expect(youtube.pause).toHaveBeenCalled();
    expect(html.loads.at(-1)?.source).toBe('https://example.com/audio.mp3');
    expect(player.activeBackend).toBe('html');
  });

  it('gestiona errores reportados por el backend activo', () => {
    const youtube = new MockBackend();
    const html = new MockBackend();
    const player = new PlayerEngine(youtube, null, html);
    player.playQueue([track({ audioUrl: 'https://example.com/audio.mp3' })]);

    html.events?.error('failed');

    expect(player.activeBackend).toBe('youtube');
    expect(youtube.loads.at(-1)?.source).toBe('track-1');
  });

  it('resuelve audio directo automáticamente para una pista de YouTube', async () => {
    const youtube = new MockBackend();
    const html = new MockBackend();
    const player = new PlayerEngine(youtube, null, html);
    player.setAudioSourceResolver(async () => 'https://example.com/resuelto.mp3');

    player.playQueue([track()]);
    await Promise.resolve();

    expect(html.loads.at(-1)?.source).toBe('https://example.com/resuelto.mp3');
    expect(player.activeBackend).toBe('html');
  });

  it('fallback transparente a YouTube', () => {
    const youtube = new MockBackend();
    const html = new MockBackend();
    const player = new PlayerEngine(youtube, null, html);

    player.playQueue([track()]);

    expect(player.activeBackend).toBe('youtube');
    expect(youtube.loads.at(-1)?.source).toBe('track-1');
  });
});
