'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { PERMISSIONS } from '@/constants/rbac';
import { useAuth } from '@/context/AuthContext';
import { CandidateService } from '@/services/incubation/candidateService';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import CardWrapper from '@/components/Common/CardWrapper';
import DataTable from '@/components/Common/DataTable';
import Toast from '@/components/Common/Toast';
import PageHeader from '@/components/Common/PageHeader';
import { ConfirmModal } from '@/components/ui';
import {
  ClipboardCheck,
  Users,
  Clock,
  ArrowRight,
  GraduationCap,
  Award,
  Sliders,
  RefreshCw,
  AlertCircle,
  UserPlus,
  CheckCircle2,
  Loader2,
} from '@/components/icons';
import apiClient from '@/lib/api';

export default function InductionPortalOverviewPage() {
  const { isSuperAdmin } = useAuth();
  const [candidates, setCandidates] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    interviewed: 0,
    selected: 0,
    inReview: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [creatingUserId, setCreatingUserId] = useState(null);
  const [toast, setToast] = useState(null);
  const [createUserConfirmCand, setCreateUserConfirmCand] = useState(null);
  const [error, setError] = useState(null);
  const [totalCandidates, setTotalCandidates] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [appRes, statsRes] = await Promise.all([
        CandidateService.fetchApplications({
          page,
          limit,
          ...(search.trim() ? { search: search.trim() } : {}),
          sortBy,
          sortOrder,
        }),
        CandidateService.fetchStats(),
      ]);

      if (appRes && appRes.candidates) {
        setCandidates(appRes.candidates);
        setTotalCandidates(appRes.pagination?.total ?? appRes.candidates.length);
      }
      if (statsRes) {
        setStats({
          total: statsRes.total,
          interviewed: statsRes.shortlisted,
          selected: statsRes.accepted,
          inReview: statsRes.pending,
        });
      }
    } catch (err) {
      console.error('Failed to load induction candidates:', err);
      setError('Unable to load induction records from centralized API.');
      setCandidates([]);
      setStats({ total: 0, interviewed: 0, selected: 0, inReview: 0 });
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, search, sortBy, sortOrder]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleCreateUser = (cand) => {
    setCreateUserConfirmCand(cand);
  };

  const confirmCreateUser = async () => {
    const cand = createUserConfirmCand;
    if (!cand) return;
    setCreateUserConfirmCand(null);

    try {
      setCreatingUserId(cand.id);
      const res = await apiClient.post(`/induction/applications/${cand.id}/create-user`, {});
      const pendingMsg = res?.claimRequired
        ? `Candidate account created for ${cand.name} (pending email verification).`
        : `Candidate account linked for ${cand.name}.`;
      setToast({
        type: 'success',
        message: pendingMsg,
      });
      await loadData();
    } catch (err) {
      const msg = err.message || err.error || 'Failed to create user account';
      setToast({ type: 'error', message: typeof msg === 'string' ? msg : JSON.stringify(msg) });
    } finally {
      setCreatingUserId(null);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Candidate',
      sortable: true,
      render: (cand) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{cand.name}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{cand.email}</p>
        </div>
      ),
    },
    {
      key: 'rollNo',
      header: 'Branch & Roll',
      sortable: true,
      render: (cand) => (
        <div>
          <p className="font-mono text-xs text-slate-800 dark:text-slate-200">{cand.rollNo}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{cand.branch}</p>
        </div>
      ),
    },
    {
      key: 'domain',
      header: 'Domain',
      sortable: true,
      render: (cand) => (
        <span className="font-medium text-slate-800 dark:text-slate-200">{cand.domain}</span>
      ),
    },
    {
      key: 'score',
      header: 'Score',
      sortable: true,
      render: (cand) => (
        <span className="font-semibold text-[#1E40AF] dark:text-blue-400">
          {typeof cand.score === 'number' && cand.score > 0
            ? `${cand.score}/100`
            : cand.score || 'Pending'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (cand) => (
        <span
          className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold uppercase ${
            cand.status === 'Selected'
              ? 'badge-opacity-success'
              : cand.status === 'Interviewed'
              ? 'badge-opacity-primary'
              : cand.status === 'Rejected'
              ? 'badge-opacity-danger'
              : 'badge-opacity-warning'
          }`}
        >
          {cand.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      sortable: false,
      className: 'text-right',
      render: (cand) => {
        const isSelected = cand.rawStatus === 'ACCEPTED' || cand.status === 'Selected';
        return (
          <div className="flex items-center justify-end gap-2">
            {isSelected && (
              cand.isUserCreated ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>User Created</span>
                </span>
              ) : isSuperAdmin ? (
                <button
                  type="button"
                  onClick={() => handleCreateUser(cand)}
                  disabled={creatingUserId === cand.id}
                  aria-label="Create User"
                  className="group/btn relative inline-flex items-center justify-center w-7 h-7 rounded bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 text-white shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {creatingUserId === cand.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  <span className="pointer-events-none absolute bottom-full mb-1.5 right-0 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/btn:opacity-100 z-30 border border-transparent dark:border-slate-700">
                    Create User
                  </span>
                </button>
              ) : null
            )}
            <Link
              href={`/induction/evaluation?candidateId=${cand.id}`}
              aria-label="Evaluate Candidate"
              className="group/btn relative inline-flex items-center justify-center w-7 h-7 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-[#1E40AF] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span className="pointer-events-none absolute bottom-full mb-1.5 right-0 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover/btn:opacity-100 z-30 border border-transparent dark:border-slate-700">
                Evaluate Candidate
              </span>
            </Link>
          </div>
        );
      },
    },
  ];

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.INDUCTION_VIEW}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />

        {/* Page Header */}
        <PageHeader
          icon={GraduationCap}
          title="Induction Portal"
          description="Candidate recruitment, selection, and evaluation management."
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadData}
                disabled={isLoading}
                aria-label="Refresh"
                className="group relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                <span className="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 z-20 border border-transparent dark:border-slate-700">
                  Refresh
                </span>
              </button>
              <Link
                href="/induction/evaluation"
                aria-label="Evaluate Candidates"
                className="group relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#1E40AF] dark:bg-blue-600 hover:bg-[#1E3A8A] dark:hover:bg-blue-500 text-white shadow-xs transition-colors"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span className="pointer-events-none absolute -bottom-8 right-0 whitespace-nowrap rounded-md bg-slate-900 dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 z-20 border border-transparent dark:border-slate-700">
                  Evaluate Candidates
                </span>
              </Link>
            </div>
          }
        />

        {/* Optional Error Banner */}
        {error && (
          <div className="p-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-md flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <CardWrapper className="p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Applicants
              </span>
              <Users className="w-4 h-4 text-[#1E40AF] dark:text-blue-400" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">
              {isLoading ? '...' : stats.total}
            </div>
          </CardWrapper>

          <CardWrapper className="p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Interviewed
              </span>
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-amber-600 dark:text-amber-400">
              {isLoading ? '...' : stats.interviewed}
            </div>
          </CardWrapper>

          <CardWrapper className="p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Selected
              </span>
              <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {isLoading ? '...' : stats.selected}
            </div>
          </CardWrapper>

          <CardWrapper className="p-3.5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Induction Settings
              </span>
              <Sliders className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            </div>
            <Link
              href="/induction/settings"
              className="group/arrow mt-1.5 text-xs font-semibold text-[#1E40AF] dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <span>Manage Criteria</span>
              <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover/arrow:opacity-100 group-hover/arrow:translate-x-0 transition-all duration-150" />
            </Link>
          </CardWrapper>
        </div>

        {/* Candidate Selection Records Table */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Candidate Selection Records
            </h2>
            <Link
              href="/induction/evaluation"
              className="text-xs text-[#1E40AF] dark:text-blue-400 font-semibold hover:underline"
            >
              Evaluation Portal &rarr;
            </Link>
          </div>

          <DataTable
            data={candidates}
            columns={columns}
            searchPlaceholder="Search candidates by name, roll, domain, or branch..."
            defaultPageSize={10}
            pageSizeOptions={[10, 25, 50, 100]}
            emptyMessage={
              isLoading ? 'Loading candidates...' : 'No candidate records found.'
            }
            serverSide={{
              total: totalCandidates,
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
                const mappedKey =
                  key === 'name' || key === 'priority' || key === 'createdAt'
                    ? key
                    : 'createdAt';
                setSortBy(mappedKey);
                setSortOrder(direction);
                setPage(1);
              },
            }}
          />

        </div>

        <ConfirmModal
          isOpen={Boolean(createUserConfirmCand)}
          onClose={() => setCreateUserConfirmCand(null)}
          onConfirm={confirmCreateUser}
          title="Create Candidate Account"
          message={`Create a candidate account for "${createUserConfirmCand?.name}" (${createUserConfirmCand?.email})? They will receive an email verification link and will not be added to Team Members automatically.`}
          confirmText="Create User"
          variant="primary"
        />
      </div>
    </ProtectedRoute>
  );
}
