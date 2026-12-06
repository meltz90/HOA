/**
 * Lightweight global error bus.
 *
 * Any part of the app can call `reportError()` to surface a message in the
 * ErrorPopup. Global handlers in main.tsx route uncaught exceptions and
 * unhandled promise rejections here as well.
 */

export type ErrorSource = 'runtime' | 'api' | 'boundary' | 'unknown';

export interface AppErrorDetail {
  message: string;
  detail?: string;
  source: ErrorSource;
}

const ERROR_EVENT = 'hoa:error';

function normalize(error: unknown): { message: string; detail?: string } {
  if (error instanceof Error) {
    const status = (error as Error & { status?: number }).status;
    return {
      message: status ? `${error.message} (HTTP ${status})` : error.message,
      detail: error.stack,
    };
  }
  if (typeof error === 'string') return { message: error };
  if (error && typeof error === 'object') {
    const maybe = error as { message?: unknown };
    if (typeof maybe.message === 'string') return { message: maybe.message };
    try {
      return { message: JSON.stringify(error) };
    } catch {
      // fall through
    }
  }
  return { message: 'An unexpected error occurred' };
}

/** Show an error in the global popup. Accepts anything throwable. */
export function reportError(error: unknown, options: { source?: ErrorSource } = {}): void {
  const { message, detail } = normalize(error);
  const payload: AppErrorDetail = {
    message,
    detail,
    source: options.source ?? 'unknown',
  };
  window.dispatchEvent(new CustomEvent<AppErrorDetail>(ERROR_EVENT, { detail: payload }));
}

/** Subscribe to reported errors. Returns an unsubscribe function. */
export function subscribeToErrors(listener: (detail: AppErrorDetail) => void): () => void {
  const handler = (event: Event) => {
    listener((event as CustomEvent<AppErrorDetail>).detail);
  };
  window.addEventListener(ERROR_EVENT, handler);
  return () => window.removeEventListener(ERROR_EVENT, handler);
}
