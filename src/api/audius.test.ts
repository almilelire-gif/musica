import { describe, expect, it } from 'vitest';
import { audiusTrackToTrack } from './audius';

describe('mapeo de Audius', () => {
  it('convierte una pista en Track con audioUrl directo', () => {
    const track = audiusTrackToTrack({
      id: 'abc123',
      title: 'Tema directo',
      duration: 205,
      permalink: 'https://audius.co/artista/tema-directo',
      user: { id: 'user-1', name: 'Artista directo' },
      artwork: { '480x480': 'https://images.example.com/480.jpg', '1500x1500': 'https://images.example.com/1500.jpg' },
      streamable: true,
    });

    expect(track?.id).toBe('audius:abc123');
    expect(track?.audioUrl).toContain('/tracks/abc123/stream');
    expect(track?.artwork.large).toBe('https://images.example.com/1500.jpg');
    expect(track?.duration).toBe(205);
  });

  it('rechaza pistas sin id, título o no reproducibles', () => {
    expect(audiusTrackToTrack({ id: '', title: 'Sin id', streamable: true })).toBeNull();
    expect(audiusTrackToTrack({ id: 'x', title: 'Bloqueada', streamable: false })).toBeNull();
  });
});
