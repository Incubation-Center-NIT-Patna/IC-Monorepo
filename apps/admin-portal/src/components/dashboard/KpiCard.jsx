'use client';

import React from 'react';
import Link from 'next/link';
import CardWrapper from '@/components/Common/CardWrapper';
import { ArrowUpRight } from '@/components/icons';

const TONE_MAP = {
  amber: {
    icon: 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-400/40',
    cardHover: 'dark:hover:border-amber-500/40 dark:hover:shadow-[0_0_20px_rgba(245,158,11,0.08)]',
  },
  blue: {
    icon: 'bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-200/70 dark:border-blue-400/40',
    cardHover: 'dark:hover:border-blue-500/45 dark:hover:shadow-[0_0_20px_rgba(59,130,246,0.1)]',
  },
  purple: {
    icon: 'bg-purple-50 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-200/70 dark:border-purple-400/40',
    cardHover: 'dark:hover:border-purple-500/40 dark:hover:shadow-[0_0_20px_rgba(168,85,247,0.09)]',
  },
  rose: {
    icon: 'bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-400/40',
    cardHover: 'dark:hover:border-rose-500/40 dark:hover:shadow-[0_0_20px_rgba(244,63,94,0.09)]',
  },
  emerald: {
    icon: 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-400/40',
    cardHover: 'dark:hover:border-emerald-500/40 dark:hover:shadow-[0_0_20px_rgba(16,185,129,0.09)]',
  },
};

export default function KpiCard({
  label,
  value,
  badgeText,
  href,
  linkText = 'Manage',
  icon: Icon,
  tone = 'blue',
}) {
  const toneConfig = TONE_MAP[tone] || TONE_MAP.blue;

  return (
    <CardWrapper className={`p-4 hover:border-slate-300 hover:shadow-sm transition-all group ${toneConfig.cardHover}`}>
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
          {label}
        </p>
        {Icon && (
          <span className={`w-7 h-7 rounded-lg border flex items-center justify-center font-bold ${toneConfig.icon}`}>
            <Icon className="w-3.5 h-3.5" />
          </span>
        )}
      </div>

      <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-2 tracking-tight flex items-baseline gap-1.5">
        <span>{value}</span>
        {badgeText && (
          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">{badgeText}</span>
        )}
      </h3>

      {href && (
        <Link
          href={href}
          className="text-[11px] font-bold text-[#1E40AF] dark:text-blue-400 hover:underline flex items-center gap-1 mt-2"
        >
          <span>{linkText}</span>
          <ArrowUpRight className="w-3 h-3 opacity-0 -translate-x-0.5 translate-y-0.5 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 transition-all duration-150" />
        </Link>
      )}
    </CardWrapper>
  );
}
