export default function CardWrapper({ children, className = '' }) {
  return (
    <div
      className={`rounded-lg border border-slate-200/90 dark:border-[#1B202C] bg-white dark:bg-[#0B0D13] text-slate-900 dark:text-white shadow-xs transition-all ${className}`}
    >
      {children}
    </div>
  );
}
