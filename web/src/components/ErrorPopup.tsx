import { useCallback, useEffect, useRef, useState } from 'react';
import { AppErrorDetail, subscribeToErrors } from '../lib/errorPopup';

interface PopupItem extends AppErrorDetail {
  id: number;
}

const AUTO_DISMISS_MS = 8000;
const MAX_VISIBLE = 5;

/** Fixed-position stack of dismissible error popups fed by the global error bus. */
export function ErrorPopup() {
  const [items, setItems] = useState<PopupItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(
    () =>
      subscribeToErrors((detail) => {
        const item: PopupItem = { ...detail, id: nextId.current++ };
        setItems((prev) => [...prev.slice(-(MAX_VISIBLE - 1)), item]);
      }),
    [],
  );

  useEffect(() => {
    if (items.length === 0) return;
    const timers = items.map((item) =>
      window.setTimeout(() => dismiss(item.id), AUTO_DISMISS_MS),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [items, dismiss]);

  if (items.length === 0) return null;

  return (
    <div className="error-popup-stack" aria-live="assertive">
      {items.map((item) => (
        <div key={item.id} className="error-popup" role="alert">
          <span className="error-popup-icon" aria-hidden="true">
            !
          </span>
          <div className="error-popup-body">
            <strong className="error-popup-message">{item.message}</strong>
            {item.detail ? (
              <details className="error-popup-details">
                <summary>Technical details</summary>
                <pre>{item.detail}</pre>
              </details>
            ) : null}
          </div>
          <button
            type="button"
            className="error-popup-close"
            onClick={() => dismiss(item.id)}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
