import { describe, expect, it } from 'vitest';
import { streamUrl, toTrack } from './audius';

describe('adaptador de Audius', () => {
  it('convierte una canción al modelo propio', () => {
    const t = toTrack({
      id: 'abc',
      title: 'Canción',
      duration: 200,
      genre: 'Latin',
      permalink: '/artista/cancion',
      user: { id: 'u1', name: 'Artista' },
      artwork: { '150x150': 'https://x/150.jpg', '480x480': 'https://x/480.jpg', '1000x1000': 'https://x/1000.jpg', mirrors: ['https://m1'] },
    });
    expect(t).toEqual({
      id: 'abc',
      title: 'Canción',
      artist: { id: 'u1', name: 'Artista' },
      artwork: { small: 'https://x/150.jpg', medium: 'https://x/480.jpg', large: 'https://x/1000.jpg', mirrors: ['https://m1'] },
      duration: 200,
      genre: 'Latin',
      permalink: 'https://audius.co/artista/cancion',
    });
  });

  it('genera la URL de stream con app_name', () => {
    expect(streamUrl('abc')).toBe('https://api.audius.co/v1/tracks/abc/stream?app_name=musica-web');
    expect(streamUrl('abc', 1)).toContain('&r=1');
  });
});
