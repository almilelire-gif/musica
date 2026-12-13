import { beforeEach, describe, expect, it } from 'vitest';
import type { Track } from '../api/types';
import { pickVideo } from '../api/youtube';
import { bestReleaseGroup, overlap, pickRelease, rankCandidates, toAlbum, toRelease, type Release } from './musicbrainz';
import { cachedVideo, keysFor } from './resolve';
import { cachedCover } from './covers';
import { csvRow, parseFile, parseText } from '../import/spotify';

const video = (o: Partial<Track> & { id: string; title: string; channel: string }): Track => ({
  artist: { id: 'UC1', name: o.channel.replace(/ - Topic$/, '') },
  artwork: {},
  duration: 200,
  ...o,
});

describe('pickVideo: el vídeo oficial de una canción', () => {
  it('prefiere el canal del artista y la duración parecida', () => {
    const list = [
      video({ id: 'lyrics00001', title: 'EL BAIFO', channel: 'Letras Urbanas', duration: 199, views: 5_000_000 }),
      video({ id: 'official001', title: 'EL BAIFO', channel: 'Quevedo', duration: 200, views: 1_000_000 }),
      video({ id: 'live0000001', title: 'EL BAIFO (En Vivo)', channel: 'Quevedo', duration: 260, views: 9_000_000 }),
    ];
    expect(pickVideo(list, 'Quevedo', 'EL BAIFO', 199)?.id).toBe('official001');
  });

  it('acepta el canal "Topic" (audio oficial) y los invitados en el título', () => {
    const list = [video({ id: 'topic000001', title: 'GÁLDAR', channel: 'Quevedo - Topic', duration: 183 })];
    expect(pickVideo(list, 'Quevedo & Tonny Tun Tun', 'GÁLDAR (feat. Tonny Tun Tun)', 182)?.id).toBe('topic000001');
  });

  it('no se queda con otra canción ni con una versión que no se ha pedido', () => {
    const list = [
      video({ id: 'other000001', title: 'Columbia', channel: 'Quevedo' }),
      video({ id: 'karaoke0001', title: 'EL BAIFO karaoke', channel: 'Karaoke Hits' }),
    ];
    expect(pickVideo(list, 'Quevedo', 'EL BAIFO', 199)).toBeNull();
  });
});

describe('MusicBrainz', () => {
  const rg = (o: Record<string, unknown>) => ({ id: 'rg1', title: 'Disco', 'primary-type': 'Album', 'first-release-date': '2026-04-24', 'artist-credit': [{ name: 'Quevedo' }], ...o });

  it('convierte discos y descarta recopilatorios y directos', () => {
    expect(toRelease(rg({}))).toMatchObject({ kind: 'Álbum', title: 'Disco', artist: 'Quevedo', date: '2026-04-24' });
    expect(toRelease(rg({ 'primary-type': 'Single' }))?.kind).toBe('Single');
    expect(toRelease(rg({ 'secondary-types': ['Compilation'] }))).toBeNull();
    expect(toRelease(rg({ 'secondary-types': ['Live'] }))).toBeNull();
    expect(toRelease(rg({ 'primary-type': 'Broadcast' }))).toBeNull();
    expect(toRelease(rg({}))?.cover.small).toBe('https://coverartarchive.org/release-group/rg1/front-250');
  });

  it('elige la edición oficial más antigua y saca sus canciones con invitados e ISRC', () => {
    const media = (n: number) => [{ tracks: Array.from({ length: n }, (_, i) => ({ id: `t${i}`, title: `Canción ${i}`, length: 180500, 'artist-credit': [{ name: 'Quevedo', joinphrase: ' & ' }, { name: 'Tonny Tun Tun' }], recording: { id: `rec${i}`, isrcs: ['ES03H2600023'] } })) }];
    const releases = [
      { id: 'r2', status: 'Official', date: '2026-05-01', title: 'EL BAIFO', media: media(14) },
      { id: 'r1', status: 'Official', date: '2026-04-24', title: 'EL BAIFO', media: media(14), 'release-group': { 'primary-type': 'Album', 'first-release-date': '2026-04-24' } },
      { id: 'r0', status: 'Bootleg', date: '2020-01-01', title: 'EL BAIFO', media: media(3) },
    ];
    expect(pickRelease(releases)?.id).toBe('r1');
    const album = toAlbum('rg1', releases, 'UCq')!;
    expect(album.tracks).toHaveLength(14);
    expect(album.tracks[0]).toMatchObject({ id: 'mb:rec0', source: 'catalog', title: 'Canción 0', duration: 181, isrc: 'ES03H2600023', artist: { id: 'UCq', name: 'Quevedo & Tonny Tun Tun' } });
    expect(album.kind).toBe('Álbum');
  });

  it('entre homónimos, pone primero al artista latino', () => {
    const found = [
      { id: 'dj', name: 'MVRK', country: 'HU', disambiguation: 'drum & bass dj', score: 100 },
      { id: 'es', name: 'mvrk', country: 'ES', disambiguation: 'Spanish singer', score: 96 },
      { id: 'otro', name: 'LANDMVRKS', score: 60 },
    ];
    expect(rankCandidates(found, 'MVRK').map((c) => c.id)).toEqual(['es', 'dj']);
  });

  it('cuenta los discos que coinciden con los vídeos del canal', () => {
    const rel = (title: string): Release => ({ id: title, title, kind: 'Single', artist: 'x', cover: {} });
    expect(overlap([rel('PÓRTATE BIEN!'), rel('Baddie'), rel('Otra cosa')], ['Pórtate Bien', 'BADDIE', 'Columbia'])).toBe(2);
  });
});

