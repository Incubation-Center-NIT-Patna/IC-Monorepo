'use client';

import React from 'react';
import { Loader2 } from '@/components/icons';

const VARIANTS = {
  primary:
    'bg-[#1E40AF] hover:bg-[#1E3A8A] dark:bg-blue-600 dark:hover:bg-blue-500 dark:shadow-[0_0_18px_rgba(59,130,246,0.35)] text-white shadow-xs',
  emerald:
    'bg-[#00a884] hover:bg-[#008f6f] dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:shadow-[0_0_16px_rgba(16,185,129,0.3)] text-white shadow-xs',
  secondary:
    'bg-slate-100 hover:bg-slate-200/80 dark:bg-[#141A29] dark:hover:bg-[#1B2338] text-slate-700 dark:text-white border border-slate-200 dark:border-[#2A3652]',
  outline:
    'bg-white hover:bg-slate-50 dark:bg-[#0B0D13] dark:hover:bg-[#161D2E] text-slate-700 dark:text-white border border-slate-200 dark:border-[#2A3652] shadow-2xs',
  danger:
    'bg-rose-600 hover:bg-rose-700 dark:bg-red-600 dark:hover:bg-red-500 dark:shadow-[0_0_16px_rgba(239,68,68,0.3)] text-white shadow-xs',
  ghost:
    'bg-transparent hover:bg-slate-100 dark:hover:bg-[#161D2E] text-slate-600 dark:text-slate-100',
};

const SIZES = {
  xs: 'px-2.5 py-1 text-[11px]',
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-xs',
  lg: 'px-5 py-2.5 text-sm',
};

export default function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'sm',
  isLoading = false,
  isDisabled = false,
  icon: Icon = null,
  iconRight: IconRight = null,
  className = '',
  onClick,
  title,
  ...props
}) {
  const baseVariant = VARIANTS[variant] || VARIANTS.primary;
  const baseSize = SIZES[size] || SIZES.sm;
  const isIconOnly = !children && Boolean(Icon);
  const tooltipText = title || props['aria-label'];

  return (
    <button
      type={type}
      disabled={isDisabled || isLoading}
      onClick={onClick}
      aria-label={props['aria-label'] || (isIconOnly ? tooltipText : undefined)}
      title={isIconOnly ? undefined : title}
      className={`${isIconOnly ? 'group/btn relative ' : ''}inline-flex items-center justify-center gap-1.5 font-semibold rounded-lg transition-all cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${baseVariant} ${baseSize} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : Icon ? (
        <Icon className="w-3.5 h-3.5 shrink-0" />
      ) : null}
      {children && <span>{children}</span>}
      {!isLoading && IconRight && <IconRight className="w-3.5 h-3.5 shrink-0" />}
      {isIconOnly && tooltipText && (
        <span className="pointer-events-none absolute bottom-full mb-1.5 right-0 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md border border-slate-700/50 transition-opacity group-hover/btn:opacity-100 z-30">
          {tooltipText}
        </span>
      )}
    </button>
  );
}
