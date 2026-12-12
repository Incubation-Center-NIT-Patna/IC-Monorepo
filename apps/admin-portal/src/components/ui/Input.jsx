'use client';

import React from 'react';

export default function Input({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  readOnly = false,
  disabled = false,
  error,
  helperText,
  icon: Icon = null,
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
      <div className="relative flex items-center">
        {Icon && (
          <div className="absolute left-3 text-slate-400 dark:text-slate-500 pointer-events-none">
            <Icon className="w-3.5 h-3.5" />
          </div>
        )}
        <input
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          readOnly={readOnly}
          disabled={disabled}
          className={`w-full py-2 rounded-lg border text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 transition-all focus:outline-none ${
            Icon ? 'pl-8 pr-3' : 'px-3'
          } ${
            readOnly || disabled
              ? 'bg-slate-100 dark:bg-[#0B0D13] border-slate-200 dark:border-[#1B202C] text-slate-500 dark:text-slate-400 cursor-not-allowed'
              : error
              ? 'bg-rose-50/40 dark:bg-red-500/10 border-rose-300 dark:border-red-500/50 focus:border-rose-500'
              : 'bg-slate-50/80 dark:bg-[#0B0D13] border-slate-200 dark:border-[#263047] focus:border-[#1E40AF] dark:focus:border-blue-500 focus:bg-white dark:focus:bg-[#121622]'
          } ${className}`}
          {...props}
        />
      </div>
      {error && <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">{error}</p>}
      {helperText && !error && <p className="text-[10px] text-slate-400 dark:text-slate-500">{helperText}</p>}
    </div>
  );
}
