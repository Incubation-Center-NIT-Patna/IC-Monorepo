'use client';

import React from 'react';

export default function Card({
  children,
  className = '',
  padding = 'p-5',
  border = 'border-slate-200/90 dark:border-[#1B202C]',
  bg = 'bg-white dark:bg-[#0B0D13]',
}) {
  return (
    <div
      className={`rounded-lg border ${border} ${bg} ${padding} text-slate-900 dark:text-white shadow-xs transition-all ${className}`}
    >
      {children}
    </div>
  );
}

Card.Header = function CardHeader({ children, className = '' }) {
  return (
    <div className={`flex items-center justify-between border-b border-slate-200/90 dark:border-slate-800 pb-3 mb-3 ${className}`}>
      {children}
    </div>
  );
};

Card.Title = function CardTitle({ children, className = '', icon: Icon = null }) {
  return (
    <div className="flex items-center gap-2">
      {Icon && <Icon className="w-4 h-4 text-[#1E40AF] dark:text-blue-400" />}
      <h3 className={`text-sm font-bold text-slate-900 dark:text-white ${className}`}>{children}</h3>
    </div>
  );
};

Card.Body = function CardBody({ children, className = '' }) {
  return <div className={className}>{children}</div>;
};

Card.Footer = function CardFooter({ children, className = '' }) {
  return (
    <div className={`flex items-center justify-end gap-2 pt-3 mt-3 border-t border-slate-200/90 dark:border-slate-800 ${className}`}>
      {children}
    </div>
  );
};
