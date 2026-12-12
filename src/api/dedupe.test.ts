import { describe, expect, it } from 'vitest';
import { artistKey, dedupeArtists, dedupeTracks, diversify, isOfficial, songKey, without } from './dedupe';
import type { Artist, Track } from './types';

const t = (id: string, artist: string, title: string, channel: string, views = 0): Track => ({
  id,
  title,
  artist: { id: 'UC' + channel, name: artist },
  artwork: {},
  duration: 200,
  channel,
  views,
});

describe('canciones repetidas', () => {
  it('se queda con la versión oficial aunque tenga menos vistas', () => {
    const list = [
      t('a', 'KAROL G', 'Si Antes Te Hubiera Conocido', 'LatinHype', 9e6),
      t('b', 'KAROL G', 'Si Antes Te Hubiera Conocido', 'KarolGVEVO', 5e6),
      t('c', 'KAROL G', 'Si Antes Te Hubiera Conocido (Letra)', '7clouds', 2e7),
    ];
    const out = dedupeTracks(list, { hideVariants: true });
    expect(out.map((x) => x.id)).toEqual(['b']);
  });

  it('sin canal oficial, la de más vistas; mantiene el orden de aparición', () => {
    const list = [t('x', 'Feid', 'Luna', 'Canal1', 10), t('y', 'Ozuna', 'Otra', 'Canal2', 5), t('z', 'Feid', 'Luna', 'Canal3', 99)];
    expect(dedupeTracks(list).map((x) => x.id)).toEqual(['z', 'y']);
  });

  it('remix, directo y feat. distintos', () => {
    expect(songKey(t('1', 'Bad Bunny', 'Callaíta', 'Bad Bunny'))).toBe(songKey(t('2', 'Bad Bunny ft. Tainy', 'Callaíta (feat. Tainy)', 'Bad Bunny')));
    expect(songKey(t('1', 'Bad Bunny', 'Callaíta', 'Bad Bunny'))).not.toBe(songKey(t('3', 'Bad Bunny', 'Callaíta (Remix)', 'Bad Bunny')));
    expect(songKey(t('1', 'Bad Bunny', 'Callaíta', 'Bad Bunny'))).not.toBe(songKey(t('4', 'Bad Bunny', 'Callaíta (En Vivo)', 'Bad Bunny')));
  });

  it('las versiones con letra se muestran si se buscan', () => {
    const list = [t('c', 'KAROL G', 'Provenza (Letra)', '7clouds')];
    expect(dedupeTracks(list, { hideVariants: true })).toHaveLength(0);
    expect(dedupeTracks(list, { hideVariants: true, query: 'provenza letra' })).toHaveLength(1);
  });

  it('reconoce canales oficiales', () => {
    expect(isOfficial(t('1', 'KAROL G', 'X', 'KarolGVEVO'))).toBe(true);
    expect(isOfficial(t('1', 'Ozuna x De La Rose', 'X', 'Ozuna'))).toBe(true);
    expect(isOfficial(t('1', 'Bad Bunny', 'X', 'Bad Bunny - Topic'))).toBe(true);
    expect(isOfficial(t('1', 'Bad Bunny', 'X', 'iPerol'))).toBe(false);
  });

  it('diversify: como mucho 2 seguidas del mismo artista', () => {
    const list = [t('1', 'A', 's1', 'A'), t('2', 'A', 's2', 'A'), t('3', 'A', 's3', 'A'), t('4', 'B', 's4', 'B')];
    expect(diversify(list).map((x) => x.id)).toEqual(['1', '2', '4', '3']);
  });

  it('without: quita las que ya han salido', () => {
    expect(without([t('1', 'A', 'Uno', 'A'), t('2', 'B', 'Dos', 'B')], [t('9', 'A', 'Uno (Video Oficial)'.replace(' (Video Oficial)', ''), 'Otro')]).map((x) => x.id)).toEqual(['2']);
  });
});

describe('mezclas y resubidas', () => {
  it('quita mezclas y conciertos completos', () => {
    const list = [t('1', 'DJ X', 'REGGAETON OLD SCHOOL MIX', 'DJ X'), t('2', 'KAROL G', 'Concierto Completo', 'KAROL G'), t('3', 'Ozuna', 'Te Robaré (Remix)', 'Ozuna')];
    expect(dedupeTracks(list, { hideVariants: true }).map((x) => x.id)).toEqual(['3']);
  });
  it('reconoce "ARTISTA canción" subido por otro canal', () => {
    const list = [t('1', 'KAROL G', 'Con quién andará', 'KAROL G', 10), t('2', 'Muz.Mix26', 'KAROL G Con quién andará', 'Muz.Mix26', 99)];
    expect(dedupeTracks(list).map((x) => x.id)).toEqual(['1']);
  });
});

describe('artistas repetidos', () => {
  const a = (id: string, name: string, subscribers: number): Artist => ({ id, name, avatar: {}, videoCount: 1, subscribers });
  it('une canal, VEVO y Topic', () => {
    expect(artistKey('KAROL G')).toBe(artistKey('KarolGVEVO'));
    expect(artistKey('KAROL G - Topic')).toBe(artistKey('Karol G'));
    const out = dedupeArtists([a('1', 'KAROL G - Topic', 40e3), a('2', 'KarolGVEVO', 40e6), a('3', 'Feid', 9e6)]);
    expect(out.map((x) => [x.id, x.name])).toEqual([
      ['2', 'KAROL G'],
      ['3', 'Feid'],
    ]);
  });
});
