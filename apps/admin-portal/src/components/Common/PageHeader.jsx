'use client';

import React from 'react';
import Button from '@/components/ui/Button';

export default function PageHeader({
  icon: Icon = null,
  title,
  description,
  actionText,
  actionIcon: ActionIcon = null,
  onAction,
  actions,
  children,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/90 dark:border-slate-800 pb-4 ${className}`}
    >
      <div className="min-w-0 flex items-center gap-3">
        {Icon && (
          <span className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-500/18 border border-blue-200/70 dark:border-blue-500/35 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5 text-[#1E40AF] dark:text-blue-400" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
            {title}
          </h1>
          {description && (
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 leading-snug">
              {description}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto justify-start sm:justify-end shrink-0">
        {actions}
        {actionText && onAction && (
          ActionIcon ? (
            <button
              type="button"
              onClick={onAction}
              aria-label={actionText}
              className="group relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#1E40AF] dark:bg-blue-600 text-white hover:bg-[#1E3A8A] dark:hover:bg-blue-500 shadow-xs transition-colors cursor-pointer"
            >
              <ActionIcon className="w-4 h-4" />
              <span className="pointer-events-none absolute -bottom-8 right-0 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md border border-slate-700/50 transition-opacity group-hover:opacity-100 z-20">
                {actionText}
              </span>
            </button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={onAction}
              className="w-full sm:w-auto"
            >
              {actionText}
            </Button>
          )
        )}
        {children}
      </div>
    </div>
  );
}
