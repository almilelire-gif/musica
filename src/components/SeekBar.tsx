import { useState } from 'react';
import { player } from '../player/usePlayer';
import { useProgress } from '../player/usePlayer';
import { formatTime } from './format';

export function SeekBar() {
  const { position, duration, buffered } = useProgress();
  const [drag, setDrag] = useState<number | null>(null);
  const value = drag ?? position;
  const max = duration > 0 ? duration : 1;

  const commit = () => {
    if (drag !== null) {
      player.seek(drag);
      setDrag(null);
    }
  };

  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;

  return (
    <div className="seek">
      <div className="seek__track" style={{ ['--played' as string]: pct(value), ['--buffered' as string]: pct(buffered) }}>
        <input
          type="range"
          className="seek__input"
          min={0}
          max={max}
          step={0.1}
          value={Math.min(value, max)}
          aria-label="Posición de la canción"
          aria-valuetext={`${formatTime(value)} de ${formatTime(duration)}`}
          onChange={(e) => setDrag(Number(e.target.value))}
          onPointerUp={commit}
          onTouchEnd={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </div>
      <div className="seek__times">
        <span>{formatTime(value)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}

/** Línea fina de progreso para el mini-reproductor. */
export function ProgressLine() {
  const { position, duration } = useProgress();
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  return (
    <div className="progress-line" aria-hidden="true">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
