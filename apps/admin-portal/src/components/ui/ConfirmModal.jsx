'use client';

import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from '@/components/icons';
import Button from './Button';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const MODAL_THEMES = {
  danger: {
    cardBorder: 'border-rose-200 dark:border-red-500/35',
    headerText: 'text-rose-700 dark:text-red-400',
    iconWrap: 'bg-rose-50 dark:bg-red-500/18 text-rose-600 dark:text-red-400 border-rose-100 dark:border-red-500/35',
    buttonVariant: 'danger',
    Icon: AlertCircle,
  },
  primary: {
    cardBorder: 'border-blue-200 dark:border-blue-500/35',
    headerText: 'text-[#1E40AF] dark:text-blue-400',
    iconWrap: 'bg-blue-50 dark:bg-blue-500/18 text-[#1E40AF] dark:text-blue-400 border-blue-100 dark:border-blue-500/35',
    buttonVariant: 'primary',
    Icon: Info,
  },
  success: {
    cardBorder: 'border-emerald-200 dark:border-emerald-500/35',
    headerText: 'text-emerald-700 dark:text-emerald-400',
    iconWrap: 'bg-emerald-50 dark:bg-emerald-500/18 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/35',
    buttonVariant: 'emerald',
    Icon: CheckCircle2,
  },
  emerald: {
    cardBorder: 'border-emerald-200 dark:border-emerald-500/35',
    headerText: 'text-emerald-700 dark:text-emerald-400',
    iconWrap: 'bg-emerald-50 dark:bg-emerald-500/18 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-emerald-500/35',
    buttonVariant: 'emerald',
    Icon: CheckCircle2,
  },
};

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmText = 'Delete',
  variant,
  confirmVariant = 'danger',
  isLoading = false,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement;
    const dialogEl = dialogRef.current;
    const focusables = dialogEl ? Array.from(dialogEl.querySelectorAll(FOCUSABLE_SELECTOR)) : [];
    focusables[0]?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (!isLoading) {
          e.preventDefault();
          onClose?.();
        }
        return;
      }

      if (e.key === 'Tab' && dialogEl) {
        const currentFocusables = Array.from(dialogEl.querySelectorAll(FOCUSABLE_SELECTOR));
        if (currentFocusables.length === 0) return;

        const first = currentFocusables[0];
        const last = currentFocusables[currentFocusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [isOpen, isLoading, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const resolvedVariant = variant || confirmVariant || 'danger';
  const theme = MODAL_THEMES[resolvedVariant] || MODAL_THEMES.danger;
  const IconComponent = theme.Icon;

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 9999 }}
    >
      <div
        className="fixed inset-0 agy-backdrop-in bg-slate-950/60 dark:bg-black/80"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        className={`relative z-10 w-full max-w-sm rounded-lg border ${theme.cardBorder} bg-white dark:bg-[#0E131D] p-5 shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] space-y-4 font-sans agy-modal-in`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1B202C] pb-3">
          <div className={`flex items-center gap-2.5 font-bold text-sm ${theme.headerText}`}>
            <span
              className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${theme.iconWrap}`}
            >
              <IconComponent className="w-4 h-4" />
            </span>
            <span id={titleId}>{title}</span>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#121622] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-200 leading-relaxed">{message}</p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#1B202C]">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={theme.buttonVariant}
            size="sm"
            isLoading={isLoading}
            onClick={onConfirm}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}
