'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import PageHeader from '@/components/common/PageHeader';
import Toast from '@/components/Common/Toast';
import TableActionButton from '@/components/Common/TableActionButton';
import { Button, Input, Badge, Card, ConfirmModal } from '@/components/ui';
import apiClient from '@/lib/api';
import TeamService from '@/services/admin/teamService';
import {
  Users,
  Users2,
  Shield,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  X,
  Save,
  Loader2,
  AlertCircle,
  RefreshCw,
  Search,
  Image as ImageIcon,
  Bell,
  CalendarDays,
  Rocket,
  Mic,
  Inbox,
  ClipboardCheck,
  Activity,
  Eye,
} from '@/components/icons';

const TEAM_SECTIONS = [
  { id: 'ALL', label: 'All Teams' },
  { id: 'OPERATIONAL', label: 'Operational' },
  { id: 'GLOBAL', label: 'Executive' },
  { id: 'FACULTY', label: 'Faculty Team' },
];

const POSITION_PRESETS = {
  OPERATIONAL: ['Lead', 'Co-Lead', 'Member'],
  GLOBAL: [
    'President',
    'Vice President',
    'Secretary',
    'Club Secretary',
    'Joint Secretary',
    'Treasurer',
    'Coordinator',
    'Co-Coordinator',
    'Member',
  ],
  FACULTY: ['Professor-In-Charge', 'Faculty Advisor', 'Faculty Mentor', 'Member'],
};

const TEAM_ADMIN_POSITIONS = new Set([
  'lead',
  'co-lead',
  'colead',
  'president',
  'vice president',
  'secretary',
  'club secretary',
  'joint secretary',
  'treasurer',
  'coordinator',
  'co-coordinator',
  'professor-in-charge',
  'faculty advisor',
]);

const RESOURCE_ACCESS_OPTIONS = [
  {
    id: 'induction',
    label: 'Induction Services',
    icon: ClipboardCheck,
    keys: [
      'induction_application:read:any',
      'induction_application:update:any',
      'induction_evaluation:read:any',
      'induction_evaluation:create:any',
      'induction_evaluation:update:any',
      'induction_interview:assign:any',
      'induction_settings:read:any',
      'induction_settings:update:any',
      'induction_account:read:any',
      'induction_account:create:any',
      'induction_account:update:any',
    ],
  },
  {
    id: 'inquiries',
    label: 'Inquiries',
    icon: Inbox,
    keys: ['cms_queries:manage:any'],
  },
  {
    id: 'notices_faqs',
    label: 'Notices + FAQs',
    icon: Bell,
    keys: ['cms_notices:manage:any', 'cms_faqs:manage:any'],
  },
  {
    id: 'incubations',
    label: 'Incubations',
    icon: Rocket,
    keys: ['cms_incubations:manage:any'],
  },
  {
    id: 'talks',
    label: 'Entrepreneurship Talks',
    icon: Mic,
    keys: ['cms_talks:manage:any'],
  },
  {
    id: 'events',
    label: 'Events',
    icon: CalendarDays,
    keys: ['cms_events:manage:any'],
  },
  {
    id: 'gallery',
    label: 'Gallery',
    icon: ImageIcon,
    keys: ['cms_gallery:manage:any'],
  },
];

function getTeamResourceLabels(teamPermissions = []) {
  const keys = new Set(teamPermissions.map((p) => p.key));
  return RESOURCE_ACCESS_OPTIONS.filter((opt) =>
    opt.keys.some((k) => keys.has(k))
  ).map((opt) => opt.label);
}

