'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { getAllActivities } from '@/services/admin/activityService';
import { formatTimeAgo } from '@/utils/timeUtils';
import DataTable from '@/components/Common/DataTable';
import CardWrapper from '@/components/Common/CardWrapper';
import PageHeader from '@/components/Common/PageHeader';
import { History, Clock, Tag, RefreshCw, Search } from '@/components/icons';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { useAuth } from '@/context/AuthContext';
import { getPositionRank } from '@repo/rbac';
import { Badge } from '@/components/ui';

function formatActionSummary(action) {
  if (!action) return 'Activity recorded';
  const cleaned = String(action)
    .replace(/\s*\(ID:\s*[^)]+\)/gi, '')
    .replace(/\s+at\s+\/api\/[^\s]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 72) return cleaned;
  return `${cleaned.slice(0, 69).trim()}...`;
}

export default function ActivityLogPage() {
  const { currentUser, isSuperAdmin } = useAuth();
  const highestTeamRank = useMemo(() => {
    const teams = currentUser?.teams || [];
    return teams.reduce((max, t) => Math.max(max, getPositionRank(t.position)), 1);
  }, [currentUser]);
  const canViewAll = isSuperAdmin;
  const isLead = !canViewAll && highestTeamRank >= 3;
  const isCoLead = !canViewAll && highestTeamRank === 2;
  const [activities, setActivities] = useState([]);
  const [totalActivities, setTotalActivities] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('timestamp');
  const [sortOrder, setSortOrder] = useState('desc');
  const [activeCategory, setActiveCategory] = useState('All');
  const [mobileSearch, setMobileSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await getAllActivities({
        page,
        limit,
        ...(activeCategory !== 'All' ? { category: activeCategory } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        sortBy,
        sortOrder,
      });
      setActivities(res?.logs || []);
      setTotalActivities(res?.pagination?.total ?? (res?.logs?.length || 0));
    } catch (err) {
      console.error('Error fetching activities:', err);
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, activeCategory, search, sortBy, sortOrder]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const availableCategories = useMemo(() => {
    const cats = new Set();
    activities.forEach((a) => {
      const cat = (a.category || '').trim();
      if (cat) cats.add(cat);
    });
    return ['All', ...Array.from(cats).sort((a, b) => a.localeCompare(b))];
  }, [activities]);

  const effectiveCategory = availableCategories.includes(activeCategory)
    ? activeCategory
    : 'All';

  const filteredActivities = useMemo(() => {
    if (effectiveCategory === 'All') return activities;
    const catLower = effectiveCategory.toLowerCase();
    return activities.filter((a) => (a.category || '').trim().toLowerCase() === catLower);
  }, [activities, effectiveCategory]);

  const mobileFilteredActivities = useMemo(() => {
    const q = mobileSearch.trim().toLowerCase();
    if (!q) return filteredActivities;
    return filteredActivities.filter((a) =>
      [a.user, a.action, a.category, a.role].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    );
  }, [filteredActivities, mobileSearch]);

  const sectionDropdown = (
    <select
      aria-label="Filter by section"
      value={effectiveCategory}
      onChange={(e) => setActiveCategory(e.target.value)}
      className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 shadow-2xs transition-colors cursor-pointer"
    >
      {availableCategories.map((cat) => (
        <option key={cat} value={cat}>
          {cat === 'All' ? 'All Sections' : cat}
        </option>
      ))}
    </select>
  );

  const columns = [
    {
      key: 'user',
      header: 'Performed By',
      sortable: true,
      render: (item) => (
        <div className="flex items-center gap-2.5">
          <span
            className="w-8 h-8 rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs border border-blue-200 dark:border-blue-500/30"
          >
            {item.user?.[0] || 'A'}
          </span>
          <div>
            <p className="font-bold text-slate-900 dark:text-white text-xs">{item.user}</p>
            <span className="inline-block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {item.role || 'Admin'}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action Performed',
      sortable: true,
      render: (item) => (
        <p
          className="font-medium text-slate-800 dark:text-slate-200 text-xs leading-snug max-w-sm truncate"
          title={item.action}
        >
          {formatActionSummary(item.action)}
        </p>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      sortable: true,
      render: (item) => (
        <Badge variant="blue" className="font-bold text-[10px]">
          {item.category || 'General'}
        </Badge>
      ),
    },
    {
      key: 'timestamp',
      header: 'Date & Time',
      sortable: true,
      render: (item) => (
        <div>
          <p className="text-slate-900 dark:text-slate-100 font-bold text-xs">
            {formatTimeAgo(item.timestamp)}
          </p>
          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
            {new Date(item.timestamp).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (item) => (
        <Badge
          variant={
            item.status === 'Completed' || item.status === 'Published' || item.status === 'Approved'
              ? 'emerald'
              : 'amber'
          }
          showDot
        >
          {item.status || 'Success'}
        </Badge>
      ),
    },
  ];

  return (
    <ProtectedRoute>
      <div className="space-y-5 animate-in fade-in duration-200">
        {/* Header */}
        <PageHeader
          icon={History}
          title="Activity Logs"
          description={
            canViewAll
              ? 'View all activity logs across the portal.'
              : isLead
              ? 'View activity logs for yourself, co-leads, and team members.'
              : isCoLead
              ? 'View activity logs for yourself and your team members.'
              : 'View your own activity logs.'
          }
          actions={
            <button
              type="button"
              onClick={loadData}
              disabled={isLoading}
              aria-label="Refresh"
              className="group relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 z-20">
                Refresh
              </span>
            </button>
          }
        />

        {/* Content Loading State */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2.5 bg-white dark:bg-[#0B0D13] rounded-lg border border-slate-200 dark:border-[#1B202C] shadow-xs">
            <div className="w-7 h-7 border-2 border-[#1E40AF]/20 dark:border-blue-400/20 border-t-[#1E40AF] dark:border-t-blue-400 rounded-full animate-spin"></div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">Loading activity logs...</p>
          </div>
        ) : (
          <>
            {/* MOBILE ONLY (< 640px): Inline Search + Section Filter + Card Feed */}
            <div className="block sm:hidden space-y-3">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    value={mobileSearch}
                    onChange={(e) => setMobileSearch(e.target.value)}
                    placeholder="Search activity logs..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                  />
                </div>
                {sectionDropdown}
              </div>

              {mobileFilteredActivities.length > 0 ? (
                mobileFilteredActivities.map((act) => (
                  <CardWrapper key={act.id} className="p-4 rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] space-y-3 shadow-2xs">
                    {/* Top Row: User Avatar, Name & Status Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-black text-xs shrink-0 border border-blue-200 dark:border-blue-500/30">
                          {act.user?.[0] || 'A'}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white text-xs truncate">{act.user}</p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">{act.role || 'Admin'}</p>
                        </div>
                      </div>

                      <Badge
                        variant={
                          act.status === 'Completed' || act.status === 'Published' || act.status === 'Approved'
                            ? 'emerald'
                            : 'amber'
                        }
                        showDot
                      >
                        {act.status || 'Success'}
                      </Badge>
                    </div>

                    {/* Middle Row: Action Description */}
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug bg-slate-50/80 dark:bg-slate-900/70 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                      {formatActionSummary(act.action)}
                    </p>

                    {/* Bottom Row: Category & Timestamp */}
                    <div className="flex items-center justify-between text-[11px] pt-1 text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-bold text-[#1E40AF] dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 px-2 py-0.5 rounded border border-blue-100 dark:border-blue-500/30 text-[10px]">
                        <Tag className="w-3 h-3" />
                        <span>{act.category || 'General'}</span>
                      </span>

                      <div className="flex items-center gap-1 font-medium text-slate-400 dark:text-slate-500">
                        <Clock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                        <span>{formatTimeAgo(act.timestamp)}</span>
                      </div>
                    </div>
                  </CardWrapper>
                ))
              ) : (
                <div className="p-8 text-center bg-white dark:bg-[#0B0D13] rounded-lg border border-slate-200 dark:border-[#1B202C] text-slate-400 dark:text-slate-500 text-xs italic">
                  No activity records found.
                </div>
              )}
            </div>

            {/* DESKTOP ONLY (>= 640px): Paginated Data Table */}
            <div className="hidden sm:block">
              <DataTable
                data={activities}
                columns={columns}
                searchPlaceholder="Search by user, action, or section..."
                filterControl={sectionDropdown}
                defaultPageSize={10}
                pageSizeOptions={[10, 25, 50, 100]}
                emptyMessage="No activity logs found matching your criteria."
                serverSide={{
                  total: totalActivities,
                  page,
                  limit,
                  search,
                  sortBy,
                  sortOrder,
                  onPageChange: setPage,
                  onLimitChange: (nextLimit) => {
                    setLimit(nextLimit);
                    setPage(1);
                  },
                  onSearchChange: (nextSearch) => {
                    setSearch(nextSearch);
                    setPage(1);
                  },
                  onSortChange: ({ key, direction }) => {
                    setSortBy(key);
                    setSortOrder(direction);
                    setPage(1);
                  },
                }}
              />
            </div>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
