'use client';

import React from 'react';

const VARIANTS = {
  blue: 'bg-blue-50 text-[#1E40AF] border-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-400/45',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/45',
  purple: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/22 dark:text-purple-200 dark:border-purple-400/45',
  amber: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/45',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:border-rose-400/45',
  red: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-red-500/20 dark:text-red-200 dark:border-red-400/45',
  slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#141A29] dark:text-slate-100 dark:border-[#2A3652]',
};

const DOT_COLORS = {
  blue: 'bg-[#1E40AF] dark:bg-blue-400',
  emerald: 'bg-emerald-600 dark:bg-emerald-400',
  purple: 'bg-purple-600 dark:bg-purple-400',
  amber: 'bg-amber-600 dark:bg-amber-400',
  rose: 'bg-rose-600 dark:bg-red-400',
  slate: 'bg-slate-500 dark:bg-slate-300',
};

export default function Badge({
  children,
  variant = 'blue',
  showDot = false,
  className = '',
  icon: Icon = null,
}) {
  const baseVariant = VARIANTS[variant] || VARIANTS.blue;
  const dotColor = DOT_COLORS[variant] || DOT_COLORS.blue;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${baseVariant} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />}
      {Icon && <Icon className="w-3 h-3 shrink-0" />}
      <span>{children}</span>
    </span>
  );
}
