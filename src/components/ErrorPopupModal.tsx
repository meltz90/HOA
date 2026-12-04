import React, { useEffect, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, RotateCcw, X } from 'lucide-react';

export interface AppErrorPopupState {
  title: string;
  message: string;
  details?: string;
}

export function formatReadableAppError(raw: unknown, fallbackTitle = 'Action Could Not Be Completed'): AppErrorPopupState {
  const rawString =
    raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : 'An unexpected error occurred.';

  try {
    const parsed = JSON.parse(rawString) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed && typeof parsed.error === 'string') {
      const target = parsed.path ? ` (${parsed.path})` : '';
      return {
        title: parsed.operationType ? 'Database Sync Error' : fallbackTitle,
        message: `${parsed.error}${target ? ` while accessing${target}` : ''}`,
        details: rawString,
      };
    }
  } catch {
    // Plain text message
  }

  return {
    title: fallbackTitle,
    message: rawString || 'An unexpected error occurred.',
  };
}

interface ErrorPopupModalProps {
  error: AppErrorPopupState | null;
  primaryColor?: string;
  onClose: () => void;
  onRetry?: () => void;
}

export const ErrorPopupModal: React.FC<ErrorPopupModalProps> = ({
  error,
  primaryColor = '#0F766E',
  onClose,
  onRetry,
}) => {
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    setShowDetails(false);
    if (!error) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [error, onClose]);

  if (!error) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="error-popup-title"
      aria-describedby="error-popup-message"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-red-200 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
        <div className="bg-red-50 border-b border-red-100 px-5 py-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="error-popup-title" className="text-sm font-bold text-slate-900">
                {error.title}
              </h2>
              <p className="text-[11px] text-red-700 font-medium mt-0.5">
                Please review the error details below
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-red-100/70 cursor-pointer shrink-0"
            aria-label="Close error popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p
            id="error-popup-message"
            className="text-xs sm:text-sm text-slate-700 leading-relaxed break-words"
          >
            {error.message}
          </p>

          {error.details && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="w-full px-3 py-2 bg-slate-50 text-[11px] font-semibold text-slate-600 flex items-center justify-between cursor-pointer"
              >
                <span>Technical Details</span>
                {showDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {showDetails && (
                <pre className="p-3 bg-slate-900 text-slate-100 text-[10px] overflow-x-auto max-h-36 whitespace-pre-wrap break-all">
                  {error.details}
                </pre>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRetry();
                }}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: primaryColor }}
              className="px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
