'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import { POSITION_PRESETS, getPositionRank } from '@repo/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import PageHeader from '@/components/Common/PageHeader';
import Toast from '@/components/Common/Toast';
import TableActionButton from '@/components/Common/TableActionButton';
import PendingMemberRequests from '@/components/Common/PendingMemberRequests';
import { Button, Input, Badge, Card } from '@/components/ui';
import apiClient from '@/lib/api';
import TeamService from '@/services/admin/teamService';
import {
  Users2,
  Plus,
  Edit2,
  X,
  Loader2,
  AlertCircle,
  RefreshCw,
} from '@/components/icons';

export default function TeamsManagementPage() {
  const router = useRouter();
  const { currentUser, isSuperAdmin, isLoading: authLoading } = useAuth();
  const hasLoadedRef = useRef(false);
  const canManageAllTeams = isSuperAdmin;
  const [teams, setTeams] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [allRoles, setAllRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Create / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'OPERATIONAL',
    roleId: '',
    leadUserId: '',
    coLead1UserId: '',
    coLead2UserId: '',
  });
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');

  const [memberRequests, setMemberRequests] = useState([]);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [teamsList, usersRes, rolesRes, requestsList] = await Promise.all([
        TeamService.getTeams(),
        canManageAllTeams
          ? apiClient.get('/users?limit=100').catch(() => ({ users: [] }))
          : Promise.resolve({ users: [] }),
        canManageAllTeams
          ? apiClient.get('/roles').catch(() => ({ roles: [] }))
          : Promise.resolve({ roles: [] }),
        isSuperAdmin
          ? TeamService.getMemberRequests({ status: 'PENDING' }).catch(() => [])
          : Promise.resolve([]),
      ]);
      setTeams(Array.isArray(teamsList) ? teamsList : teamsList?.teams || []);
      setAllUsers(usersRes?.users || []);
      setAllRoles(rolesRes?.roles || []);
      setMemberRequests(requestsList || []);
    } catch (err) {
      console.error('Failed to load teams data:', err);
      setToast({ type: 'error', message: 'Failed to load teams and members.' });
    } finally {
      setIsLoading(false);
    }
  }, [canManageAllTeams, isSuperAdmin]);

  const handleApproveMemberRequest = async (requestId) => {
    setProcessingRequestId(requestId);
    try {
      const res = await TeamService.approveMemberRequest(requestId);
      setToast({ type: 'success', message: res?.message || 'Request approved.' });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.message || 'Failed to approve request.',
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
        message: err?.message || 'Failed to reject request.',
      });
    } finally {
      setProcessingRequestId(null);
    }
  };

  useEffect(() => {
    if (authLoading) return;

    if (!isSuperAdmin) {
      const targetTeamId =
        currentUser?.teams?.[0]?.id ||
        (teams.length > 0
          ? (
              teams.find((t) =>
                (t.members || []).some((m) => m.id === currentUser?.id)
              ) || teams[0]
            )?.id
          : null);
      if (targetTeamId) {
        router.replace(`/team-management/${targetTeamId}`);
        return;
      }
    }

    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;
      loadData();
    }
  }, [authLoading, isSuperAdmin, currentUser, teams, router, loadData]);

  const handleOpenCreate = () => {
    setEditingTeam(null);
    setFormData({
      name: '',
      description: '',
      type: 'OPERATIONAL',
      roleId: '',
      leadUserId: '',
      coLead1UserId: '',
      coLead2UserId: '',
    });
    setModalError('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (team) => {
    setEditingTeam(team);
    const members = team.members || [];
    const lead = members.find((m) => getPositionRank(m.position) === 3);
    const coLeads = members.filter((m) => getPositionRank(m.position) === 2);
    setFormData({
      name: team.name || '',
      description: team.description || '',
      type: team.type || 'OPERATIONAL',
      roleId: team.roles?.[0]?.id || '',
      leadUserId: lead?.id || '',
      coLead1UserId: coLeads[0]?.id || '',
      coLead2UserId: coLeads[1]?.id || '',
    });
    setModalError('');
    setIsModalOpen(true);
  };

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setModalError('Team name is required');
      return;
    }

    setModalLoading(true);
    setModalError('');

    try {
      const basePayload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        type: formData.type,
        roleIds: formData.roleId ? [formData.roleId] : [],
      };

      if (editingTeam) {
        const updatePayload = { ...basePayload };
        if (formData.type === 'OPERATIONAL') {
          updatePayload.leadUserId = formData.leadUserId || null;
          updatePayload.coLeadUserIds = [
            formData.coLead1UserId,
            formData.coLead2UserId,
          ].filter(Boolean);
        }
        await TeamService.updateTeam(editingTeam.id, updatePayload);
        setToast({
          type: 'success',
          message: `Team "${formData.name}" updated.`,
        });
      } else {
        const leadershipMembers = [];
        if (formData.type === 'OPERATIONAL') {
          if (formData.leadUserId) {
            leadershipMembers.push({ userId: formData.leadUserId, position: 'Lead' });
          }
          if (formData.coLead1UserId) {
            leadershipMembers.push({ userId: formData.coLead1UserId, position: 'Co-Lead' });
          }
          if (formData.coLead2UserId) {
            leadershipMembers.push({ userId: formData.coLead2UserId, position: 'Co-Lead' });
          }
        }
        await TeamService.createTeam({
          ...basePayload,
          ...(leadershipMembers.length > 0 ? { members: leadershipMembers } : {}),
        });
        setToast({
          type: 'success',
          message: `Team "${formData.name}" created.`,
        });
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      const msg = err?.message || 'Operation failed';
      setModalError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setModalLoading(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TEAMS} allowTeamAdmin>
        <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-[#0B0D13] rounded-lg border border-slate-200 dark:border-[#1B202C]">
          {isLoading || teams.length > 0 || currentUser?.teams?.[0]?.id ? (
            <>
              <Loader2 className="w-8 h-8 animate-spin text-[#1E40AF] dark:text-blue-400" />
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-3 font-semibold">
                Opening your team workspace...
              </p>
            </>
          ) : (
            <>
              <Users2 className="w-10 h-10 text-slate-400 dark:text-slate-500 mb-2" />
              <p className="text-xs text-slate-600 dark:text-slate-200 font-semibold">
                You are not assigned as a Lead or Co-Lead of any team.
              </p>
            </>
          )}
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TEAMS} allowTeamAdmin>
      <div className="space-y-4 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />

        <PageHeader
          icon={Users2}
          title="Teams & Access Management"
          description="Manage teams, members, and access permissions."
          actions={
            <div className="flex items-center gap-2">
              <TableActionButton
                icon={RefreshCw}
                label="Refresh"
                size="md"
                tooltipSide="bottom"
                onClick={loadData}
                disabled={isLoading}
                iconClassName={isLoading ? 'animate-spin' : ''}
              />
              {canManageAllTeams && (
                <TableActionButton
                  icon={Plus}
                  label="Add Team"
                  tone="primary"
                  size="md"
                  tooltipSide="bottom"
                  onClick={() => handleOpenCreate()}
                />
              )}
            </div>
          }
        />

        {isSuperAdmin && (
          <PendingMemberRequests
            requests={memberRequests}
            processingId={processingRequestId}
            subtitle="Requests submitted by Team Leads & Co-Leads"
            onApprove={handleApproveMemberRequest}
            onReject={handleRejectMemberRequest}
          />
        )}

        {/* Teams Tabular View */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-[#0B0D13] rounded-lg border border-slate-200 dark:border-[#1B202C]">
            <Loader2 className="w-8 h-8 animate-spin text-[#1E40AF] dark:text-blue-400" />
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-3 font-semibold">Loading teams...</p>
          </div>
        ) : teams.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-[#0B0D13] rounded-lg border border-slate-200 dark:border-[#1B202C] text-center p-6">
            <Users2 className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-3" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">No teams found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-300 max-w-sm mt-1 mb-4">
              Create a team dynamically to assign members, Leads/Co-Leads, and resource access.
            </p>
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => handleOpenCreate()}
            >
              Create Team
            </Button>
          </div>
        ) : (
          <Card className="bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#07090E] border-b border-slate-200 dark:border-[#1B202C] text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    <th className="py-3 px-4">Team Name</th>
                    <th className="py-3 px-4">Lead</th>
                    <th className="py-3 px-4">Total Members</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1B202C] text-xs">
                  {teams.map((team) => {
                    const members = team.members || [];
                    return (
                      <tr
                        key={team.id}
                        onClick={() => router.push(`/team-management/${team.id}`)}
                        className="hover:bg-slate-50/80 dark:hover:bg-[#121622] transition-colors cursor-pointer group"
                      >
                        <td className="py-3.5 px-4">
                          <div className="min-w-[200px]">
                            <div className="font-bold text-slate-900 dark:text-white text-sm group-hover:text-[#1E40AF] dark:group-hover:text-blue-400 transition-colors">
                              {team.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-300 line-clamp-1">
                              {team.description || 'Click to manage team info & members'}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-xs text-slate-800 dark:text-white font-semibold">
                            {team.leadName || '—'}
                          </div>
                          {team.coLeadName && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-300">
                              Co: {team.coLeadName}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#121622] border border-transparent dark:border-[#263047] text-slate-700 dark:text-white font-bold text-xs">
                            {members.length}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Create / Edit Team Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80">
            <div className="bg-white dark:bg-[#0E131D] opacity-100 rounded-lg shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] w-full max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-[#28354E] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E273B] flex items-center justify-between bg-slate-50/50 dark:bg-[#090D14]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center">
                    <Users2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      {editingTeam ? 'Edit Team' : 'Add Team'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Configure team details, assigned team role, and leadership.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveTeam} className="flex-1 overflow-y-auto p-6 space-y-5">
                {modalError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs rounded-lg flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                {/* 1. Basic Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Team Name <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      type="text"
                      placeholder="e.g. Media Team, Design Team"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Section
                    </label>
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                    >
                      <option value="OPERATIONAL">Operational Team</option>
                      <option value="GLOBAL">Executive</option>
                      <option value="FACULTY">Faculty Team</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Description
                    </label>
                    <Input
                      type="text"
                      placeholder="Brief description of the team's responsibilities"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    />
                  </div>
                </div>

                {/* 2. Team Role (Select Only One) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Team Role
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    Inherited by all team members.
                  </p>
                  <select
                    value={formData.roleId}
                    onChange={(e) => setFormData({ ...formData, roleId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                  >
                    <option value="">No role selected</option>
                    {allRoles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Team Leadership (Operational teams only: 1 Lead, 1 Co-Lead, optional Co-Lead 2) */}
                {formData.type === 'OPERATIONAL' && (
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                      Team Leadership
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Assign 1 Lead and Co-Leads (Co-Lead 2 is optional). Regular members can be added on the team details page.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Team Lead
                      </label>
                      <select
                        value={formData.leadUserId}
                        onChange={(e) =>
                          setFormData({ ...formData, leadUserId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                      >
                        <option value="">Select Lead</option>
                        {allUsers
                          .filter(
                            (u) =>
                              u.id !== formData.coLead1UserId &&
                              u.id !== formData.coLead2UserId
                          )
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name || u.email}
                              {u.team && u.team.id !== editingTeam?.id
                                ? ` (in ${u.team.name})`
                                : ''}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Co-Lead 1
                      </label>
                      <select
                        value={formData.coLead1UserId}
                        onChange={(e) =>
                          setFormData({ ...formData, coLead1UserId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                      >
                        <option value="">Select Co-Lead 1</option>
                        {allUsers
                          .filter(
                            (u) =>
                              u.id !== formData.leadUserId &&
                              u.id !== formData.coLead2UserId
                          )
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name || u.email}
                              {u.team && u.team.id !== editingTeam?.id
                                ? ` (in ${u.team.name})`
                                : ''}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Co-Lead 2 (Optional)
                      </label>
                      <select
                        value={formData.coLead2UserId}
                        onChange={(e) =>
                          setFormData({ ...formData, coLead2UserId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                      >
                        <option value="">Select Co-Lead 2</option>
                        {allUsers
                          .filter(
                            (u) =>
                              u.id !== formData.leadUserId &&
                              u.id !== formData.coLead1UserId
                          )
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name || u.email}
                              {u.team && u.team.id !== editingTeam?.id
                                ? ` (in ${u.team.name})`
                                : ''}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                </div>
                )}

                {/* Footer */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsModalOpen(false)}
                    disabled={modalLoading}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={modalLoading}
                  >
                    {modalLoading
                      ? 'Saving...'
                      : editingTeam
                      ? 'Save'
                      : 'Create Team'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </ProtectedRoute>
  );
}
