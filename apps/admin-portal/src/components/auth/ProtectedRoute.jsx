'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { ShieldAlert, ArrowRight } from '@/components/icons';
import Link from 'next/link';
import Loader from '@/components/ui/Loader';

export default function ProtectedRoute({
  children,
  requiredPermission = null,
  allowTeamAdmin = false,
}) {
  const { currentUser, canAccessRoute, hasPermission, isTeamAdmin, isLoading } = useAuth();
  const pathname = usePathname();

  if (isLoading) {
    return <Loader fullPage text="Verifying Permissions..." />;
  }

  const isAllowed =
    canAccessRoute(pathname) &&
    (!requiredPermission ||
      hasPermission(requiredPermission) ||
      (allowTeamAdmin && isTeamAdmin));

  if (!isAllowed) {
    return (
      <div className="flex min-h-[450px] flex-col items-center justify-center text-center p-8 bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg mx-auto mt-12 shadow-xs">
        <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center text-rose-600 dark:text-rose-400 mb-3.5 border border-rose-200 dark:border-rose-500/30">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">Access Restricted</h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mb-5 max-w-md leading-relaxed">
          Your current role (<strong className="text-slate-900 dark:text-slate-200 capitalize">{currentUser?.role}</strong>) does not have permission to view or manage this section.
        </p>
        <Link
          href="/profile"
          className="group/arrow inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 text-white font-semibold text-xs transition-colors shadow-xs"
        >
          <span>Go to My Profile</span>
          <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 transition-all duration-150" />
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
