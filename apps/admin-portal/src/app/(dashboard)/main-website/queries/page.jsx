'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ContentService } from '@/services/main-website/contentService';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import PageHeader from '@/components/Common/PageHeader';
import Toast from '@/components/Common/Toast';
import { Button, Badge, ConfirmModal } from '@/components/ui';
import {
  Inbox,
  Trash2,
  Mail,
  User,
  Clock,
  X,
  Building2,
} from '@/components/icons';

function formatSubmittedAt(value, fallback = 'Recent') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function IncubationQueriesPage() {
  const [queries, setQueries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedQuery, setSelectedQuery] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [isSavingReply, setIsSavingReply] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [pendingStatus, setPendingStatus] = useState(null);
  const [toast, setToast] = useState(null);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const items = await ContentService.getItems('queries');
      setQueries(items || []);
    } catch (err) {
      console.error('Failed to load queries:', err);
      setToast({ type: 'error', message: err?.message || 'Failed to load inquiries.' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleOpenQuery = (query) => {
    setSelectedQuery(query);
    setReplyText(query?.reply || '');
  };

  const handleSaveReply = async () => {
    if (!selectedQuery) return;
    try {
      setIsSavingReply(true);
      const nextStatus = selectedQuery.status === 'New' ? 'Contacted' : selectedQuery.status;
      const updated = await ContentService.updateItem('queries', selectedQuery.id, {
        reply: replyText.trim(),
        status: nextStatus,
      });
      await loadData();
      setSelectedQuery((prev) =>
        prev
          ? {
              ...prev,
              reply: replyText.trim(),
              status: nextStatus,
              repliedAt: updated?.repliedAt || new Date().toISOString(),
            }
          : null
      );
    } catch (err) {
      console.error('Failed to save reply:', err);
    } finally {
      setIsSavingReply(false);
    }
  };

  const handleUpdateStatus = async (id, newStatus) => {
    try {
      await ContentService.updateItem('queries', id, { status: newStatus });
      await loadData();
      if (selectedQuery && selectedQuery.id === id) {
        setSelectedQuery((prev) => (prev ? { ...prev, status: newStatus } : null));
      }
      setToast({ type: 'success', message: `Inquiry status updated to ${newStatus}.` });
    } catch (err) {
      setToast({ type: 'error', message: err?.message || 'Failed to update inquiry status.' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    try {
      await ContentService.deleteItem('queries', deleteId);
      await loadData();
      if (selectedQuery && selectedQuery.id === deleteId) {
        setSelectedQuery(null);
      }
      setToast({ type: 'success', message: 'Inquiry deleted.' });
    } catch (err) {
      setToast({ type: 'error', message: err?.message || 'Failed to delete inquiry.' });
    } finally {
      setDeleteId(null);
    }
  };

  const statusFilteredQueries = queries.filter(
    (q) => statusFilter === 'All' || q.status === statusFilter
  );

  const getStatusBadgeVariant = (status) => {
    switch (status) {
      case 'New':
        return 'amber';
      case 'Contacted':
        return 'blue';
      case 'Reviewed':
        return 'emerald';
      case 'Archived':
        return 'slate';
      default:
        return 'slate';
    }
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_QUERIES}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />
        {/* Page Header */}
        <PageHeader
          icon={Inbox}
          title="Inquiries"
          description="Track and process startup incubation applications and contact form submissions."
        />

        {/* Paginated Inquiries DataTable */}
        <DataTable
          data={statusFilteredQueries}
          onRowClick={(query) => handleOpenQuery(query)}
          filterControl={
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-[#263047] bg-white dark:bg-[#0B0D13] text-slate-800 dark:text-white focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 cursor-pointer"
            >
              {['All', 'New', 'Contacted', 'Reviewed', 'Archived'].map((status) => (
                <option key={status} value={status} className="bg-white dark:bg-[#0B0D13]">
                  {status === 'All' ? 'All Statuses' : status}
                </option>
              ))}
            </select>
          }
          columns={[
            {
              key: 'name',
              header: 'Founder',
              sortable: true,
              render: (query) => (
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                    <User className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0" />
                    <span>{query.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-300 font-normal flex items-center gap-1 mt-0.5">
                    <Mail className="w-3 h-3 text-slate-400 dark:text-slate-400 shrink-0" />
                    <span>{query.email}</span>
                  </div>
                </div>
              ),
            },
            {
              key: 'domain',
              header: 'Domain',
              sortable: true,
              render: (query) => (
                <div className="flex items-center gap-1 font-semibold text-slate-800 dark:text-white">
                  <Building2 className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400 shrink-0" />
                  <span>{query.domain || 'General Query'}</span>
                </div>
              ),
            },
            {
              key: 'stage',
              header: 'Stage',
              sortable: true,
              render: (query) => (
                <span className="bg-slate-100 dark:bg-[#121622] px-2 py-0.5 rounded border border-slate-200 dark:border-[#263047] text-[10px] font-medium text-slate-700 dark:text-slate-200">
                  {query.stage || 'Concept'}
                </span>
              ),
            },
            {
              key: 'message',
              header: 'Message',
              sortable: false,
              render: (query) => (
                <p className="line-clamp-2 leading-relaxed text-[11px] text-slate-600 dark:text-slate-300 max-w-xs">
                  {query.message}
                </p>
              ),
            },
            {
              key: 'submittedAt',
              header: 'Submitted',
              sortable: true,
              render: (query) => (
                <div className="flex items-center gap-1 text-slate-500 dark:text-slate-300 text-[11px] whitespace-nowrap">
                  <Clock className="w-3 h-3 text-slate-400 dark:text-slate-400" />
                  <span>{formatSubmittedAt(query.submittedAt, 'Recent')}</span>
                </div>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              sortable: true,
              render: (query) => (
                <Badge variant={getStatusBadgeVariant(query.status)}>
                  {query.status}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              className: 'text-right',
              render: (query) => (
                <div className="inline-flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Trash2}
                    title="Delete"
                    className="hover:bg-rose-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-red-400"
                    onClick={() => setDeleteId(query.id)}
                  />
                </div>
              ),
            },
          ]}
          searchPlaceholder="Search founder, email, domain..."
          searchKeys={['name', 'email', 'domain', 'message', 'status']}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50]}
          emptyMessage={isLoading ? 'Loading inquiries...' : 'No incubation inquiries found.'}
        />

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleConfirmDelete}
          title="Delete Incubation Query"
          message="Are you sure you want to permanently delete this inquiry?"
        />

        {/* Status Change Confirmation Modal */}
        <ConfirmModal
          isOpen={!!pendingStatus}
          onClose={() => setPendingStatus(null)}
          onConfirm={async () => {
            if (!pendingStatus) return;
            await handleUpdateStatus(pendingStatus.id, pendingStatus.status);
            setPendingStatus(null);
          }}
          title="Confirm Status Update"
          message={`Are you sure you want to change this inquiry's status to "${pendingStatus?.status}"?`}
          confirmText="Confirm"
          variant="primary"
        />

        {/* Full Details Modal */}
        {selectedQuery && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] p-6 shadow-xl space-y-5 animate-in zoom-in-95 font-sans">
              {/* Header */}
              <div className="flex items-start justify-between pb-3 border-b border-slate-200 dark:border-[#1B202C]">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{selectedQuery.name}</h2>
                    <Badge variant={getStatusBadgeVariant(selectedQuery.status)}>
                      {selectedQuery.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Submitted on {formatSubmittedAt(selectedQuery.submittedAt, 'N/A')}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedQuery(null)}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Grid Metadata */}
              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 dark:bg-slate-900/70 p-4 rounded-md border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase tracking-wider font-bold mb-0.5">
                    Email Address
                  </span>
                  <a
                    href={`mailto:${selectedQuery.email}`}
                    className="text-[#1E40AF] dark:text-blue-400 font-semibold hover:underline"
                  >
                    {selectedQuery.email}
                  </a>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase tracking-wider font-bold mb-0.5">
                    Phone Contact
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">{selectedQuery.phone || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase tracking-wider font-bold mb-0.5">
                    Startup Domain
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">{selectedQuery.domain || 'General'}</span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase tracking-wider font-bold mb-0.5">
                    Current Stage
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">{selectedQuery.stage || 'Initial Idea'}</span>
                </div>
              </div>

              {/* Full Message */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">Complete Inquiry Message</span>
                <div className="p-4 bg-slate-50 dark:bg-slate-900/70 rounded-md border border-slate-200 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto font-sans">
                  {selectedQuery.message}
                </div>
              </div>

              {/* Admin Reply / Response Notes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">Response / Admin Notes</span>
                  {selectedQuery.repliedAt && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                      Last updated {new Date(selectedQuery.repliedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write your response or follow-up notes for this inquiry..."
                  className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 focus:bg-white dark:focus:bg-[#111827] focus:border-[#1E40AF] dark:focus:border-blue-500 focus:outline-none text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="xs"
                    onClick={handleSaveReply}
                    disabled={isSavingReply}
                  >
                    {isSavingReply ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </div>

              {/* Status Action Buttons */}
              <div className="pt-4 border-t border-slate-200 dark:border-[#1B202C] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-300 font-semibold">Update Query Status:</span>
                <div className="flex items-center gap-1.5">
                  {[
                    { value: 'Contacted', label: 'Contacted' },
                    { value: 'Reviewed', label: 'Reviewed' },
                    { value: 'Archived', label: 'Archive' },
                  ].map((opt) => (
                    <Button
                      key={opt.value}
                      variant={selectedQuery.status === opt.value ? 'primary' : 'outline'}
                      size="xs"
                      disabled={selectedQuery.status === opt.value}
                      onClick={() =>
                        setPendingStatus({ id: selectedQuery.id, status: opt.value })
                      }
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
