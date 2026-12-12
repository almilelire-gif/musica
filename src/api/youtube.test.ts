import { describe, expect, it } from 'vitest';
import { cleanChannelName, cleanTitle, parseDuration, pickArtists, toTrack } from './youtube';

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

describe('títulos con barras', () => {
  it('Artista - Canción | Álbum', () => {
    expect(cleanTitle('BAD BUNNY - NUEVAYoL | DeBÍ TiRAR MáS FOToS', 'Bad Bunny')).toEqual({ artist: 'Bad Bunny', title: 'NUEVAYoL' });
  });
  it('Canción | Álbum', () => {
    expect(cleanTitle('Tití Me Preguntó | Un Verano Sin Ti (Visualizer)', 'Bad Bunny')).toEqual({ artist: 'Bad Bunny', title: 'Tití Me Preguntó' });
  });
  it('Artista ft otros | Canción | Álbum', () => {
    expect(cleanTitle('Anuel AA ft Cosculluela, Chris Jedi | LOS DIABLOS | R.H.L.M 2', 'Anuel AA')).toEqual({
      artist: 'Anuel AA ft Cosculluela, Chris Jedi',
      title: 'LOS DIABLOS',
    });
  });
});

describe('restos al final', () => {
  it('quita guiones sueltos tras limpiar', () => {
    expect(cleanTitle('Dany Ome - Mi Canción - (Video Oficial)', 'Dany Ome').title).toBe('Mi Canción');
  });
});

describe('pickArtists', () => {
  const ch = (id: string, name: string, subscribers?: number) => ({ id, name, avatar: {}, videoCount: 0, subscribers });
  it('prioriza el buscado y descarta canales pequeños', () => {
    const counts = new Map([['a', 1], ['b', 5], ['c', 1], ['d', 1]]);
    const out = pickArtists([ch('b', 'Lyrics Latinos', 1000), ch('c', 'Canal pequeño', 900), ch('a', 'Bad Bunny', 50_000_000), ch('d', 'Feid', 9_000_000)], counts, 'bad bunny');
    expect(out.map((a) => a.id)).toEqual(['a']);
  });
  it('sin coincidencias usa canciones y suscriptores; sin duplicados por nombre', () => {
    const counts = new Map([['b', 5], ['c', 1], ['t', 1], ['k', 2]]);
    const out = pickArtists([ch('b', 'Lyrics Latinos', 1000), ch('c', 'Canal pequeño', 900), ch('t', 'KAROL G', 300_000), ch('k', 'KAROL G', 40_000_000)], counts, 'reggaeton');
    expect(out.map((a) => a.id)).toEqual(['b', 'k']);
  });
});

describe('títulos al revés', () => {
  it('"Canción - Artista" cuando el canal es el artista', () => {
    expect(cleanTitle('Te Robaré - Nicky Jam x Ozuna | Video Oficial', 'NickyJamTV')).toEqual({ artist: 'Nicky Jam x Ozuna', title: 'Te Robaré' });
    expect(cleanTitle('Escápate Conmigo - Wisin, Ozuna (Official Video)', 'Wisin')).toEqual({ artist: 'Wisin, Ozuna', title: 'Escápate Conmigo' });
  });
  it('"Canción - varios artistas" sin pistas del canal', () => {
    expect(cleanTitle('Diles - Bad Bunny, Ozuna, Farruko, Arcangel, Ñengo Flow', 'Trap Kingz')).toEqual({ artist: 'Bad Bunny, Ozuna, Farruko, Arcangel, Ñengo Flow', title: 'Diles' });
    expect(cleanTitle('Daddy Yankee - Con Calma ft. Snow', 'Canal')).toEqual({ artist: 'Daddy Yankee', title: 'Con Calma ft. Snow' });
  });
  it('no da la vuelta al formato normal', () => {
    expect(cleanTitle('Ozuna - Se Preparó (Video Oficial)', 'Ozuna')).toEqual({ artist: 'Ozuna', title: 'Se Preparó' });
  });
  it('quita emojis al principio del artista', () => {
    expect(cleanTitle('🎵 KAROL G - Provenza', 'Canal X').artist).toBe('KAROL G');
  });
  it('quita las arrobas de los nombres de artista', () => {
    expect(cleanTitle('Hades66 , @HanzelLaH , @yovngchimi_ - CLONIAO', 'Hades66').artist).toBe('Hades66, HanzelLaH, yovngchimi_');
  });
});

