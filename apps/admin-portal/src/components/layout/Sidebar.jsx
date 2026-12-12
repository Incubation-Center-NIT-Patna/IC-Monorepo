'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { SIDEBAR_NAV_GROUPS } from '@/constants/sidebarNav';
import { ROLE_LABELS } from '@/constants/rbac';
import { X, LogOut, ChevronDown, ChevronRight } from '@/components/icons';

export default function Sidebar({ isOpen, setIsOpen }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, canAccessRoute, logout } = useAuth();
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const toggleGroup = (title) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [title]: !prev[title],
    }));
  };

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden transition-opacity"
        />
      )}

      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 flex w-72 flex-col bg-white dark:bg-[#07090E] border-r border-slate-200/90 dark:border-[#1B202C] shadow-xs transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-[64px] shrink-0 items-center justify-between px-4 border-b border-slate-200/90 dark:border-slate-800/90">
          <Link href={canAccessRoute('/dashboard') ? '/dashboard' : '/profile'} className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-full overflow-hidden shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/ic_logo.webp"
                alt="IC NIT Patna Logo"
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold text-slate-900 dark:text-white tracking-tight group-hover:text-[#1E40AF] dark:group-hover:text-blue-400 transition-colors leading-tight">
                Incubation Center
              </span>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mt-0.5">
                NIT Patna • Admin
              </span>
            </div>
          </Link>

          <button
            onClick={() => setIsOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Profile Summary Card */}
        <div className="p-3 mx-3 my-3 rounded-xl bg-slate-50/90 dark:bg-[#0E121B] border border-slate-200/80 dark:border-[#1B202C]">
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              {currentUser?.avatar ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                />
              ) : (
                <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#1E40AF] to-[#2563EB] text-white flex items-center justify-center font-bold text-xs shadow-2xs">
                  {currentUser?.name?.[0] || 'U'}
                </span>
              )}
              <span
                className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                title="Online"
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                {currentUser?.name}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {ROLE_LABELS[currentUser?.role] || 'Administrator'}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Groups */}
        <div className="flex-1 overflow-y-auto px-3 py-1 space-y-4">
          {SIDEBAR_NAV_GROUPS.map((group, gIdx) => {
            const visibleItems = group.items.filter((item) => canAccessRoute(item.href));

            if (visibleItems.length === 0) return null;

            const isCollapsed = Boolean(collapsedGroups[group.title]);

            return (
              <div key={group.title || gIdx} className="space-y-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  className="w-full flex items-center justify-between px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <span>{group.title}</span>
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  )}
                </button>
                {!isCollapsed && (
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const isActive =
                        pathname === item.href ||
                        (item.href !== '/dashboard' && pathname.startsWith(item.href));
                      const Icon = item.icon;

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setIsOpen(false)}
                          className={`group relative flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-all ${
                            isActive
                              ? 'bg-blue-50/90 dark:bg-blue-500/22 text-[#1E40AF] dark:text-blue-200 font-semibold border border-blue-200/80 dark:border-blue-400/45 shadow-2xs dark:shadow-[0_0_16px_rgba(59,130,246,0.16)]'
                              : 'text-slate-600 dark:text-slate-200 hover:text-[#1E40AF] dark:hover:text-blue-300 hover:bg-slate-100/70 dark:hover:bg-[#141A29] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 transition-colors ${
                                isActive
                                  ? 'text-[#1E40AF] dark:text-blue-400'
                                  : 'text-slate-400 dark:text-slate-500 group-hover:text-[#1E40AF] dark:group-hover:text-blue-400'
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </div>

                          {item.badge && (
                            <span
                              className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase rounded-sm border ${
                                item.badge === 'RBAC'
                                  ? 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30'
                                  : 'bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-300 border-blue-200 dark:border-blue-500/30'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sign Out Footer */}
        <div className="p-3 border-t border-slate-200/90 dark:border-slate-800/90 shrink-0">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-red-400 hover:bg-rose-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
