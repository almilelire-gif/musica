import { describe, expect, it } from 'vitest';
import type { Track } from '../api/types';
import { mergeLibrary, parseLibrary } from './store';
import { parseShared } from './share';
import { playlistIdFrom } from '../screens/Library';

const t = (id: string): Track => ({ id, title: `T${id}`, artist: { id: 'a', name: 'A' }, artwork: {}, duration: 100 });

describe('copia de seguridad', () => {
  it('descarta datos con forma incorrecta', () => {
    const d = parseLibrary({ likedTracks: [t('1'), { id: 2 }, null, { id: 'x' }], playlists: [{ id: 'p', name: 'P', tracks: [t('2'), {}] }, { id: 'q' }], followedArtists: 'no' });
    expect(d.likedTracks.map((x) => x.id)).toEqual(['1']);
    expect(d.playlists).toHaveLength(1);
    expect(d.playlists[0].tracks.map((x) => x.id)).toEqual(['2']);
    expect(d.followedArtists).toEqual([]);
  });

  it('une sin duplicar y deja lo actual primero', () => {
    const cur = parseLibrary({ likedTracks: [t('1'), t('2')], playlists: [{ id: 'p', name: 'Mía', tracks: [], createdAt: 1, updatedAt: 1 }] });
    const inc = parseLibrary({ likedTracks: [t('2'), t('3')], playlists: [{ id: 'p', name: 'Otra', tracks: [], createdAt: 1, updatedAt: 1 }, { id: 'q', name: 'Q', tracks: [], createdAt: 1, updatedAt: 1 }] });
    const m = mergeLibrary(cur, inc);
    expect(m.likedTracks.map((x) => x.id)).toEqual(['1', '2', '3']);
    expect(m.playlists.map((p) => p.name)).toEqual(['Mía', 'Q']);
  });
});

describe('enlaces', () => {
  it('lee playlists compartidas', () => {
    const r = parseShared(new URLSearchParams('n=Ruta&v=dQw4w9WgXcQ,<script>,abc123'));
    expect(r.name).toBe('Ruta');
    expect(r.ids).toEqual(['dQw4w9WgXcQ', 'abc123']);
  });

  it('saca el id de un enlace de playlist de YouTube', () => {
    expect(playlistIdFrom('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG&si=abc')).toBe('PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG');
    expect(playlistIdFrom('https://youtube.com/watch?v=abc&list=OLAK5uy_kxyz1234567')).toBe('OLAK5uy_kxyz1234567');
    expect(playlistIdFrom('hola')).toBeNull();
  });
});
