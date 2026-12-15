'use client';

import React, { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Info,
  X,
} from '@/components/icons';

const VARIANTS = {
  success: {
    icon: CheckCircle2,
    iconWrap: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30',
    border: 'border-emerald-200/90 dark:border-emerald-500/30',
    accent: 'bg-emerald-500',
  },
  error: {
    icon: AlertCircle,
    iconWrap: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/30',
    border: 'border-rose-200/90 dark:border-rose-500/30',
    accent: 'bg-rose-500',
  },
  warning: {
    icon: AlertCircle,
    iconWrap: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30',
    border: 'border-amber-200/90 dark:border-amber-500/30',
    accent: 'bg-amber-500',
  },
  info: {
    icon: Info,
    iconWrap: 'bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-400 border-blue-200 dark:border-blue-500/30',
    border: 'border-blue-200/90 dark:border-blue-500/30',
    accent: 'bg-[#1E40AF] dark:bg-blue-500',
  },
};

/**
 * Standard Toast Notification
 * Positioned at top-center.
 */
export default function Toast({ toast, onClose, duration = 3000 }) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!toast?.message) return;

    const timer = setTimeout(() => {
      onCloseRef.current?.();
    }, duration);

    return () => clearTimeout(timer);
  }, [toast?.message, toast?.type, duration]);

  if (!toast?.message) return null;

  const variant = VARIANTS[toast.type] || VARIANTS.info;
  const Icon = variant.icon;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none px-4 w-full max-w-md flex justify-center">
      <div
        role="alert"
        aria-live="polite"
        className={`pointer-events-auto relative overflow-hidden flex items-center gap-3 pl-3.5 pr-3 py-2.5 rounded-xl border ${variant.border} bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md shadow-xl shadow-slate-900/10 dark:shadow-black/40 animate-in fade-in slide-in-from-top-3 duration-200 w-auto min-w-[280px] max-w-md`}
      >
        <span
          className={`absolute left-0 top-0 bottom-0 w-1 ${variant.accent}`}
          aria-hidden="true"
        />
        <span
          className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${variant.iconWrap}`}
        >
          <Icon className="w-4 h-4" />
        </span>
        <p className="text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-slate-100 flex-1 leading-snug">
          {toast.message}
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notification"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
