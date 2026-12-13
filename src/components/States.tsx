import type { ReactNode } from 'react';
import { MascotLoader } from './Mascot';

export function Spinner({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div className="state" role="status">
      <MascotLoader />
      <span className="visually-hidden">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="state state--error" role="alert">
      <p>{error.message || 'Algo ha fallado.'}</p>
      {onRetry && (
        <button className="btn btn--ghost" onClick={onRetry}>
          Reintentar
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="state state--empty">
      <p className="state__title">{title}</p>
      {text && <p className="state__text">{text}</p>}
      {children}
    </div>
  );
}

export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton-row" key={i}>
          <span className="skeleton skeleton--art" />
          <span className="skeleton-row__text">
            <span className="skeleton skeleton--line" />
            <span className="skeleton skeleton--line skeleton--short" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function SkeletonShelf() {
  return (
    <div className="shelf" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div className="card" key={i}>
          <span className="skeleton skeleton--card" />
          <span className="skeleton skeleton--line" />
        </div>
      ))}
    </div>
  );
}
