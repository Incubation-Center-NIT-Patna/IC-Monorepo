'use client';

import React from 'react';

export default function Select({
  label,
  value,
  onChange,
  options = [],
  required = false,
  disabled = false,
  error,
  helperText,
  className = '',
  ...props
}) {
  return (
    <div className="space-y-1.5 text-xs">
      {label && (
        <label className="block text-slate-700 dark:text-slate-300 font-semibold">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <select
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        className={`w-full px-3 py-2 rounded-lg border text-xs text-slate-900 dark:text-white focus:outline-none transition-all ${
          disabled
            ? 'bg-slate-100 dark:bg-[#0B0D13] border-slate-200 dark:border-[#1B202C] text-slate-500 dark:text-slate-400 cursor-not-allowed'
            : error
            ? 'bg-rose-50/40 dark:bg-red-500/10 border-rose-300 dark:border-red-500/50 focus:border-rose-500'
            : 'bg-slate-50/80 dark:bg-[#0B0D13] border-slate-200 dark:border-[#263047] focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-[#121622]'
        } ${className}`}
        {...props}
      >
        {options.map((opt) => {
          const val = typeof opt === 'object' ? opt.value : opt;
          const lbl = typeof opt === 'object' ? opt.label : opt;
          return (
            <option key={val} value={val} className="bg-white dark:bg-[#0B0D13] text-slate-900 dark:text-white">
              {lbl}
            </option>
          );
        })}
      </select>
      {error && <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{error}</p>}
      {helperText && !error && <p className="text-[10px] text-slate-400 dark:text-slate-500">{helperText}</p>}
    </div>
  );
}
