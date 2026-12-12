import { useEffect } from 'react';
import { player, usePlayer } from '../player/usePlayer';

export function Toast() {
  const { notice } = usePlayer();
  useEffect(() => {
    if (!notice) return;
    const id = notice.id;
    const t = window.setTimeout(() => player.clearNotice(id), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  return (
    <div className="toast-region" aria-live="polite">
      {notice && (
        <div className="toast" key={notice.id}>
          {notice.text}
        </div>
      )}
    </div>
  );
}
