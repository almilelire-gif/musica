import { describe, expect, it } from 'vitest';
import { cleanChannelName, cleanTitle, parseDuration, toTrack } from './youtube';

describe('limpieza de títulos de YouTube', () => {
  it('separa artista y canción y quita el ruido', () => {
    expect(cleanTitle('Bad Bunny - DtMF (Video Oficial)', 'Bad Bunny')).toEqual({ artist: 'Bad Bunny', title: 'DtMF' });
    expect(cleanTitle('KAROL G - TQG ft. Shakira (Official Music Video)', 'KarolGVEVO')).toEqual({ artist: 'KAROL G', title: 'TQG ft. Shakira' });
    expect(cleanTitle('Feid - Classy 101 [Letra/Lyrics]', 'Feid')).toEqual({ artist: 'Feid', title: 'Classy 101' });
  });

  it('conserva feat. y remix', () => {
    expect(cleanTitle('Artista - Canción (feat. Otro) (Remix)', 'Canal')).toEqual({ artist: 'Artista', title: 'Canción (feat. Otro) (Remix)' });
  });

  it('usa el canal como artista si el título no lo trae', () => {
    expect(cleanTitle('Monaco (Visualizer)', 'Bad Bunny')).toEqual({ artist: 'Bad Bunny', title: 'Monaco' });
    expect(cleanTitle('Tití Me Preguntó', 'Bad Bunny - Topic')).toEqual({ artist: 'Bad Bunny', title: 'Tití Me Preguntó' });
  });

  it('decodifica entidades HTML', () => {
    expect(cleanTitle('Rock &amp; Roll - It&#39;s Live', 'X').title).toBe("It's Live");
  });

  it('limpia nombres de canal', () => {
    expect(cleanChannelName('Rosalía - Topic')).toBe('Rosalía');
    expect(cleanChannelName('ShakiraVEVO')).toBe('Shakira');
  });
});

describe('conversión de vídeos', () => {
  it('parsea duraciones ISO 8601', () => {
    expect(parseDuration('PT3M25S')).toBe(205);
    expect(parseDuration('PT1H2M3S')).toBe(3723);
    expect(parseDuration('PT45S')).toBe(45);
    expect(parseDuration(undefined)).toBe(0);
  });

  it('descarta vídeos que no se pueden integrar o en directo', () => {
    const base = { id: 'abc', snippet: { title: 'A - B', channelTitle: 'C', channelId: 'ch', liveBroadcastContent: 'none' }, contentDetails: { duration: 'PT3M' } };
    expect(toTrack({ ...base, status: { embeddable: false } })).toBeNull();
    expect(toTrack({ ...base, snippet: { ...base.snippet, liveBroadcastContent: 'live' } })).toBeNull();
    const t = toTrack({ ...base, status: { embeddable: true } });
    expect(t).toMatchObject({ id: 'abc', title: 'B', artist: { id: 'ch', name: 'A' }, duration: 180, permalink: 'https://www.youtube.com/watch?v=abc' });
  });
});
