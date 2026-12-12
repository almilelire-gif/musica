import { describe, expect, it } from 'vitest';
import type { Track } from './types';
import { artistMix, interleave, newReleases, radio, tasteArtists } from './discover';

const t = (id: string, artist: string, extra: Partial<Track> = {}): Track => ({
  id,
  title: `Canción ${id}`,
  artist: { id: `UC${artist.replace(/\s/g, '')}xxxxxxxxxxxx`, name: artist },
  channel: artist,
  artwork: {},
  duration: 200,
  ...extra,
});

describe('descubrimiento', () => {
  it('tus artistas: seguidos pesan más, uno por nombre, solo canales oficiales', () => {
    const r = tasteArtists({
      followedArtists: [{ id: 'UCfeid0000000000', name: 'Feid', avatar: {}, videoCount: 1 }],
      likedTracks: [t('1', 'KAROL G'), t('2', 'KAROL G'), t('3', 'Bad Bunny', { channel: 'Canal de letras' })],
      recents: [t('4', 'Feid'), t('5', 'Rauw'), t('6', 'KAROL G')],
    });
    expect(r.map((a) => a.name)).toEqual(['KAROL G', 'Feid', 'Rauw']);
    expect(r[1].id).toBe('UCfeid0000000000');
  });

  it('intercala listas según el patrón', () => {
    const a = [t('a1', 'A'), t('a2', 'A'), t('a3', 'A')];
    const b = [t('b1', 'B')];
    expect(interleave([a, b], [2, 1]).map((x) => x.id)).toEqual(['a1', 'a2', 'b1', 'a3']);
  });

  it('novedades: solo lo reciente, lo más nuevo primero', () => {
    const now = Date.parse('2026-12-12');
    const list = newReleases(
      [[t('1', 'A', { published: '2026-12-01' }), t('2', 'A', { published: '2025-01-01' })], [t('3', 'B', { published: '2026-12-10' })]],
      60,
      now,
    );
    expect(list.map((x) => x.id)).toEqual(['3', '1']);
  });

  it('mezcla: canciones del artista y me gusta de otros, sin repetir', () => {
    const ups = ['1', '2', '3', '4', '5', '6'].map((i) => t(i, 'KAROL G', { views: Number(i) }));
    const liked = [t('x', 'Feid'), t('y', 'Rauw'), t('1', 'KAROL G')];
    const mix = artistMix('KAROL G', ups, liked);
    expect(new Set(mix.map((x) => x.id)).size).toBe(mix.length);
    expect(mix.filter((x) => x.artist.name !== 'KAROL G').map((x) => x.id).sort()).toEqual(['x', 'y']);
  });

  it('radio: empieza por la canción elegida y no la repite', () => {
    const seed = t('s', 'Feid');
    const r = radio(seed, [t('s', 'Feid'), t('f2', 'Feid')], [t('c1', 'Bad Bunny'), t('c2', 'Rauw')], [t('l1', 'KAROL G')]);
    expect(r[0].id).toBe('s');
    expect(r.filter((x) => x.id === 's')).toHaveLength(1);
    expect(r.map((x) => x.id).sort()).toEqual(['c1', 'c2', 'f2', 'l1', 's']);
  });
});
