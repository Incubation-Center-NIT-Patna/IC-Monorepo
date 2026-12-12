"use client";

import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { X } from '@/components/icons';

export default function Modal({ isOpen, title, onClose, children, maxWidth = "max-w-2xl" }) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center px-3 py-6 overflow-y-auto"
      style={{ zIndex: 9999 }}
    >
      <div
        className="fixed inset-0 agy-backdrop-in bg-slate-950/60 dark:bg-black/80"
        onClick={onClose}
      />
      <div
        className={`relative z-10 w-full ${maxWidth} max-h-[90vh] overflow-y-auto my-auto rounded-lg border border-slate-200 dark:border-[#28354E] bg-white dark:bg-[#0E131D] p-5 text-slate-900 dark:text-white shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] sm:p-6 agy-modal-in`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1E273B] pb-3">
          <h2 id={titleId} className="text-base font-bold text-slate-900 dark:text-white">
            {title}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-200 dark:border-[#263047] bg-slate-50 dark:bg-[#121622] p-1.5 text-slate-500 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-[#192033] hover:text-slate-900 dark:hover:text-white"
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        {children}
      </div>
    </div>,
    document.body
  );
}
