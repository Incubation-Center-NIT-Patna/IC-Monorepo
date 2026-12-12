'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import Toast from '@/components/Common/Toast';
import TableActionButton from '@/components/Common/TableActionButton';
import PageHeader from '@/components/common/PageHeader';
import { Button, Input, Badge, Card, ConfirmModal } from '@/components/ui';
import apiClient from '@/lib/api';
import TeamService from '@/services/admin/teamService';
import {
  Shield,
  UserPlus,
  UserCheck,
  Ban,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  Save,
  Loader2,
  AlertCircle,
  Users2,
} from '@/components/icons';

const formatTeamName = (name) =>
  name === 'Executive & Global Leadership' ? 'Executive' : name;

export default function UserRoleManagementPage() {
  const { currentUser, canAddUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [availableTeams, setAvailableTeams] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  // Detailed View Modal
  const [detailUser, setDetailUser] = useState(null);

  // Confirm Modals
  const [toast, setToast] = useState(null);
  const [banConfirmUser, setBanConfirmUser] = useState(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState(null);
  const [memberRequests, setMemberRequests] = useState([]);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    teamId: '',
  });

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [usersRes, teamsRes, requestsList] = await Promise.all([
        apiClient.get('/users?limit=100'),
        TeamService.getTeams().catch(() => []),
        TeamService.getMemberRequests({ status: 'PENDING' }).catch(() => []),
      ]);

      setUsers(usersRes?.users || []);
      setAvailableTeams(teamsRes || []);
      setMemberRequests(requestsList || []);
    } catch (err) {
      console.error('Failed to load user management data:', err);
      setToast({
        type: 'error',
        message: 'Failed to load user data. Please ensure you have sufficient permissions.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleApproveMemberRequest = async (requestId) => {
    setProcessingRequestId(requestId);
    try {
      const res = await TeamService.approveMemberRequest(requestId);
      setToast({ type: 'success', message: res?.message || 'Request approved.' });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to approve request.',
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  const handleRejectMemberRequest = async (requestId) => {
    setProcessingRequestId(requestId);
    try {
      const res = await TeamService.rejectMemberRequest(requestId);
      setToast({ type: 'success', message: res?.message || 'Request rejected.' });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to reject request.',
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    setModalError('');
    setFormData({
      name: '',
      email: '',
      teamId: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (user) => {
    setEditingUser(user);
    setModalError('');
    const singleTeamId = user.team?.id || user.teams?.[0]?.id || '';
    setFormData({
      name: user.name || '',
      email: user.email || '',
      teamId: singleTeamId,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');

    if (!formData.teamId) {
      setModalError('Please assign a team for the user.');
      return;
    }

    setModalLoading(true);

    try {
      const payload = {
        name: formData.name.trim(),
        teamId: formData.teamId || null,
      };

      if (editingUser) {
        await apiClient.put(`/users/${editingUser.id}`, payload);
        setToast({ type: 'success', message: `Updated ${formData.name} successfully.` });
      } else {
        await apiClient.post('/users', {
          ...payload,
          email: formData.email.trim(),
        });
        setToast({
          type: 'success',
          message: `User ${formData.email} registered. They may now sign in using Google OAuth.`,
        });
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Operation failed';
      setModalError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setModalLoading(false);
    }
  };

  const confirmToggleBan = async () => {
    const user = banConfirmUser;
    if (!user) return;
    setBanConfirmUser(null);

    try {
      if (user.banned) {
        await apiClient.delete(`/users/${user.id}/ban`);
        setToast({ type: 'success', message: `Unsuspended ${user.name || user.email}.` });
      } else {
        await apiClient.post(`/users/${user.id}/ban`, { reason: 'Suspended by admin' });
        setToast({ type: 'success', message: `Suspended ${user.name || user.email}.` });
      }
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.error || 'Failed to update suspension status',
      });
    }
  };

  const confirmDeleteUser = async () => {
    const user = deleteConfirmUser;
    if (!user) return;
    setDeleteConfirmUser(null);

    try {
      await apiClient.delete(`/users/${user.id}`);
      setToast({ type: 'success', message: `Deleted ${user.name || user.email}.` });
      if (detailUser?.id === user.id) setDetailUser(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.response?.data?.error || 'Failed to delete user',
      });
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (user) => {
        const isCurrent = user.id === currentUser?.id;
        return (
          <div className="flex items-center gap-2.5">
            {user.image ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.image}
                alt={user.name || 'User'}
                className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-800 shrink-0"
              />
            ) : (
              <span className="w-8 h-8 rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                {user.name?.[0] || user.email?.[0] || 'U'}
              </span>
            )}
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <span>{user.name || 'Unnamed'}</span>
              {isCurrent && <Badge variant="blue" size="xs">You</Badge>}
            </div>
          </div>
        );
      },
    },
    {
      key: 'email',
      header: 'Email',
      sortable: true,
      render: (user) => (
        <span className="text-xs text-slate-600 dark:text-slate-400">{user.email}</span>
      ),
    },
    {
      key: 'team',
      header: 'Team',
      sortable: false,
      render: (user) => {
        const team = user.team || user.teams?.[0];
        if (!team) {
          return <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">Unassigned</span>;
        }
        return (
          <Badge variant="blue" size="xs">
            {formatTeamName(team.name)}
          </Badge>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (user) =>
        user.banned ? (
          <Badge variant="rose" icon={Ban}>
            Suspended
          </Badge>
        ) : (
          <Badge variant="emerald" icon={CheckCircle2}>
            Active
          </Badge>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      sortable: false,
      className: 'text-center',
      render: (user) => {
        const isCurrent = user.id === currentUser?.id;
        return (
          <div
            className="flex items-center justify-center gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <TableActionButton
              icon={Edit2}
              label="Edit"
              onClick={() => handleOpenEdit(user)}
            />
            {!isCurrent && (
              <>
                <TableActionButton
                  icon={user.banned ? UserCheck : Ban}
                  label={user.banned ? 'Unsuspend' : 'Suspend'}
                  tone={user.banned ? 'success' : 'warning'}
                  onClick={() => setBanConfirmUser(user)}
                />
                <TableActionButton
                  icon={Trash2}
                  label="Delete"
                  tone="danger"
                  onClick={() => setDeleteConfirmUser(user)}
                />
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_USERS}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />

        {/* Page Header */}
        <PageHeader
          icon={Shield}
          title="Users"
          description="Manage user accounts, assigned teams, and roles."
          actionText={canAddUser ? 'Add User' : undefined}
          actionIcon={canAddUser ? UserPlus : undefined}
          onAction={canAddUser ? handleOpenAdd : undefined}
        />

        {memberRequests.length > 0 && (
          <Card
            padding="p-0"
            className="overflow-hidden border border-slate-200 dark:border-[#1B202C] rounded-lg"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1B202C] flex items-center justify-between bg-slate-50/80 dark:bg-[#07090E]">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Pending Team Member Requests ({memberRequests.length})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Approve or reject user add/delete requests from Team Leads &amp; Co-Leads
              </span>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1B202C]">
              {memberRequests.map((req) => {
                const isDelete = req.type === 'DELETE_MEMBER' || req.type === 'REMOVE_MEMBER';
                const isCreateNew = req.type === 'ADD_NEW' || req.type === 'CREATE_AND_ADD_MEMBER';
                const targetLabel =
                  req.targetUser?.name ||
                  req.targetUser?.email ||
                  req.payload?.name ||
                  req.payload?.email ||
                  'Member';
                const targetEmail = req.targetUser?.email || req.payload?.email;
                const positionLabel = req.payload?.position;
                const busy = processingRequestId === req.id;

                return (
                  <div
                    key={req.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#0B0D13]"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={isDelete ? 'red' : 'emerald'} size="xs">
                          {isDelete
                            ? 'Delete Member'
                            : isCreateNew
                              ? 'New User + Add'
                              : 'Add Member'}
                        </Badge>
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {targetLabel}
                        </span>
                        {targetEmail && targetEmail !== targetLabel && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            ({targetEmail})
                          </span>
                        )}
                        <Badge variant="blue" size="xs">
                          {formatTeamName(req.team?.name || 'Team')}
                        </Badge>
                        {positionLabel && !isDelete && (
                          <Badge variant="slate" size="xs">
                            {positionLabel}
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Requested by {req.requestedBy?.name || req.requestedBy?.email || 'Team Lead'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleApproveMemberRequest(req.id)}
                      >
                        {busy ? 'Processing...' : 'Approve'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleRejectMemberRequest(req.id)}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* User Data Table */}
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 dark:text-slate-300 bg-white dark:bg-[#0B0D13] rounded-md border border-slate-200 dark:border-[#1B202C] shadow-xs flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#1E40AF] dark:text-blue-400" />
            <p className="text-xs">Loading registered users...</p>
          </div>
        ) : (
          <DataTable
            data={users}
            columns={columns}
            searchPlaceholder="Search by name or email..."
            searchKeys={['name', 'email']}
            defaultPageSize={10}
            pageSizeOptions={[10, 25, 50]}
            onRowClick={(user) => setDetailUser(user)}
            emptyMessage="No registered users found."
          />
        )}

        {/* Modal: Detailed User View */}
        {detailUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80">
            <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg bg-white dark:bg-[#0E131D] opacity-100 border border-slate-200 dark:border-[#28354E] shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] overflow-hidden font-sans">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E273B] bg-slate-50/70 dark:bg-[#090D14] flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  {detailUser.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={detailUser.image}
                      alt={detailUser.name || 'User'}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <span className="w-11 h-11 rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-base shrink-0">
                      {detailUser.name?.[0] || detailUser.email?.[0] || 'U'}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {detailUser.name || 'Unnamed User'}
                      </h3>
                      {detailUser.banned ? (
                        <Badge variant="rose" size="xs" icon={Ban}>
                          Suspended
                        </Badge>
                      ) : (
                        <Badge variant="emerald" size="xs" icon={CheckCircle2}>
                          Active
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{detailUser.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailUser(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                {/* Suspension Alert if Banned */}
                {detailUser.banned && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 flex items-start gap-2.5">
                    <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="font-bold">Account Suspended</div>
                      <div className="text-[11px] text-rose-700 dark:text-rose-300/90 mt-0.5">
                        {detailUser.bannedReason || 'Suspended by administrator'}
                        {detailUser.bannedAt
                          ? ` · ${new Date(detailUser.bannedAt).toLocaleDateString()}`
                          : ''}
                      </div>
                    </div>
                  </div>
                )}

                {/* Profile & Account Details Grid */}
                <div>
                  <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                    Profile &amp; Account Information
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/70">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Email</div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 break-all">
                        {detailUser.email}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/70">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Department
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {detailUser.department || (
                          <span className="text-slate-400 dark:text-slate-500 font-normal italic">Not specified</span>
                        )}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/70">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Post
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {(detailUser.post && detailUser.post.toLowerCase() !== 'super admin'
                          ? detailUser.post
                          : null) ||
                          detailUser.team?.position ||
                          'Member'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/70">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Account Source &amp; Joined
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        {detailUser.creationSource === 'induction'
                          ? 'Induction Selection'
                          : 'Manual Admin'}
                        {detailUser.createdAt
                          ? ` · ${new Date(detailUser.createdAt).toLocaleDateString()}`
                          : ''}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bio & Social Links (if present) */}
                {(detailUser.bio ||
                  detailUser.linkedin ||
                  detailUser.github ||
                  detailUser.instagram) && (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2.5">
                    {detailUser.bio && (
                      <div>
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                          Bio
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{detailUser.bio}</p>
                      </div>
                    )}
                    {(detailUser.linkedin || detailUser.github || detailUser.instagram) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {detailUser.linkedin && (
                          <a
                            href={detailUser.linkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-[11px] font-semibold text-[#1E40AF] dark:text-blue-400"
                          >
                            LinkedIn
                          </a>
                        )}
                        {detailUser.github && (
                          <a
                            href={detailUser.github}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                          >
                            GitHub
                          </a>
                        )}
                        {detailUser.instagram && (
                          <a
                            href={detailUser.instagram}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                          >
                            Instagram
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Team & Roles Section */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Assigned Team */}
                  <div className="p-4 rounded-xl border border-blue-100 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-500/10 space-y-2">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Users2 className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400" />
                      Team
                    </span>
                    {detailUser.team ? (
                      <div className="font-bold text-slate-900 dark:text-white text-sm">
                        {formatTeamName(detailUser.team.name)}
                      </div>
                    ) : (
                      <p className="text-slate-400 dark:text-slate-500 italic">Not assigned to any team.</p>
                    )}
                  </div>

                  {/* Assigned Roles */}
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-2.5">
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      Roles
                    </span>
                    {(detailUser.roles || []).length === 0 ? (
                      <p className="text-slate-400 dark:text-slate-500 italic">No roles assigned.</p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {detailUser.roles.map((r) => (
                          <Badge key={r.id} variant="emerald" size="xs">
                            {r.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {detailUser.id !== currentUser?.id && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className={
                          detailUser.banned
                            ? 'text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                            : 'text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                        }
                        onClick={() => {
                          const target = detailUser;
                          setDetailUser(null);
                          setBanConfirmUser(target);
                        }}
                      >
                        {detailUser.banned ? 'Unsuspend' : 'Suspend'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/30 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                        onClick={() => {
                          const target = detailUser;
                          setDetailUser(null);
                          setDeleteConfirmUser(target);
                        }}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDetailUser(null)}
                  >
                    Close
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const target = detailUser;
                      setDetailUser(null);
                      handleOpenEdit(target);
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Add or Edit User */}
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80">
            <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-lg bg-white dark:bg-[#0E131D] opacity-100 border border-slate-200 dark:border-[#28354E] shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] overflow-hidden font-sans">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/70">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      {editingUser ? 'Edit User' : 'Create New User'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {editingUser
                        ? 'Update user details and assigned team.'
                        : 'Enter user details and assign a team.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">

              {modalError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                <div>
                  <Input
                    label="Full Name"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Madhukar Kumar"
                  />
                </div>

                <div>
                  <Input
                    label="Google Email Address"
                    type="email"
                    required
                    disabled={Boolean(editingUser)}
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="user@gmail.com or user@nitp.ac.in"
                  />
                </div>

                {/* Single Team Assignment */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Team <span className="text-red-500">*</span>
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Assign the user to a team.
                  </p>
                  <select
                    required
                    value={formData.teamId}
                    onChange={(e) => setFormData({ ...formData, teamId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                  >
                    <option value="">Select a team...</option>
                    {availableTeams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {formatTeamName(team.name)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsModalOpen(false)}
                    disabled={modalLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={modalLoading}
                  >
                    {modalLoading
                      ? 'Saving...'
                      : editingUser
                        ? 'Save'
                        : 'Create User'}
                  </Button>
                </div>
              </form>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(banConfirmUser)}
          onClose={() => setBanConfirmUser(null)}
          onConfirm={confirmToggleBan}
          title={banConfirmUser?.banned ? 'Unsuspend User' : 'Suspend User'}
          message={
            banConfirmUser?.banned
              ? `Restore access for "${banConfirmUser?.name || banConfirmUser?.email}"?`
              : `Suspend "${banConfirmUser?.name || banConfirmUser?.email}" and revoke their active sessions?`
          }
          confirmText={banConfirmUser?.banned ? 'Unsuspend User' : 'Suspend User'}
          variant={banConfirmUser?.banned ? 'primary' : 'danger'}
        />

        <ConfirmModal
          isOpen={Boolean(deleteConfirmUser)}
          onClose={() => setDeleteConfirmUser(null)}
          onConfirm={confirmDeleteUser}
          title="Delete User"
          message={`Permanently delete "${deleteConfirmUser?.name || deleteConfirmUser?.email}"? This action cannot be undone.`}
          confirmText="Delete User"
          variant="danger"
        />
      </div>
    </ProtectedRoute>
  );
}
