'use client';

import React from 'react';

const TONE_CLASSES = {
  default:
    'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:border-blue-200 dark:hover:border-blue-500/30 hover:text-[#1E40AF] dark:hover:text-blue-400',
  primary:
    'border-[#1E40AF] dark:border-blue-600 bg-[#1E40AF] dark:bg-blue-600 text-white hover:bg-[#1E3A8A] dark:hover:bg-blue-500 shadow-xs',
  danger:
    'border-rose-200 dark:border-rose-500/30 bg-white dark:bg-slate-800/90 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15',
  warning:
    'border-amber-200 dark:border-amber-500/30 bg-white dark:bg-slate-800/90 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15',
  success:
    'border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-slate-800/90 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15',
};

const SIZE_CLASSES = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
};

export default function TableActionButton({
  icon: Icon,
  label,
  onClick,
  tone = 'default',
  size = 'sm',
  tooltipSide = 'top',
  disabled = false,
  iconClassName = '',
  className = '',
}) {
  const tooltipPos = tooltipSide === 'bottom' ? '-bottom-8' : '-top-8';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`group/action relative inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${SIZE_CLASSES[size] || SIZE_CLASSES.sm} ${TONE_CLASSES[tone] || TONE_CLASSES.default} ${className}`}
    >
      {Icon && <Icon className={`w-4 h-4 ${iconClassName}`} />}
      <span
        className={`pointer-events-none absolute ${tooltipPos} left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-md border border-slate-700/50 transition-opacity group-hover/action:opacity-100 group-focus-visible/action:opacity-100 z-30`}
      >
        {label}
      </span>
    </button>
  );
}
