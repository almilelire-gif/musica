import { useState } from 'react';
import { useUpdateReady } from '../updates';

/** Aviso discreto cuando hay una versión nueva de la app. */
export function UpdateBanner() {
  const ready = useUpdateReady();
  const [dismissed, setDismissed] = useState(false);
  if (!ready || dismissed) return null;
  return (
    <div className="update-banner" role="status">
      <span>Hay una versión nueva de musica.</span>
      <button className="btn btn--primary btn--sm" onClick={() => location.reload()}>
        Actualizar
      </button>
      <button className="link-btn" onClick={() => setDismissed(true)}>
        Luego
      </button>
    </div>
  );
}
