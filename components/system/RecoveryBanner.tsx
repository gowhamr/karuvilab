"use client";

import { useRecoveryStore } from '@/src/store/useRecoveryStore';
import { useShallow } from 'zustand/react/shallow';
import { AlertCircle, X, RefreshCw, AlertTriangle } from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';

export function RecoveryBanner() {
  const { isVisible, type, message, action, dismissBanner } = useRecoveryStore(
    useShallow((s) => ({
      isVisible: s.isVisible,
      type: s.type,
      message: s.message,
      action: s.action,
      dismissBanner: s.dismissBanner,
    }))
  );

  if (!isVisible) return null;

  const isError = type === 'idb_error' || type === 'worker_crash' || type === 'queue_error';
  const Icon = isError ? AlertCircle : AlertTriangle;

  const colorClasses = isError
    ? { border: "border-l-danger-text", text: "text-danger-text", btn: "bg-danger-bg text-white hov:opacity-90" }
    : { border: "border-l-warning-text", text: "text-warning-text", btn: "bg-warning-bg text-white hov:opacity-90" };

  return (
    <AnimatePresence>
      <m.div
        role="alert"
        aria-live="assertive"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="fixed top-20 left-1/2 -translate-x-1/2 z-modal w-11/12 max-w-lg"
      >
        <div className={`p-4 rounded-2xl shadow-xl border border-border ${colorClasses.border} border-l-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-surface ${colorClasses.text}`}>
          <div className="flex items-start gap-3">
            <Icon className="w-5 h-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-sm tracking-tight text-text">System notice</p>
              <p className="text-xs font-medium text-text-2 leading-relaxed">{message}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            {action && (
              <button
                type="button"
                onClick={() => {
                  action.onClick();
                  dismissBanner();
                }}
                aria-label={action.label}
                className={`min-h-11 px-4 py-2 rounded-lg text-xs font-semibold transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer ${colorClasses.btn}`}
              >
                {action.label}
              </button>
            )}
            <button
              type="button"
              onClick={dismissBanner}
              className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-lg text-text-2 hov:text-text transition-colors hov:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus cursor-pointer"
              aria-label="Dismiss alert"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </m.div>
    </AnimatePresence>
  );
}