describe('caché de vídeos', () => {
  beforeEach(() => localStorage.clear());

  it('usa el ISRC y "artista|título" normalizados como claves', () => {
    expect(keysFor({ title: 'GÁLDAR (feat. Tonny Tun Tun)', artist: { id: '', name: 'Quevedo & Tonny Tun Tun' }, isrc: 'es03h2600026' })).toEqual(['isrc:ES03H2600026', 't:quevedo|galdar']);
  });

  it('una canción de vídeo es su propio vídeo; una del catálogo, el que se guardó', () => {
    expect(cachedVideo({ id: 'abc', title: 'x', artist: { id: '', name: 'y' }, artwork: {}, duration: 0 })).toBe('abc');
    const cat: Track = { id: 'mb:1', source: 'catalog', title: 'EL BAIFO', artist: { id: '', name: 'Quevedo' }, artwork: {}, duration: 0 };
    expect(cachedVideo(cat)).toBeUndefined();
    localStorage.setItem('musica.videomap.v1', JSON.stringify({ 't:quevedo|elbaifo': { v: 'vid12345678', t: Date.now() } }));
    expect(cachedVideo(cat)).toBe('vid12345678');
  });
});

describe('importar de Spotify', () => {
  it('lee los datos de la cuenta de Spotify (Playlist1.json)', () => {
    const json = JSON.stringify({
      playlists: [
        { name: 'Para el coche', items: [{ track: { trackName: 'Columbia', artistName: 'Quevedo', albumName: 'Columbia', trackUri: 'spotify:track:4RVwu0g32PAqgUiJoXsdF8' } }, { episode: { episodeName: 'Podcast' } }, { track: { trackName: 'DtMF', artistName: 'Bad Bunny', trackUri: 'spotify:track:3sK8wGT43QFpWrvNQsrQya' } }] },
        { name: 'Vacía', items: [] },
      ],
    });
    const res = parseFile(json, 'Playlist1.json');
    expect(res).toHaveLength(1);
    expect(res[0].name).toBe('Para el coche');
    expect(res[0].tracks.map((t) => [t.id, t.artist.name, t.title, t.source])).toEqual([
      ['sp:4RVwu0g32PAqgUiJoXsdF8', 'Quevedo', 'Columbia', 'catalog'],
      ['sp:3sK8wGT43QFpWrvNQsrQya', 'Bad Bunny', 'DtMF', 'catalog'],
    ]);
  });

  it('lee un CSV de Exportify (comillas, varios artistas, duración e ISRC)', () => {
    const csv = ['"Track URI","Track Name","Artist Name(s)","Album Name","Duration (ms)","ISRC"', '"spotify:track:abcdefghij12","Columbia","Quevedo","Columbia","186000","ES5022300381"', '"spotify:track:zzzzzzzzzz34","BAILE INoLVIDABLE","Bad Bunny;Otro","DeBÍ","367000",""'].join('\n');
    const [pl] = parseFile(csv, 'mi_lista.csv');
    expect(pl.name).toBe('mi lista');
    expect(pl.tracks[0]).toMatchObject({ id: 'sp:abcdefghij12', duration: 186, isrc: 'ES5022300381' });
    expect(pl.tracks[1].artist.name).toBe('Bad Bunny, Otro');
    expect(csvRow('"a, b",c,"d ""e"""')).toEqual(['a, b', 'c', 'd "e"']);
  });

  it('lee una lista pegada «Artista - Canción»', () => {
    const [pl] = parseText('1. Quevedo - Columbia\nBad Bunny – DtMF\nlínea sin guion\nQuevedo - Columbia', 'Mía');
    expect(pl.tracks.map((t) => `${t.artist.name}|${t.title}`)).toEqual(['Quevedo|Columbia', 'Bad Bunny|DtMF']);
  });
});

