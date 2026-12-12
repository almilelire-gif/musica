import { beforeEach, describe, expect, it } from 'vitest';
import type { Track } from '../api/types';
import { PlayerEngine } from './engine';

/** <audio> falso: registra llamadas y permite disparar eventos a mano. */
class FakeAudio extends EventTarget {
  src = '';
  currentTime = 0;
  duration = NaN;
  paused = true;
  ended = false;
  preload = '';
  playbackRate = 1;
  isConnected = true;
  style = {} as CSSStyleDeclaration;
  buffered = { length: 0, end: () => 0 };
  playCalls: string[] = [];
  /** Si es true, play() no llega a sonar (como una fuente rota). */
  broken = false;
  private attrs = new Map<string, string>();
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v);
  }
  getAttribute(k: string) {
    return k === 'src' ? this.src || null : this.attrs.get(k) ?? null;
  }
  removeAttribute(k: string) {
    if (k === 'src') this.src = '';
    this.attrs.delete(k);
  }
  load() {}
  play() {
    this.playCalls.push(this.src);
    this.paused = false;
    this.ended = false;
    if (!this.broken) this.dispatchEvent(new Event('playing'));
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
  /** Simula el final natural de la canción (como el navegador: pause y luego ended). */
  finish() {
    this.ended = true;
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
    this.dispatchEvent(new Event('ended'));
  }
  fail() {
    this.dispatchEvent(new Event('error'));
  }
}

const track = (id: string): Track => ({ id, title: `T${id}`, artist: { id: 'a', name: 'A' }, artwork: { mirrors: [] }, duration: 100 });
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

let audio: FakeAudio;
let storage: Storage;
let engine: PlayerEngine;

beforeEach(() => {
  audio = new FakeAudio();
  storage = memoryStorage();
  engine = new PlayerEngine(audio as unknown as HTMLAudioElement, storage);
});

const currentId = () => engine.getState().queue[engine.getState().index]?.id;

describe('PlayerEngine', () => {
  it('empieza a sonar la canción elegida con la URL de stream', () => {
    engine.playQueue(tracks, 2);
    expect(currentId()).toBe('3');
    expect(audio.src).toContain('/tracks/3/stream');
    expect(audio.playCalls).toHaveLength(1);
    expect(engine.getState().status).toBe('playing');
  });

  it('al terminar una canción carga y reproduce la siguiente de forma síncrona', () => {
    engine.playQueue(tracks, 0);
    audio.finish();
    // Sin await: la llamada a play() de la siguiente ocurre dentro del propio evento `ended`.
    expect(currentId()).toBe('2');
    expect(audio.playCalls.at(-1)).toContain('/tracks/2/stream');
    expect(engine.getState().status).toBe('playing');
  });

  it('se detiene al final de la cola sin repetición', () => {
    engine.playQueue(tracks, 4);
    audio.finish();
    expect(currentId()).toBe('5');
    expect(engine.getState().status).toBe('paused');
    expect(audio.playCalls).toHaveLength(1);
  });

  it('repetir todo vuelve a la primera; repetir una repite la misma', () => {
    engine.playQueue(tracks, 4);
    engine.cycleRepeat(); // all
    audio.finish();
    expect(currentId()).toBe('1');
    engine.cycleRepeat(); // one
    audio.currentTime = 50;
    audio.finish();
    expect(currentId()).toBe('1');
    expect(audio.currentTime).toBe(0);
  });

  it('anterior reinicia la canción si lleva más de 3 s', () => {
    engine.playQueue(tracks, 2);
    audio.currentTime = 10;
    engine.previous();
    expect(currentId()).toBe('3');
    expect(audio.currentTime).toBe(0);
    engine.previous();
    expect(currentId()).toBe('2');
  });

  it('aleatorio mantiene la canción actual delante y restaura el orden al desactivarlo', () => {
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

  it('reintenta una vez si el audio falla y luego salta a la siguiente', () => {
    engine.playQueue(tracks, 0);
    audio.fail();
    expect(currentId()).toBe('1');
    expect(audio.src).toContain('r=1');
    audio.fail();
    expect(currentId()).toBe('2');
    expect(engine.getState().notice?.text).toContain('T1');
  });

  it('deja de saltar tras varios errores seguidos', () => {
    audio.broken = true;
    engine.playQueue(tracks, 0);
    for (let i = 0; i < 6; i++) audio.fail();
    expect(engine.getState().status).toBe('paused');
  });

  it('pausar desde fuera (pantalla de bloqueo) no salta de canción', () => {
    engine.playQueue(tracks, 1);
    audio.pause();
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

  it('restaura cola, canción y posición al recargar, en pausa y sin cargar audio', () => {
    engine.playQueue(tracks, 3);
    audio.currentTime = 42;
    audio.pause(); // fuerza guardado
    const audio2 = new FakeAudio();
    const restored = new PlayerEngine(audio2 as unknown as HTMLAudioElement, storage);
    const s = restored.getState();
    expect(s.queue.map((t) => t.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(s.queue[s.index].id).toBe('4');
    expect(s.status).toBe('paused');
    expect(audio2.src).toBe('');
    expect(restored.getProgress().position).toBe(42);
    restored.play();
    expect(audio2.src).toContain('/tracks/4/stream');
  });
});
