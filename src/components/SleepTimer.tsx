import { useEffect, useState } from 'react';
import { player, usePlayer } from '../player/usePlayer';
import { IconTimer } from './Icons';

const OPTIONS = [15, 30, 45, 60, 90];

function remaining(until: number, now: number): string {
  const min = Math.max(1, Math.ceil((until - now) / 60_000));
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim() : `${min} min`;
}

/** Botón y hoja del temporizador de apagado (en «Sonando»). */
export function SleepTimer() {
  const { sleep } = usePlayer();
  const [open, setOpen] = useState(false);
  // Vuelve a pintar cada 15 s para actualizar los minutos que quedan.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!sleep || !('until' in sleep)) return;
    const t = setInterval(() => setTick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, [sleep]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);

  const label = !sleep ? null : 'endOfTrack' in sleep ? 'Al acabar la canción' : remaining(sleep.until, Date.now());
  const choose = (when: number | 'track' | null) => {
    player.setSleep(when);
    setOpen(false);
    player.notify(when === null ? 'Temporizador desactivado' : when === 'track' ? 'La música se parará al acabar esta canción' : `La música se parará en ${when} minutos`);
  };

  return (
    <>
      <button className={`sleep-btn ${sleep ? 'is-active' : ''}`} onClick={() => setOpen(true)} aria-label={label ? `Temporizador: ${label}` : 'Temporizador de apagado'}>
        <IconTimer size={22} />
        {label && <span className="sleep-btn__label">{label}</span>}
      </button>
      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Temporizador de apagado" onClick={(e) => e.stopPropagation()}>
            <div className="sheet__title sheet__title--big">Parar la música…</div>
            {OPTIONS.map((m) => (
              <button key={m} className="sheet__item" onClick={() => choose(m)}>
                {m < 60 ? `En ${m} minutos` : m === 60 ? 'En 1 hora' : 'En 1 hora y media'}
              </button>
            ))}
            <button className="sheet__item" onClick={() => choose('track')}>
              Al acabar esta canción
            </button>
            {sleep && (
              <button className="sheet__item sheet__item--danger" onClick={() => choose(null)}>
                Desactivar temporizador
              </button>
            )}
            <button className="sheet__cancel" onClick={() => setOpen(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </>
  );
}
