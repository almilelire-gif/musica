import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../api/types';
import { PlayerEngine, ResolveError, type BackendEvents, type MediaBackend } from './engine';

/** Reproductor simulado: registra llamadas y permite disparar eventos a mano. */
class FakeBackend implements MediaBackend {
  ev!: BackendEvents;
  loaded: { id: string; autoplay: boolean; start: number }[] = [];
  time = 0;
  dur = 100;
  playing = false;
  bind(e: BackendEvents) {
    this.ev = e;
  }
  load(id: string, autoplay: boolean, start: number) {
    this.loaded.push({ id, autoplay, start });
    this.time = start;
    if (autoplay) this.start();
  }
  play() {
    this.start();
  }
  pause() {
    this.playing = false;
    this.ev.paused();
  }
  seek(t: number) {
    this.time = t;
  }
  currentTime() {
    return this.time;
  }
  duration() {
    return this.dur;
  }
  /** Simula que el vídeo empieza a sonar. */
  start() {
    this.playing = true;
    this.ev.playing();
  }
  get last() {
    return this.loaded.at(-1);
  }
}

const track = (id: string): Track => ({ id, title: `T${id}`, artist: { id: 'a', name: 'A' }, artwork: {}, duration: 100 });
const tracks = ['1', '2', '3', '4', '5'].map(track);

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

let be: FakeBackend;
let storage: Storage;
let engine: PlayerEngine;

beforeEach(() => {
  be = new FakeBackend();
  storage = memoryStorage();
  engine = new PlayerEngine(be, storage);
});

const currentId = () => engine.getState().queue[engine.getState().index]?.id;

