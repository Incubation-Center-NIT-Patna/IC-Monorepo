'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { ContentService } from '@/services/main-website/contentService';
import { CandidateService } from '@/services/incubation/candidateService';
import { getRecentActivitiesPreview } from '@/services/admin/activityService';
import { formatTimeAgo } from '@/utils/timeUtils';
import CardWrapper from '@/components/Common/CardWrapper';
import Modal from '@/components/Common/Modal';
import KpiCard from '@/components/dashboard/KpiCard';
import {
  Rocket,
  CalendarDays,
  GraduationCap,
  History,
  Inbox,
  Bell,
  ArrowUpRight,
  LayoutDashboard,
} from '@/components/icons';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import { PERMISSIONS } from '@/constants/rbac';
import apiClient from '@/lib/api';

export default function DashboardPage() {
  const { hasPermission, isSuperAdmin } = useAuth();
  const [stats, setStats] = useState({
    activeNotices: 0,
    totalIncubations: 0,
    graduatedStartups: 0,
    upcomingEvents: 0,
    totalMentors: 0,
    totalStudents: 0,
    pendingQueries: 0,
    totalApplicants: 0,
  });

  const [candidates, setCandidates] = useState([]);
  const [recentQueries, setRecentQueries] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [selectedDashboardQuery, setSelectedDashboardQuery] = useState(null);

  const canManageQueries = hasPermission(PERMISSIONS.MANAGE_QUERIES);
  const canManageNotices = hasPermission(PERMISSIONS.MANAGE_NOTICES);
  const canManageIncubations = hasPermission(PERMISSIONS.MANAGE_INCUBATIONS);
  const canManageEvents = hasPermission(PERMISSIONS.MANAGE_EVENTS);
  const canViewCandidates = hasPermission(PERMISSIONS.INDUCTION_VIEW);
  const canEvaluateCandidates = hasPermission(PERMISSIONS.INDUCTION_EVALUATE);

  useEffect(() => {
    async function loadLiveData() {
      try {
        const [dashStats, appRes, queriesRes, actRes] = await Promise.all([
          apiClient.get('/dashboard/stats').catch(() => null),
          canViewCandidates
            ? CandidateService.fetchApplications({ page: 1, limit: 5 }).catch(() => null)
            : Promise.resolve(null),
          canManageQueries
            ? ContentService.getItems('queries').catch(() => [])
            : Promise.resolve(null),
          isSuperAdmin
            ? getRecentActivitiesPreview(10).catch(() => [])
            : Promise.resolve([]),
        ]);

        if (dashStats) {
          setStats({
            activeNotices: dashStats.activeNotices ?? 0,
            totalIncubations: dashStats.totalIncubations ?? 0,
            graduatedStartups: dashStats.graduatedStartups ?? 0,
            upcomingEvents: dashStats.upcomingEvents ?? 0,
            totalMentors: dashStats.totalMentors ?? 0,
            totalStudents: dashStats.totalStudents ?? 0,
            pendingQueries: dashStats.pendingQueries ?? 0,
            totalApplicants: dashStats.totalApplications ?? 0,
          });
          if (!canManageQueries && Array.isArray(dashStats.recentQueries)) {
            setRecentQueries(dashStats.recentQueries.slice(0, 5));
          }
        }
        if (appRes?.candidates) {
          setCandidates(appRes.candidates.slice(0, 5));
        }
        if (Array.isArray(queriesRes)) {
          setRecentQueries(queriesRes.slice(0, 5));
        }
        if (Array.isArray(actRes)) {
          setRecentActivities(actRes);
        }
      } catch (err) {
        console.warn('Dashboard live data fetch error:', err);
      }
    }

    loadLiveData();
  }, [canManageQueries, canViewCandidates, isSuperAdmin]);

  const kpiCards = [
    {
      label: 'Queries',
      value: stats.pendingQueries,
      badgeText: 'New',
      href: canManageQueries ? '/main-website/queries' : null,
      linkText: 'View Panel',
      icon: Inbox,
      tone: 'amber',
    },
    {
      label: 'Notices',
      value: stats.activeNotices,
      href: canManageNotices ? '/main-website/notices' : null,
      linkText: 'Manage',
      icon: Bell,
      tone: 'blue',
    },
    {
      label: 'Incubations',
      value: stats.totalIncubations,
      href: canManageIncubations ? '/main-website/incubations' : null,
      linkText: 'Manage',
      icon: Rocket,
      tone: 'purple',
    },
    {
      label: 'Events',
      value: stats.upcomingEvents,
      href: canManageEvents ? '/main-website/events' : null,
      linkText: 'Manage',
      icon: CalendarDays,
      tone: 'rose',
    },
    {
      label: 'Applicants',
      value: stats.totalApplicants,
      href: canViewCandidates ? '/induction/candidates' : null,
      linkText: 'View',
      icon: GraduationCap,
      tone: 'emerald',
    },
  ];

  return (
    <ProtectedRoute>
      <div className="space-y-6 animate-in fade-in duration-200">
        {/* Header Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-500/18 border border-blue-200/70 dark:border-blue-500/35 flex items-center justify-center shrink-0">
              <LayoutDashboard className="w-5 h-5 text-[#1E40AF] dark:text-blue-400" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
                Dashboard
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 leading-snug">
                Overview of website content, incubation queries, startup ventures, and candidate inductions.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasPermission(PERMISSIONS.MANAGE_QUERIES) && (
              <Link
                href="/main-website/queries"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Inbox className="w-4 h-4" />
                <span>Queries</span>
              </Link>
            )}
            {hasPermission(PERMISSIONS.INDUCTION_EVALUATE) && (
              <Link
                href="/induction/evaluation"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Evaluate</span>
              </Link>
            )}
          </div>
        </div>

        {/* Top KPI Metrics Strip */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {kpiCards.map((card) => (
            <KpiCard key={card.label} {...card} />
          ))}
        </div>

        {/* Main Content Grid: Tables & Activity Log */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Recent Incubation Queries Box & Candidates Table */}
          <div className={`${isSuperAdmin ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-5`}>
            {/* Queries Box */}
            <CardWrapper className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Queries
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Incoming incubation applications and startup inquiries saved from contact form
                  </p>
                </div>

                {canManageQueries ? (
                  <Link
                    href="/main-website/queries"
                    className="group/arrow text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
                  >
                    <span>View all</span>
                    <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-0.5 translate-y-0.5 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 group-hover/arrow:translate-y-0 transition-all duration-150" />
                  </Link>
                ) : (
                  <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
                    Read-only
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left border-collapse min-w-[520px] sm:min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <th className="py-2.5 px-3">Founder</th>
                      <th className="py-2.5 px-3">Startup Domain</th>
                      <th className="py-2.5 px-3">Stage</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                    {recentQueries.length > 0 ? (
                      recentQueries.map((query) => (
                        <tr
                          key={query.id}
                          onClick={() => setSelectedDashboardQuery(query)}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            <div>{query.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                              {query.email}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            <div>{query.domain || 'General Inquiry'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            {query.stage || 'Concept'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold uppercase ${
                                query.status === 'New'
                                  ? 'badge-opacity-warning'
                                  : query.status === 'Contacted'
                                    ? 'badge-opacity-primary'
                                    : 'badge-opacity-success'
                              }`}
                            >
                              {query.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDashboardQuery(query);
                              }}
                              className="group/arrow inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              <span>Details</span>
                              <ArrowUpRight className="w-3 h-3 opacity-0 -translate-x-0.5 translate-y-0.5 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 group-hover/arrow:translate-y-0 transition-all duration-150" />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400 dark:text-slate-500">
                          No incubation queries recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardWrapper>

            {/* Recent Candidates Table (only when user has induction view access) */}
            {canViewCandidates && (
            <CardWrapper className="p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Recent Candidates
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Latest candidate submissions for induction review
                  </p>
                </div>

                <Link
                  href="/induction/candidates"
                  className="group/arrow text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
                >
                  <span>View all</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-0.5 translate-y-0.5 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 group-hover/arrow:translate-y-0 transition-all duration-150" />
                </Link>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200/80 dark:border-slate-800">
                <table className="w-full text-left border-collapse min-w-[520px] sm:min-w-full">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      <th className="py-2.5 px-3">Candidate</th>
                      <th className="py-2.5 px-3">Branch & Roll</th>
                      <th className="py-2.5 px-3">Score</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                    {candidates.length > 0 ? (
                      candidates.map((cand) => (
                        <tr key={cand.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                            <div>{cand.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-normal">
                              {cand.domain || cand.role}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            <div>{cand.branch || cand.dept}</div>
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">
                              Roll: {cand.rollNo || cand.roll}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#1E40AF] dark:text-blue-400">
                            {typeof cand.score === 'number' && cand.score > 0
                              ? `${cand.score}/100`
                              : cand.score || 'Pending'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold uppercase ${
                                cand.status === 'Selected'
                                  ? 'badge-opacity-success'
                                  : cand.status === 'Interviewed'
                                    ? 'badge-opacity-primary'
                                    : 'badge-opacity-warning'
                              }`}
                            >
                              {cand.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {canEvaluateCandidates ? (
                              <Link
                                href="/induction/evaluation"
                                className="group/arrow inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline"
                              >
                                <span>Evaluate</span>
                                <ArrowUpRight className="w-3 h-3 opacity-0 -translate-x-0.5 translate-y-0.5 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 group-hover/arrow:translate-y-0 transition-all duration-150" />
                              </Link>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                View only
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400 dark:text-slate-500">
                          No candidates registered yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardWrapper>
            )}
          </div>

          {/* Right: Full-Height Activity Log (Super Admin only) */}
          {isSuperAdmin && (
          <div className="lg:col-span-4 flex flex-col">
            <CardWrapper className="p-4 sm:p-5 h-full flex flex-col">
              <div className="flex items-center justify-between mb-3 shrink-0">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#1E40AF] dark:text-blue-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Activity Log</h3>
                </div>
                <Link
                  href="/activity-log"
                  className="text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline"
                >
                  View all
                </Link>
              </div>

              <div className="space-y-3 text-xs flex-1 overflow-y-auto pr-1">
                {recentActivities.length > 0 ? (
                  recentActivities.map((act) => (
                    <div key={act.id} className="flex items-start gap-2.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#1E40AF] dark:bg-blue-400 mt-1.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-slate-900 dark:text-slate-100 font-medium leading-snug">
                          {act.action}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            {act.user}
                          </span>
                          <span>•</span>
                          <span>{formatTimeAgo(act.timestamp)}</span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-400 dark:text-slate-500 text-center py-4">
                    No recent activity recorded.
                  </p>
                )}
              </div>
            </CardWrapper>
          </div>
          )}
        </div>

        {/* Dashboard Query Detail Modal */}
        <Modal
          isOpen={Boolean(selectedDashboardQuery)}
          onClose={() => setSelectedDashboardQuery(null)}
          title={selectedDashboardQuery?.name || 'Query Details'}
          maxWidth="max-w-lg"
        >
          {selectedDashboardQuery && (
            <div className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
                {selectedDashboardQuery.email} • {selectedDashboardQuery.phone || 'No phone'}
              </p>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-900/70 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                    Startup Domain
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">
                    {selectedDashboardQuery.domain || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase font-bold">
                    Stage
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">
                    {selectedDashboardQuery.stage || 'Concept'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  Query Message
                </span>
                <p className="p-3 bg-slate-50 dark:bg-slate-900/70 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto">
                  {selectedDashboardQuery.message}
                </p>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800">
                {canManageQueries ? (
                  <Link
                    href="/main-website/queries"
                    className="group/arrow text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <span>Open in Full Queries Panel</span>
                    <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-0.5 translate-y-0.5 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 group-hover/arrow:translate-y-0 transition-all duration-150" />
                  </Link>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    Read-only view
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedDashboardQuery(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </ProtectedRoute>
  );
}