describe('portada oficial: elegir el disco de una canción', () => {
  const rel = (id: string, type: string, date: string, secondary: string[] = [], status = 'Official') => ({ status, date, 'release-group': { id, 'primary-type': type, 'secondary-types': secondary } });
  const rec = (title: string, artist: string, releases: object[], score = 100) => ({ score, title, 'artist-credit': [{ name: artist }], releases });

  it('se queda con el álbum original más antiguo, no con sesiones de DJ ni directos', () => {
    const found = [
      rec('DtMF', 'Bad Bunny', [rel('dj', 'Album', '2025-12-05', ['DJ-mix'])]),
      rec('DtMF', 'Bad Bunny', [rel('dtmf', 'Album', '2025-02-06'), rel('dtmf', 'Album', '2025-01-05')]),
      rec('DtMF', 'Bad Bunny', [rel('live', 'Broadcast', '2025-03-01', ['Live'])]),
    ];
    expect(bestReleaseGroup(found, 'DtMF', 'Bad Bunny')).toBe('dtmf');
  });

  it('solo en recopilatorios: sin portada (mejor la miniatura que la de otro disco)', () => {
    const found = [rec('Si antes te hubiera conocido', 'KAROL G', [rel('comp', 'Album', '2025-05-23', ['Compilation'])])];
    expect(bestReleaseGroup(found, 'Si Antes Te Hubiera Conocido', 'KarolGVEVO')).toBeNull();
  });

  it('el título y el artista tienen que coincidir', () => {
    const found = [rec('Columbia Remix', 'Quevedo', [rel('x', 'Single', '2023-01-01')]), rec('Columbia', 'Otro', [rel('y', 'Single', '2023-01-01')])];
    expect(bestReleaseGroup(found, 'Columbia', 'Quevedo')).toBeNull();
  });

  it('ignora paréntesis y artistas invitados al comparar', () => {
    const found = [rec('La Plena (W Sound 05)', 'W Sound, Beéle & Ovy on the Drums', [rel('plena', 'Single', '2025-01-01')])];
    expect(bestReleaseGroup(found, 'LA PLENA', 'W Sound')).toBe('plena');
  });

  it('por ISRC no hace falta comparar títulos', () => {
    const found = [rec('Otra forma de escribirlo', 'Alguien', [rel('isrc-rg', 'Album', '2024-01-01')])];
    expect(bestReleaseGroup(found, 'Canción', 'Artista', true)).toBe('isrc-rg');
  });

  it('las canciones de un disco del catálogo ya traen su portada', () => {
    const t = { id: 'mb:1', title: 'X', artist: { id: '', name: 'Y' }, artwork: {}, duration: 0, source: 'catalog' as const, album: { id: 'rg-1', title: 'Disco' } };
    expect(cachedCover(t)?.medium).toBe('https://coverartarchive.org/release-group/rg-1/front-500');
  });
});