describe('PlayerEngine', () => {
  it('empieza a sonar la canción elegida', () => {
    engine.playQueue(tracks, 2);
    expect(currentId()).toBe('3');
    expect(be.last).toEqual({ id: '3', autoplay: true, start: 0 });
    expect(engine.getState().status).toBe('playing');
  });

  it('al terminar una canción pasa a la siguiente en el mismo evento', () => {
    engine.playQueue(tracks, 0);
    be.ev.ended();
    expect(currentId()).toBe('2');
    expect(be.last?.id).toBe('2');
    expect(engine.getState().status).toBe('playing');
  });

  it('temporizador: pausa pasados los minutos elegidos', () => {
    vi.useFakeTimers();
    try {
      engine.playQueue(tracks, 0);
      engine.setSleep(15);
      expect(engine.getState().sleep).toHaveProperty('until');
      vi.advanceTimersByTime(14 * 60_000);
      expect(engine.getState().status).toBe('playing');
      vi.advanceTimersByTime(60_000);
      expect(engine.getState().status).toBe('paused');
      expect(engine.getState().sleep).toBeUndefined();
      expect(engine.getState().notice?.text).toMatch(/Temporizador/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('temporizador «al acabar la canción» no pasa a la siguiente', () => {
    engine.playQueue(tracks, 0);
    engine.setSleep('track');
    be.ev.ended();
    expect(currentId()).toBe('1');
    expect(be.loaded).toHaveLength(1);
    expect(engine.getState().status).toBe('paused');
    expect(engine.getState().sleep).toBeUndefined();
  });

  it('quitar el temporizador', () => {
    engine.playQueue(tracks, 0);
    engine.setSleep(30);
    engine.setSleep(null);
    expect(engine.getState().sleep).toBeUndefined();
  });

  it('se detiene al final de la cola sin repetición', () => {
    engine.playQueue(tracks, 4);
    be.ev.ended();
    expect(currentId()).toBe('5');
    expect(engine.getState().status).toBe('paused');
    expect(be.loaded).toHaveLength(1);
  });

  it('repetir todo vuelve a la primera; repetir una repite la misma', () => {
    engine.playQueue(tracks, 4);
    engine.cycleRepeat(); // all
    be.ev.ended();
    expect(currentId()).toBe('1');
    engine.cycleRepeat(); // one
    be.time = 50;
    be.ev.ended();
    expect(currentId()).toBe('1');
    expect(be.time).toBe(0);
  });

  it('anterior reinicia la canción si lleva más de 3 s', () => {
    engine.playQueue(tracks, 2);
    be.time = 10;
    engine.previous();
    expect(currentId()).toBe('3');
    expect(be.time).toBe(0);
    engine.previous();
    expect(currentId()).toBe('2');
  });

  it('aleatorio mantiene la actual delante y restaura el orden al desactivarlo', () => {
    engine.playQueue(tracks, 2);
    engine.setShuffle(true);
    const s = engine.getState();
    expect(s.index).toBe(0);
    expect(currentId()).toBe('3');
    expect(new Set(s.queue.map((t) => t.id))).toEqual(new Set(['1', '2', '3', '4', '5']));
    engine.setShuffle(false);
    expect(engine.getState().queue.map((t) => t.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(currentId()).toBe('3');
  });

  it('un vídeo no disponible fuera de YouTube se salta y avisa', () => {
    engine.playQueue(tracks, 0);
    be.ev.error('unavailable');
    expect(currentId()).toBe('2');
    expect(engine.getState().notice?.text).toContain('T1');
  });

  it('un fallo genérico se reintenta una vez antes de saltar', () => {
    engine.playQueue(tracks, 0);
    be.ev.error('failed');
    expect(currentId()).toBe('1');
    expect(be.loaded).toHaveLength(2);
    be.ev.error('failed');
    expect(currentId()).toBe('2');
  });

  it('deja de saltar tras varios errores seguidos', () => {
    engine.playQueue(tracks, 0);
    for (let i = 0; i < 6; i++) be.ev.error('unavailable');
    expect(engine.getState().status).toBe('paused');
  });

  it('si el navegador bloquea el arranque, queda en pausa y pide tocar el vídeo', () => {
    be.start = () => {}; // el vídeo nunca empieza
    engine.playQueue(tracks, 0);
    be.ev.blocked();
    expect(engine.getState().status).toBe('paused');
    expect(engine.getState().notice?.text).toMatch(/Toca el vídeo/);
  });

  it('pausar desde fuera no salta de canción', () => {
    engine.playQueue(tracks, 1);
    be.pause();
    expect(engine.getState().status).toBe('paused');
    expect(currentId()).toBe('2');
  });

  it('a continuación / añadir a la cola / quitar', () => {
    engine.playQueue(tracks.slice(0, 2), 0);
    engine.playNext(track('X'));
    engine.addToQueue(track('Y'));
    expect(engine.getState().queue.map((t) => t.id)).toEqual(['1', 'X', '2', 'Y']);
    engine.removeAt(1);
    expect(engine.getState().queue.map((t) => t.id)).toEqual(['1', '2', 'Y']);
    expect(currentId()).toBe('1');
  });

  it('restaura cola y posición al recargar, preparada pero sin sonar', () => {
    engine.playQueue(tracks, 3);
    be.time = 42;
    be.ev.time();
    be.pause(); // fuerza guardado
    const be2 = new FakeBackend();
    const restored = new PlayerEngine(be2, storage);
    const s = restored.getState();
    expect(s.queue.map((t) => t.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(s.queue[s.index].id).toBe('4');
    expect(s.status).toBe('paused');
    expect(be2.last).toEqual({ id: '4', autoplay: false, start: 42 });
    restored.play();
    expect(restored.getState().status).toBe('playing');
  });

  describe('canciones del catálogo (sin vídeo)', () => {
    const cat = (id: string): Track => ({ id: `mb:${id}`, source: 'catalog', title: `C${id}`, artist: { id: '', name: 'A' }, artwork: { small: 'cover.jpg' }, duration: 100 });
    const flush = () => new Promise((r) => setTimeout(r, 0));

    it('busca el vídeo antes de cargarlo y lo guarda en la cola', async () => {
      engine.setResolver(async (t) => ({ videoId: `v-${t.id.slice(3)}`, patch: { permalink: 'https://youtu.be/x' } }));
      engine.playQueue([cat('1'), cat('2')], 0);
      expect(engine.getState().status).toBe('loading');
      await flush();
      expect(be.last).toEqual({ id: 'v-1', autoplay: true, start: 0 });
      const cur = engine.getState().queue[0];
      expect(cur.videoId).toBe('v-1');
      expect(cur.permalink).toBe('https://youtu.be/x');
      expect(cur.artwork.small).toBe('cover.jpg');
      expect(engine.getState().status).toBe('playing');
    });

    it('si no hay vídeo, avisa y pasa a la siguiente', async () => {
      engine.setResolver(async (t) => (t.id === 'mb:1' ? null : { videoId: 'v2' }));
      engine.playQueue([cat('1'), cat('2')], 0);
      await flush();
      await flush();
      expect(currentId()).toBe('mb:2');
      expect(be.last?.id).toBe('v2');
      expect(engine.getState().notice?.text).toMatch(/no se puede reproducir/);
    });

    it('si se cambia de canción mientras busca, no carga la anterior', async () => {
      let release!: (v: { videoId: string }) => void;
      engine.setResolver((t) => (t.id === 'mb:1' ? new Promise((r) => (release = r)) : Promise.resolve({ videoId: 'v2' })));
      engine.playQueue([cat('1'), cat('2')], 0);
      engine.next();
      await flush();
      release({ videoId: 'v1' });
      await flush();
      expect(be.loaded.map((l) => l.id)).toEqual(['v2']);
    });

    it('sin cupo: se para y enseña el motivo, sin saltar canciones', async () => {
      engine.setResolver(async () => {
        throw new ResolveError('Se ha agotado el cupo');
      });
      engine.playQueue([cat('1'), cat('2')], 0);
      await flush();
      expect(currentId()).toBe('mb:1');
      expect(engine.getState().status).toBe('paused');
      expect(engine.getState().notice?.text).toBe('Se ha agotado el cupo');
    });

    it('una canción con vídeo ya conocido no se vuelve a buscar', async () => {
      const resolver = vi.fn(async () => ({ videoId: 'nunca' }));
      engine.setResolver(resolver);
      engine.playQueue([{ ...cat('1'), videoId: 'ya' }], 0);
      await flush();
      expect(resolver).not.toHaveBeenCalled();
      expect(be.last?.id).toBe('ya');
    });
  });
});
