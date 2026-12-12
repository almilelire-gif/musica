import { useCallback, useEffect, useRef, useState } from 'react';
import { player, useCurrentTrack, usePlayer } from '../player/usePlayer';
import { useWakeLock, wakeLock } from '../player/wakeLock';
import { IconPlay, IconPocket } from './Icons';
import { ui, useUi } from './ui';

const HOLD_MS = 1200;
const HINT_MS = 6000;

/**
 * «Modo bolsillo»: para llevar el móvil en el bolsillo con la música sonando.
 * - Pantalla negra (en pantallas OLED los píxeles negros van apagados: gasta poco).
 * - El vídeo de YouTube sigue visible a 200×200, sin tapar ni atenuar (lo exige YouTube).
 * - El resto de la pantalla no responde a toques. Para salir: mantener pulsado el botón.
 * - Pide al navegador que no apague la pantalla. No hace nada más: si bloqueas el
 *   móvil, iOS pausa el vídeo y la música se para, como siempre.
 */
export function PocketMode() {
  const { pocket } = useUi();
  const track = useCurrentTrack();
  const { status } = usePlayer();
  const wake = useWakeLock();
  const [hint, setHint] = useState(true);
  const [holding, setHolding] = useState(false);
  const [shift, setShift] = useState({ x: 0, y: 0 });
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const overlay = useRef<HTMLDivElement>(null);
  const exitBtn = useRef<HTMLButtonElement>(null);

  const showHint = useCallback(() => {
    setHint(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(false), HINT_MS);
  }, []);

  // Activar / desactivar.
  useEffect(() => {
    if (!pocket) return;
    void wakeLock.enable();
    document.body.classList.add('pocket-on');
    showHint();
    exitBtn.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // que no cierre también «Sonando»
        ui.closePocket();
      }
    };
    window.addEventListener('keydown', onKey, true);
    // Mueve un poco el texto cada minuto para que no se quede marcado en pantallas OLED.
    const shiftTimer = setInterval(() => setShift({ x: Math.round(Math.random() * 24 - 12), y: Math.round(Math.random() * 40 - 20) }), 60_000);
    return () => {
      void wakeLock.disable();
      document.body.classList.remove('pocket-on');
      window.removeEventListener('keydown', onKey, true);
      clearInterval(shiftTimer);
      clearTimeout(hintTimer.current);
      clearTimeout(holdTimer.current);
    };
  }, [pocket, showHint]);

  // Sin canción no hay nada que llevar en el bolsillo.
  useEffect(() => {
    if (pocket && !track) ui.closePocket();
  }, [pocket, track]);

  // Bloquea desplazamientos y zoom con el dedo sobre la capa (iOS ignora touch-action en algunos casos).
  useEffect(() => {
    const el = overlay.current;
    if (!pocket || !el) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, [pocket]);

  if (!pocket || !track) return null;

  const startHold = (e: React.PointerEvent) => {
    e.stopPropagation();
    setHolding(true);
    holdTimer.current = setTimeout(() => {
      setHolding(false);
      ui.closePocket();
    }, HOLD_MS);
  };
  const cancelHold = () => {
    setHolding(false);
    clearTimeout(holdTimer.current);
  };

  const paused = status === 'paused' || status === 'idle';
  const noWake = wake === 'unsupported' || wake === 'denied';

  return (
    <div
      ref={overlay}
      className={`pocket ${hint ? 'pocket--hint' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Modo bolsillo"
      onPointerDown={showHint}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Hueco del vídeo: el reproductor de YouTube se coloca encima (ver .yt-stage--pocket). */}
      <div className="pocket__video-slot" aria-hidden="true" />

      <div className="pocket__info" style={{ transform: `translate(${shift.x}px, ${shift.y}px)` }}>
        <p className="pocket__title">{track.title}</p>
        <p className="pocket__artist">{track.artist.name}</p>
        {paused && (
          <button className="pocket__resume" onPointerDown={(e) => e.stopPropagation()} onClick={() => player.play()}>
            <IconPlay size={18} /> Reanudar
          </button>
        )}
      </div>

      <div className="pocket__help" aria-live="polite">
        {noWake ? (
          <p>
            Este navegador no deja a Mile mantener la pantalla encendida. Si se apaga, la música se para: pon <strong>Ajustes → Pantalla y brillo → Bloqueo automático → Nunca</strong> mientras uses el modo bolsillo.
          </p>
        ) : (
          <p>La pantalla se queda encendida y no responde a toques. Baja el brillo en el Centro de control para gastar menos batería. No bloquees el móvil: si lo bloqueas, la música se para.</p>
        )}
      </div>

      <button
        ref={exitBtn}
        className={`pocket__exit ${holding ? 'is-holding' : ''}`}
        style={{ ['--hold' as string]: `${HOLD_MS}ms` }}
        onPointerDown={startHold}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onKeyDown={(e) => {
          // Con teclado (o VoiceOver) se sale directamente.
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            ui.closePocket();
          }
        }}
        aria-label="Salir del modo bolsillo (mantén pulsado)"
      >
        <span className="pocket__ring" aria-hidden="true" />
        <span className="pocket__exit-label">Mantén pulsado para salir</span>
      </button>
    </div>
  );
}

/** Botón para entrar en el modo bolsillo (en «Sonando»). */
export function PocketButton() {
  return (
    <button className="sleep-btn pocket-btn" onClick={() => ui.openPocket()} aria-label="Modo bolsillo">
      <IconPocket size={22} />
      <span className="sleep-btn__label">Bolsillo</span>
    </button>
  );
}
