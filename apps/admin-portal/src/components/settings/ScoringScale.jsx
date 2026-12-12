'use client';

import React, { useState } from 'react';
import CardWrapper from '@/components/Common/CardWrapper';
import SectionTitle from '@/components/Common/SectionTitle';
import { BarChart3 } from '@/components/icons';

export default function ScoringScale() {
  const [minScore, setMinScore] = useState(1);
  const [maxScore, setMaxScore] = useState(5);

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
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-colors w-full"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider">Maximum Score</label>
            <input
              type="number"
              value={maxScore}
              onChange={(e) => setMaxScore(Number(e.target.value))}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 outline-none transition-colors w-full"
            />
          </div>
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400 mt-2 border-t border-slate-200 dark:border-slate-800 pt-2.5">
          Standard evaluation scale: <span className="text-[#1E40AF] dark:text-blue-400 font-semibold">{minScore} (Basic)</span> to <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{maxScore} (Excellent)</span>
        </div>
      </div>
    </CardWrapper>
  );
}
