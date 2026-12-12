// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

function fakeWakeLock() {
  const sentinels: { released: boolean; release: () => Promise<void>; fire: () => void }[] = [];
  const api = {
    request: vi.fn(async () => {
      let onRelease = () => {};
      const s = {
        released: false,
        release: async () => {
          s.released = true;
          onRelease();
        },
        addEventListener: (_: string, fn: () => void) => (onRelease = fn),
        fire: () => {
          s.released = true;
          onRelease();
        },
      };
      sentinels.push(s);
      return s;
    }),
  };
  return { api, sentinels };
}

const setVisibility = (v: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
};

afterEach(() => {
  vi.resetModules();
  delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
  setVisibility('visible');
});

describe('mantener la pantalla encendida', () => {
  it('se pide al activar y se suelta al desactivar', async () => {
    const f = fakeWakeLock();
    (navigator as unknown as { wakeLock: unknown }).wakeLock = f.api;
    const { wakeLock } = await import('./wakeLock');
    await wakeLock.enable();
    expect(f.api.request).toHaveBeenCalledWith('screen');
    expect(wakeLock.getState()).toBe('on');
    await wakeLock.disable();
    expect(f.sentinels[0].released).toBe(true);
    expect(wakeLock.getState()).toBe('off');
  });

  it('si el sistema lo retira (pantalla bloqueada), se vuelve a pedir al volver a la app', async () => {
    const f = fakeWakeLock();
    (navigator as unknown as { wakeLock: unknown }).wakeLock = f.api;
    const { wakeLock } = await import('./wakeLock');
    await wakeLock.enable();
    setVisibility('hidden');
    f.sentinels[0].fire();
    expect(wakeLock.getState()).toBe('off');
    setVisibility('visible');
    await vi.waitFor(() => expect(wakeLock.getState()).toBe('on'));
    expect(f.api.request).toHaveBeenCalledTimes(2);
    await wakeLock.disable();
  });

  it('avisa si el navegador no lo admite', async () => {
    const { wakeLock } = await import('./wakeLock');
    await wakeLock.enable();
    expect(wakeLock.getState()).toBe('unsupported');
    await wakeLock.disable();
  });
});
