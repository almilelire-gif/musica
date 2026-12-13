import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../api/types';
import { resolveYtAudioApi } from './audioSource';

const track: Track = {
  id: 'dQw4w9WgXcQ',
  title: 'Prueba',
  artist: { id: 'UC123', name: 'Artista' },
  artwork: {},
  duration: 180,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('resolución mediante yt-audio-api', () => {
  it('convierte el vídeo en una URL temporal de descarga', async () => {
    vi.stubEnv('VITE_YT_AUDIO_API_URL', 'https://audio.example');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ token: 'abc123' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })));

    const url = await resolveYtAudioApi(track);

    expect(url).toBe('https://audio.example/download?token=abc123');
  });

  it('devuelve null si el API no está configurado', async () => {
    vi.stubEnv('VITE_YT_AUDIO_API_URL', '');
    expect(await resolveYtAudioApi(track)).toBeNull();
  });
});