export default function TeamsManagementPage() {
  const router = useRouter();
  const { currentUser, isSuperAdmin, hasPermission } = useAuth();
  const canManageAllTeams = isSuperAdmin;
  const [teams, setTeams] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [allRoles, setAllRoles] = useState([]);
  const [overview, setOverview] = useState(null);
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

  const [deleteConfirmTeam, setDeleteConfirmTeam] = useState(null);
  const [memberRequests, setMemberRequests] = useState([]);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [teamsList, usersRes, rolesRes, overviewRes, requestsList] = await Promise.all([
        TeamService.getTeams(),
        canManageAllTeams
          ? apiClient.get('/users?limit=100').catch(() => ({ users: [] }))
          : Promise.resolve({ users: [] }),
        canManageAllTeams
          ? apiClient.get('/roles').catch(() => ({ roles: [] }))
          : Promise.resolve({ roles: [] }),
        TeamService.getOverview().catch(() => null),
        isSuperAdmin
          ? TeamService.getMemberRequests({ status: 'PENDING' }).catch(() => [])
          : Promise.resolve([]),
      ]);
      setTeams(Array.isArray(teamsList) ? teamsList : teamsList?.teams || []);
      setAllUsers(usersRes?.users || []);
      setAllRoles(rolesRes?.roles || []);
      if (overviewRes) setOverview(overviewRes);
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
    if (!isSuperAdmin) {
      const directTeamId = currentUser?.teams?.[0]?.id;
      if (directTeamId) {
        router.replace(`/team-management/${directTeamId}`);
        return;
      }
    }
    loadData();
  }, [isSuperAdmin, currentUser, router, loadData]);

  useEffect(() => {
    if (!isSuperAdmin && !isLoading && teams.length > 0) {
      const myTeam = teams.find((t) =>
        (t.members || []).some((m) => m.id === currentUser?.id)
      ) || teams[0];
      if (myTeam?.id) {
        router.replace(`/team-management/${myTeam.id}`);
      }
    }
  }, [isSuperAdmin, isLoading, teams, currentUser, router]);

  const filteredTeams = teams;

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
    const lead = members.find((m) =>
      ['lead', 'club secretary', 'professor-in-charge'].includes(
        (m.position || '').toLowerCase()
      )
    );
    const coLeads = members.filter((m) =>
      ['co-lead', 'joint secretary', 'coordinator', 'co-coordinator'].includes(
        (m.position || '').toLowerCase()
      )
    );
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
      const leadershipIds = new Set(
        [formData.leadUserId, formData.coLead1UserId, formData.coLead2UserId].filter(
          Boolean
        )
      );

      const preservedMembers = (editingTeam?.members || [])
        .filter(
          (m) =>
            !leadershipIds.has(m.id) &&
            !['lead', 'co-lead'].includes((m.position || '').toLowerCase())
        )
        .map((m) => ({
          userId: m.id,
          position: m.position || 'Member',
        }));

      const leadershipMembers = [];
      if (formData.leadUserId) {
        leadershipMembers.push({ userId: formData.leadUserId, position: 'Lead' });
      }
      if (formData.coLead1UserId) {
        leadershipMembers.push({ userId: formData.coLead1UserId, position: 'Co-Lead' });
      }
      if (formData.coLead2UserId) {
        leadershipMembers.push({ userId: formData.coLead2UserId, position: 'Co-Lead' });
      }

      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        type: formData.type,
        roleIds: formData.roleId ? [formData.roleId] : [],
        members: [...leadershipMembers, ...preservedMembers],
      };

      if (editingTeam) {
        await TeamService.updateTeam(editingTeam.id, payload);
        setToast({
          type: 'success',
          message: `Team "${formData.name}" updated.`,
        });
      } else {
        await TeamService.createTeam(payload);
        setToast({
          type: 'success',
          message: `Team "${formData.name}" created.`,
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

  const handleDeleteTeam = async () => {
    if (!deleteConfirmTeam) return;
    try {
      await TeamService.deleteTeam(deleteConfirmTeam.id);
      setToast({
        type: 'success',
        message: `Team "${deleteConfirmTeam.name}" deleted.`,
      });
      setDeleteConfirmTeam(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.message || 'Failed to delete team.',
      });
      setDeleteConfirmTeam(null);
    }
  };

  const sectionBadge = (type) => {
    if (type === 'GLOBAL') return { label: 'Executive', variant: 'purple' };
    if (type === 'FACULTY') return { label: 'Faculty Team', variant: 'amber' };
    return { label: 'Operational', variant: 'blue' };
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

        {isSuperAdmin && memberRequests.length > 0 && (
          <Card
            padding="p-0"
            className="overflow-hidden border border-slate-200 dark:border-[#1B202C] rounded-lg"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1B202C] flex items-center justify-between bg-slate-50/80 dark:bg-[#07090E]">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                  Pending Member Requests ({memberRequests.length})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Requests submitted by Team Leads &amp; Co-Leads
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
                          {req.team?.name === 'Executive & Global Leadership'
                            ? 'Executive'
                            : req.team?.name || 'Team'}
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

        {/* Teams Tabular View */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-[#0B0D13] rounded-lg border border-slate-200 dark:border-[#1B202C]">
            <Loader2 className="w-8 h-8 animate-spin text-[#1E40AF] dark:text-blue-400" />
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-3 font-semibold">Loading teams...</p>
          </div>
        ) : filteredTeams.length === 0 ? (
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
                  {filteredTeams.map((team) => {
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
                              {team.name === 'Executive & Global Leadership' ? 'Executive' : team.name}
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
                    Team Role (Assigned to Whole Team)
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                    All members of this team inherit this role automatically.
                  </p>
                  <select
                    value={formData.roleId}
                    onChange={(e) => setFormData({ ...formData, roleId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                  >
                    <option value="">No team role selected</option>
                    {allRoles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                        {role.description ? ` — ${role.description}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Team Leadership (1 Lead, 1 Co-Lead, optional Co-Lead 2) */}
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

        <ConfirmModal
          isOpen={Boolean(deleteConfirmTeam)}
          onClose={() => setDeleteConfirmTeam(null)}
          onConfirm={handleDeleteTeam}
          title="Delete Team"
          message={`Are you sure you want to delete "${deleteConfirmTeam?.name}"? Members will lose permissions granted by this team.`}
          confirmText="Delete Team"
          variant="danger"
        />
      </div>
    </ProtectedRoute>
  );
}
