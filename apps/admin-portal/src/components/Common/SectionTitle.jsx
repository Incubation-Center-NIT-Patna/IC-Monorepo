"use client";

export default function SectionTitle({ title, subtitle, icon, actionText, actionIcon, action, badge }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
          {icon && <span className="inline-flex shrink-0 text-[#1E40AF] dark:text-blue-400">{icon}</span>}
          <span>{title}</span>
        </h2>

        {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {badge && (
        <span className="inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-medium bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
          {badge}
        </span>
      )}
      {actionText && (
        actionIcon ? (
          <button
            type="button"
            onClick={action || undefined}
            aria-label={actionText}
            className="group relative inline-flex items-center justify-center w-8 h-8 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-[#1E40AF] dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-2xs"
          >
            {actionIcon}
            <span className="pointer-events-none absolute -bottom-8 right-0 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md border border-slate-700/50 transition-opacity group-hover:opacity-100 z-20">
              {actionText}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={action || undefined}
            className="flex items-center gap-1.5 cursor-pointer rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#1E40AF] dark:hover:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-2xs"
          >
            <span>{actionText}</span>
          </button>
        )
      )}
    </div>
  );
}
