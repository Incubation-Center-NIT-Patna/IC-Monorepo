'use client';

import React from 'react';
import CardWrapper from '@/components/Common/CardWrapper';
import SectionTitle from '@/components/Common/SectionTitle';
import { BarChart3 } from '@/components/icons';

const DEFAULT_SCALE = {
  minScore: 1,
  maxScore: 5,
  shortlistThreshold: 60,
  selectionThreshold: 80,
};

export default function ScoringScale({ scale = DEFAULT_SCALE, onChange }) {
  const current = { ...DEFAULT_SCALE, ...(scale || {}) };

  const handleField = (field, raw) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    onChange?.({ ...current, [field]: num });
  };

  return (
    <CardWrapper className="p-4">
      <SectionTitle
        title="Scoring Scale"
        icon={<BarChart3 size={18} fill="none" className="stroke-[#1E40AF] dark:stroke-blue-400" />}
      />

      <div className="mt-3">
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Minimum Score</label>
            <input
              type="number"
              min={0}
              value={current.minScore}
              onChange={(e) => handleField('minScore', e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-colors w-full"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Maximum Score</label>
            <input
              type="number"
              min={1}
              value={current.maxScore}
              onChange={(e) => handleField('maxScore', e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-colors w-full"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Shortlist Threshold (%)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={current.shortlistThreshold}
              onChange={(e) => handleField('shortlistThreshold', e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-colors w-full"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Selection Threshold (%)</label>
            <input
              type="number"
              min={1}
              max={100}
              value={current.selectionThreshold}
              onChange={(e) => handleField('selectionThreshold', e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-colors w-full"
            />
          </div>
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400 mt-2 border-t border-slate-200 dark:border-slate-800 pt-2.5">
          Scale: <span className="text-[#1E40AF] dark:text-blue-400 font-semibold">{current.minScore}–{current.maxScore}</span> · Shortlist <span className="font-semibold">{current.shortlistThreshold}%</span> · Select <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{current.selectionThreshold}%</span>
        </div>
      </div>
    </CardWrapper>
  );
}
