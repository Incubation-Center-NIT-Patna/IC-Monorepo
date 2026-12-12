'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PERMISSIONS, getDesignationRank } from '@/constants/rbac';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import PageHeader from '@/components/common/PageHeader';
import Toast from '@/components/Common/Toast';
import TableActionButton from '@/components/Common/TableActionButton';
import { Button, Input, Badge, Card, ConfirmModal } from '@/components/ui';
import apiClient from '@/lib/api';
import TeamService from '@/services/admin/teamService';
import {
  ArrowLeft,
  Users2,
  Shield,
  Trash2,
  X,
  Loader2,
  UserPlus,
  Search,
  RefreshCw,
  AlertCircle,
  Edit2,
  Ban,
  UserCheck,
  CheckCircle2,
  ChevronDown,
} from '@/components/icons';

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

const EXTRA_RESOURCE_OPTIONS = [
  { id: 'cms_gallery', label: 'Gallery' },
  { id: 'cms_notices', label: 'Notices' },
  { id: 'cms_incubations', label: 'Incubation' },
  { id: 'cms_events', label: 'Events' },
  { id: 'cms_talks', label: 'Entrepreneurship Talks' },
  { id: 'cms_faqs', label: 'FAQs' },
  { id: 'cms_queries', label: 'Inquiries' },
  { id: 'induction', label: 'Induction' },
  { id: 'induction_application', label: 'Induction' },
  { id: 'induction_evaluation', label: 'Induction' },
  { id: 'induction_interview', label: 'Induction' },
  { id: 'induction_settings', label: 'Induction' },
  { id: 'induction_account', label: 'Induction' },
];

const IGNORED_RESOURCES = new Set([
  'cms_team',
  'documents',
  'team',
  'teams',
  'user',
  'users',
  'role',
  'roles',
  'settings',
  'activity_log',
]);

const RESOURCE_LABEL_MAP = Object.fromEntries(
  EXTRA_RESOURCE_OPTIONS.map((r) => [r.id, r.label])
);

function getResourceLabel(resource) {
  return (
    RESOURCE_LABEL_MAP[resource] ||
    String(resource || '')
      .replace(/^cms_/, '')
      .replace(/_/g, ' ')
  );
}

function sectionBadge(type) {
  if (type === 'GLOBAL') return { label: 'Executive', variant: 'purple' };
  if (type === 'FACULTY') return { label: 'Faculty Team', variant: 'amber' };
  return { label: 'Operational', variant: 'blue' };
}

export default function TeamDetailPage() {
  const { id: teamId } = useParams();
  const router = useRouter();

  const { currentUser, isSuperAdmin, hasPermission } = useAuth();
  const canManageTeamInfo = isSuperAdmin || hasPermission(PERMISSIONS.MANAGE_TEAMS);
  const [team, setTeam] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [allRoles, setAllRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [memberSearch, setMemberSearch] = useState('');

  // Add Member panel state
  const [showAddForm, setShowAddForm] = useState(false);
  const [addMode, setAddMode] = useState('existing'); // 'existing' | 'new'
  const [addingMember, setAddingMember] = useState(false);
  const [addExistingUserId, setAddExistingUserId] = useState('');
  const [addExistingPosition, setAddExistingPosition] = useState('Member');

  const [newMemberForm, setNewMemberForm] = useState({
    name: '',
    email: '',
    phoneNumber: '',
    department: '',
    post: '',
    position: 'Member',
  });

  // Member Info & Extra Roles modal, Suspend Confirm & Remove Confirm
  const [accessModalMember, setAccessModalMember] = useState(null);
  const [selectedPosition, setSelectedPosition] = useState('Member');
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [rolesDropdownOpen, setRolesDropdownOpen] = useState(false);
  const [savingAccess, setSavingAccess] = useState(false);
  const [suspendConfirmMember, setSuspendConfirmMember] = useState(null);
  const [removeConfirmMember, setRemoveConfirmMember] = useState(null);
  const [memberRequests, setMemberRequests] = useState([]);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  // Edit / Delete Team Info state
  const [isEditTeamOpen, setIsEditTeamOpen] = useState(false);
  const [teamForm, setTeamForm] = useState({
    name: '',
    description: '',
    type: 'OPERATIONAL',
    roleIds: [],
  });
  const [savingTeam, setSavingTeam] = useState(false);
  const [deleteTeamConfirmOpen, setDeleteTeamConfirmOpen] = useState(false);

  const actorTeamMembership = useMemo(
    () => (team?.members || []).find((m) => m.id === currentUser?.id) || null,
    [team, currentUser]
  );
  const actorTeamRank = actorTeamMembership ? getDesignationRank(actorTeamMembership.position) : 0;
  const teamHeldRoleIds = useMemo(
    () => new Set((team?.roles || []).map((r) => r.id)),
    [team]
  );

  const loadData = useCallback(async () => {
    if (!teamId) return;
    setIsLoading(true);
    setError('');
    try {
      const [teamData, availableUsers, rolesRes, requestsList] = await Promise.all([
        TeamService.getTeamById(teamId),
        TeamService.getAvailableUsers(teamId).catch(() => []),
        apiClient.get('/roles').catch(() => ({ roles: [] })),
        TeamService.getMemberRequests({ status: 'PENDING', teamId }).catch(() => []),
      ]);
      if (!teamData) {
        setError('Team not found.');
      } else {
        setTeam(teamData);
      }
      setAllUsers(availableUsers || []);
      setAllRoles(rolesRes?.roles || []);
      setMemberRequests(requestsList || []);
    } catch (err) {
      console.error('Failed to load team details:', err);
      setError(err?.response?.data?.error || err?.message || 'Failed to load team details.');
    } finally {
      setIsLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const members = useMemo(() => team?.members || [], [team]);

  const teamHasFullAccess = useMemo(
    () =>
      (team?.roles || []).some((r) =>
        ['super admin', 'super_admin', 'developer'].includes(
          (r.name || '').trim().toLowerCase()
        )
      ),
    [team]
  );

  const teamResources = useMemo(() => {
    const direct = (team?.permissions || []).map((p) => p.resource).filter(Boolean);
    const fromRoles = (team?.roles || [])
      .flatMap((r) => r.permissions || [])
      .map((p) => p.resource)
      .filter(Boolean);
    const labels = [...direct, ...fromRoles]
      .filter((r) => !IGNORED_RESOURCES.has(r))
      .map((r) => getResourceLabel(r));
    return Array.from(new Set(labels));
  }, [team]);

  const existingMemberIds = useMemo(
    () => new Set(members.map((m) => m.id)),
    [members]
  );

  const nonMembers = useMemo(
    () => allUsers.filter((u) => !existingMemberIds.has(u.id)),
    [allUsers, existingMemberIds]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.position?.toLowerCase().includes(q) ||
        m.department?.toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const positionOptions =
    POSITION_PRESETS[team?.type || 'OPERATIONAL'] || POSITION_PRESETS.OPERATIONAL;

  const handleAddExistingMember = async (e) => {
    e.preventDefault();
    if (!addExistingUserId) return;
    setAddingMember(true);
    try {
      const res = await TeamService.addMembers(teamId, [addExistingUserId], addExistingPosition);
      setAddExistingUserId('');
      setAddExistingPosition('Member');
      setShowAddForm(false);
      setToast({
        type: 'success',
        message: res?.pendingApproval
          ? res.message || 'Member add request submitted for Super Admin approval.'
          : 'Member added to team.',
      });
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to add member.',
      });
    } finally {
      setAddingMember(false);
    }
  };

  const handleCreateAndAddMember = async (e) => {
    e.preventDefault();
    if (!newMemberForm.name.trim() || !newMemberForm.email.trim()) return;
    setAddingMember(true);
    try {
      const res = await TeamService.createAndAddMember(teamId, {
        ...newMemberForm,
        name: newMemberForm.name.trim(),
        email: newMemberForm.email.trim().toLowerCase(),
      });
      setNewMemberForm({
        name: '',
        email: '',
        phoneNumber: '',
        department: '',
        post: '',
        position: 'Member',
      });
      setShowAddForm(false);
      setToast({
        type: 'success',
        message: res?.pendingApproval
          ? res.message || `Request to create and add "${newMemberForm.name.trim()}" submitted for Super Admin approval.`
          : `Member "${newMemberForm.name.trim()}" created and added to ${team.name}.`,
      });
      await loadData();
    } catch (err) {
      const errData = err?.response?.data?.error;
      const msg =
        typeof errData === 'string'
          ? errData
          : errData?.formErrors?.[0] || err?.message || 'Failed to create member.';
      setToast({ type: 'error', message: msg });
    } finally {
      setAddingMember(false);
    }
  };

  const handleToggleSuspendMember = async () => {
    const member = suspendConfirmMember;
    if (!member) return;
    setSuspendConfirmMember(null);
    try {
      if (member.banned) {
        await apiClient.delete(`/users/${member.id}/ban`);
        setToast({ type: 'success', message: `Unsuspended ${member.name || member.email}.` });
      } else {
        await apiClient.post(`/users/${member.id}/ban`, { reason: 'Suspended by admin' });
        setToast({ type: 'success', message: `Suspended ${member.name || member.email}.` });
      }
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to update suspension status.',
      });
    }
  };

  const handleRemoveMember = async () => {
    if (!removeConfirmMember) return;
    try {
      const res = await TeamService.removeMember(teamId, removeConfirmMember.id);
      setToast({
        type: 'success',
        message: res?.pendingApproval
          ? res.message || `Removal request for ${removeConfirmMember.name || removeConfirmMember.email} submitted for Super Admin approval.`
          : `${removeConfirmMember.name || removeConfirmMember.email} removed from team.`,
      });
      setRemoveConfirmMember(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to remove member.',
      });
      setRemoveConfirmMember(null);
    }
  };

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

  const openAdditionalAccessModal = (member) => {
    setAccessModalMember(member);
    setSelectedPosition(member.position || 'Member');
    setRolesDropdownOpen(false);
    const currentIds =
      member.roleIds && member.roleIds.length > 0
        ? member.roleIds
        : allRoles
            .filter((r) => (member.roles || []).includes(r.name))
            .map((r) => r.id);
    setSelectedRoleIds(currentIds);
  };

  const canEditMemberPosition = (member) => {
    if (!member) return false;
    if (isSuperAdmin) return true;
    if (actorTeamRank >= 3) return true;
    if (actorTeamRank === 2) return getDesignationRank(member.position) < actorTeamRank;
    return false;
  };

  const handleSaveAdditionalAccess = async () => {
    if (!accessModalMember) return;
    setSavingAccess(true);
    try {
      const currentPos = accessModalMember.position || 'Member';
      if (selectedPosition !== currentPos && canEditMemberPosition(accessModalMember)) {
        await TeamService.updateMemberPosition(teamId, accessModalMember.id, selectedPosition);
      }
      await TeamService.updateMemberRoles(teamId, accessModalMember.id, selectedRoleIds);
      setToast({
        type: 'success',
        message: `Member details updated for ${accessModalMember.name || accessModalMember.email}.`,
      });
      setAccessModalMember(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message:
          err?.response?.data?.error || err?.message || 'Failed to update member details.',
      });
    } finally {
      setSavingAccess(false);
    }
  };

  const openEditTeamModal = () => {
    if (!team) return;
    setTeamForm({
      name: team.name || '',
      description: team.description || '',
      type: team.type || 'OPERATIONAL',
      roleIds: (team.roles || []).map((r) => r.id),
    });
    setIsEditTeamOpen(true);
  };

  const handleSaveTeamInfo = async (e) => {
    e.preventDefault();
    if (isSuperAdmin && !teamForm.name.trim()) return;
    setSavingTeam(true);
    try {
      const payload = isSuperAdmin
        ? {
            name: teamForm.name.trim(),
            description: teamForm.description.trim(),
            type: teamForm.type,
            roleIds: teamForm.roleIds,
          }
        : {
            description: teamForm.description.trim(),
          };
      await TeamService.updateTeam(teamId, payload);
      setToast({
        type: 'success',
        message: isSuperAdmin
          ? `Team "${teamForm.name.trim()}" updated.`
          : 'Team description updated.',
      });
      setIsEditTeamOpen(false);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to update team info.',
      });
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeam = async () => {
    try {
      await TeamService.deleteTeam(teamId);
      router.push('/team-management');
    } catch (err) {
      setToast({
        type: 'error',
        message: err?.response?.data?.error || err?.message || 'Failed to delete team.',
      });
      setDeleteTeamConfirmOpen(false);
    }
  };

  const secInfo = sectionBadge(team?.type);

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TEAMS} allowTeamAdmin>
      <div className="space-y-4 agy-fade-up">
        <Toast toast={toast} onClose={() => setToast(null)} />

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white dark:bg-[#0B0D13] rounded-xl border border-slate-200 dark:border-[#1B202C]">
            <Loader2 className="w-8 h-8 animate-spin text-[#1E40AF] dark:text-blue-400" />
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-3 font-semibold">Loading team details...</p>
          </div>
        ) : error || !team ? (
          <div className="p-8 bg-white dark:bg-[#0B0D13] rounded-xl border border-rose-200 dark:border-red-500/35 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 dark:text-red-400 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{error || 'Team not found'}</h3>
            <Button variant="outline" size="sm" onClick={() => router.push('/team-management')}>
              Return to Teams Management
            </Button>
          </div>
        ) : (
          <>
            <PageHeader
              icon={Users2}
              title={`Team: ${team.name === 'Executive & Global Leadership' ? 'Executive' : team.name}`}
              description={`Total Members: ${members.length}`}
              actions={
                <div className="flex items-center gap-2">
                  {isSuperAdmin && (
                    <TableActionButton
                      icon={ArrowLeft}
                      label="Back to Teams"
                      size="md"
                      tooltipSide="bottom"
                      onClick={() => router.push('/team-management')}
                    />
                  )}
                  <TableActionButton
                    icon={RefreshCw}
                    label="Refresh"
                    size="md"
                    tooltipSide="bottom"
                    onClick={loadData}
                    disabled={isLoading}
                    iconClassName={isLoading ? 'animate-spin' : ''}
                  />
                  {(isSuperAdmin || actorTeamRank >= 2) && (
                    <TableActionButton
                      icon={Edit2}
                      label={isSuperAdmin ? 'Edit Team' : 'Edit Description'}
                      size="md"
                      tooltipSide="bottom"
                      onClick={openEditTeamModal}
                    />
                  )}
                  {isSuperAdmin && (
                    <TableActionButton
                      icon={Trash2}
                      label="Delete Team"
                      tone="danger"
                      size="md"
                      tooltipSide="bottom"
                      onClick={() => setDeleteTeamConfirmOpen(true)}
                    />
                  )}
                  <TableActionButton
                    icon={UserPlus}
                    label={showAddForm ? 'Close Add Panel' : 'Add Member'}
                    tone="primary"
                    size="md"
                    tooltipSide="bottom"
                    onClick={() => setShowAddForm((prev) => !prev)}
                  />
                </div>
              }
            />

            {/* Team Resource Access + Search Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1 shrink-0">
                  <Shield className="w-3.5 h-3.5 text-[#1E40AF] dark:text-blue-400" />
                  Team Access:
                </span>
                {teamHasFullAccess ? (
                  <Badge variant="emerald" size="xs">
                    All Resources (Full Access)
                  </Badge>
                ) : (team?.roles?.length > 0 || teamResources.length > 0) ? (
                  <>
                    {(team?.roles || []).map((role) => (
                      <Badge key={`role-${role.id}`} variant="purple" size="xs">
                        {role.name}
                      </Badge>
                    ))}
                    {teamResources.map((res) => (
                      <Badge key={res} variant="blue" size="xs">
                        {getResourceLabel(res)}
                      </Badge>
                    ))}
                  </>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                    No team-level resources
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-64 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                />
              </div>
            </div>

            {/* Add / Create Team Member Modal */}
            {showAddForm && (
              <div
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80"
                onClick={() => setShowAddForm(false)}
              >
                <div
                  className="bg-white dark:bg-[#0E131D] rounded-lg shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] w-full max-w-lg max-h-[90vh] flex flex-col border border-slate-200 dark:border-[#28354E] overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E273B] flex items-center justify-between bg-slate-50/70 dark:bg-[#090D14]">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Add Team Member
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Add an existing user or create a new member for {team?.name === 'Executive & Global Leadership' ? 'Executive' : team?.name || 'this team'}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="px-6 pt-4 flex items-center gap-2 border-b border-slate-200 dark:border-[#1B202C] pb-3">
                    <button
                      type="button"
                      onClick={() => setAddMode('existing')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        addMode === 'existing'
                          ? 'bg-[#1E40AF] dark:bg-blue-600 text-white'
                          : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-[#1B202C] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      Add Existing User
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddMode('new')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        addMode === 'new'
                          ? 'bg-[#1E40AF] dark:bg-blue-600 text-white'
                          : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-[#1B202C] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      Create New Member
                    </button>
                  </div>

                  <div className="p-6 overflow-y-auto">
                    {addMode === 'existing' ? (
                      <form onSubmit={handleAddExistingMember} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Select User <span className="text-rose-500">*</span>
                            </label>
                            <select
                              value={addExistingUserId}
                              onChange={(e) => setAddExistingUserId(e.target.value)}
                              required
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B202C] bg-white dark:bg-[#07090E] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                            >
                              <option value="">Choose an existing user...</option>
                              {nonMembers.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name || u.email} ({u.email})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Designation
                            </label>
                            <select
                              value={addExistingPosition}
                              onChange={(e) => setAddExistingPosition(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B202C] bg-white dark:bg-[#07090E] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                            >
                              {positionOptions.map((pos) => (
                                <option key={pos} value={pos}>
                                  {pos}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B202C]">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowAddForm(false)}
                            disabled={addingMember}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={addingMember || !addExistingUserId}
                          >
                            {addingMember ? 'Adding...' : 'Add'}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <form onSubmit={handleCreateAndAddMember} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Full Name <span className="text-rose-500">*</span>
                            </label>
                            <Input
                              type="text"
                              placeholder="e.g. Aarav Sharma"
                              value={newMemberForm.name}
                              onChange={(e) =>
                                setNewMemberForm((f) => ({ ...f, name: e.target.value }))
                              }
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Email <span className="text-rose-500">*</span>
                            </label>
                            <Input
                              type="email"
                              placeholder="aarav@college.edu"
                              value={newMemberForm.email}
                              onChange={(e) =>
                                setNewMemberForm((f) => ({ ...f, email: e.target.value }))
                              }
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Designation
                            </label>
                            <select
                              value={newMemberForm.position}
                              onChange={(e) =>
                                setNewMemberForm((f) => ({ ...f, position: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B202C] bg-white dark:bg-[#07090E] text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                            >
                              {positionOptions.map((pos) => (
                                <option key={pos} value={pos}>
                                  {pos}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                              Department
                            </label>
                            <Input
                              type="text"
                              placeholder="e.g. Computer Science"
                              value={newMemberForm.department}
                              onChange={(e) =>
                                setNewMemberForm((f) => ({ ...f, department: e.target.value }))
                              }
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-[#1B202C]">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setShowAddForm(false)}
                            disabled={addingMember}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            disabled={addingMember}
                          >
                            {addingMember ? 'Creating...' : 'Create'}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            )}

            {memberRequests.length > 0 && (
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
                    {isSuperAdmin
                      ? 'Approve or reject team member changes'
                      : 'Awaiting Super Admin approval'}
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

                        {isSuperAdmin ? (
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
                        ) : (
                          <Badge variant="amber" size="xs">
                            Pending Super Admin
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Team Members Tabular List */}
            <Card className="bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] shadow-2xs overflow-hidden">
              {filteredMembers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-center p-6">
                  <Users2 className="w-10 h-10 text-slate-300 dark:text-slate-600 mb-2" />
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    {members.length === 0 ? 'No members in this team yet' : 'No matching members'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                    Add members to this team to manage their positions and additional resource access.
                  </p>
                  {members.length === 0 && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={UserPlus}
                      onClick={() => setShowAddForm(true)}
                    >
                      Add First Member
                    </Button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                        <th className="py-3 px-4">Member</th>
                        <th className="py-3 px-4">Designation</th>
                        <th className="py-3 px-4">Access Allowed</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                      {filteredMembers.map((member) => {
                        const personalRoles = member.personalRoles || [];
                        return (
                          <tr
                            key={member.id}
                            onClick={() => openAdditionalAccessModal(member)}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <span className="w-8 h-8 rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                  {member.name?.[0] || member.email?.[0] || 'U'}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                                    <span className="truncate">{member.name || 'Unnamed User'}</span>
                                    {member.banned && (
                                      <Badge variant="rose" size="xs" icon={Ban}>
                                        Suspended
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {member.email}
                                  </div>
                                  {(member.department || member.post) && (
                                    <div className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                                      {[member.department, member.post].filter(Boolean).join(' · ')}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <Badge variant="blue" size="xs">
                                {member.position || 'Member'}
                              </Badge>
                            </td>

                            <td className="py-3.5 px-4 max-w-[280px]">
                              <div className="flex flex-wrap items-center gap-1">
                                {personalRoles.length > 0 ? (
                                  personalRoles.map((r) => (
                                    <Badge key={r.id} variant="emerald" size="xs">
                                      {r.name}
                                    </Badge>
                                  ))
                                ) : (
                                  <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                                    No roles assigned
                                  </span>
                                )}
                              </div>
                            </td>

                            <td
                              className="py-3.5 px-4 text-center whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <TableActionButton
                                  icon={Edit2}
                                  label="Edit"
                                  onClick={() => openAdditionalAccessModal(member)}
                                />
                                <TableActionButton
                                  icon={member.banned ? UserCheck : Ban}
                                  label={member.banned ? 'Unsuspend' : 'Suspend'}
                                  tone={member.banned ? 'success' : 'warning'}
                                  onClick={() => setSuspendConfirmMember(member)}
                                />
                                <TableActionButton
                                  icon={Trash2}
                                  label="Delete"
                                  tone="danger"
                                  onClick={() => setRemoveConfirmMember(member)}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}

        {/* Whole Member Information & Additional Resources Modal */}
        {accessModalMember && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4"
            onClick={() => setAccessModalMember(null)}
          >
            <div
              className="fixed inset-0 agy-backdrop-in"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
            />
            <div
              className="relative bg-white dark:bg-[#0E131D] rounded-lg shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] w-full max-w-xl max-h-[88vh] flex flex-col border border-slate-200 dark:border-[#28354E] overflow-hidden agy-modal-in"
              style={{ zIndex: 1 }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E273B] flex items-center justify-between bg-slate-50/80 dark:bg-[#090D14]">
                <div className="flex items-center gap-3 min-w-0">
                  {accessModalMember.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={accessModalMember.image}
                      alt={accessModalMember.name || 'Member'}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-full bg-[#1E40AF] dark:bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs">
                      {accessModalMember.name?.[0] || accessModalMember.email?.[0] || 'U'}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {accessModalMember.name || 'Unnamed Member'}
                      </h3>
                      <Badge variant="blue" size="xs">
                        {accessModalMember.position || 'Member'}
                      </Badge>
                      {accessModalMember.banned ? (
                        <Badge variant="rose" size="xs" icon={Ban}>
                          Suspended
                        </Badge>
                      ) : (
                        <Badge variant="emerald" size="xs" icon={CheckCircle2}>
                          Active
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {accessModalMember.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAccessModalMember(null)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                {/* Compact Member Information Card */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/70 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      Email
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 break-all">
                      {accessModalMember.email}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      Department
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                      {accessModalMember.department || (
                        <span className="text-slate-400 dark:text-slate-500 font-normal italic">Not specified</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      Designation
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                      {accessModalMember.position || 'Member'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      Team
                    </div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                      {team?.name === 'Executive & Global Leadership' ? 'Executive' : team?.name}
                    </div>
                  </div>
                </div>

                {/* Bio & Social Links (only if present) */}
                {(accessModalMember.bio ||
                  accessModalMember.linkedin ||
                  accessModalMember.github ||
                  accessModalMember.instagram) && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-3.5 space-y-2">
                    {accessModalMember.bio && (
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
                        {accessModalMember.bio}
                      </p>
                    )}
                    {(accessModalMember.linkedin ||
                      accessModalMember.github ||
                      accessModalMember.instagram) && (
                      <div className="flex flex-wrap gap-1.5">
                        {accessModalMember.linkedin && (
                          <a
                            href={accessModalMember.linkedin}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-[11px] font-semibold text-[#1E40AF] dark:text-blue-400"
                          >
                            LinkedIn
                          </a>
                        )}
                        {accessModalMember.github && (
                          <a
                            href={accessModalMember.github}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                          >
                            GitHub
                          </a>
                        )}
                        {accessModalMember.instagram && (
                          <a
                            href={accessModalMember.instagram}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                          >
                            Instagram
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Designation */}
                <div className="rounded-lg border border-slate-200 dark:border-[#1B202C] bg-white dark:bg-[#0B0D13] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Designation
                    </label>
                    {!canEditMemberPosition(accessModalMember) && (
                      <span className="text-[10px] font-medium text-slate-400">
                        Only Lead or Super Admin can modify
                      </span>
                    )}
                  </div>
                  <select
                    value={selectedPosition}
                    disabled={!canEditMemberPosition(accessModalMember)}
                    onChange={(e) => setSelectedPosition(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1B202C] bg-slate-50 dark:bg-[#07090E] text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {!positionOptions.includes(selectedPosition) && selectedPosition && (
                      <option value={selectedPosition}>{selectedPosition}</option>
                    )}
                    {positionOptions.map((pos) => {
                      const posRank = getDesignationRank(pos);
                      const optionDisabled =
                        !isSuperAdmin &&
                        (actorTeamRank >= 3 ? posRank > actorTeamRank : posRank >= actorTeamRank);
                      return (
                        <option key={pos} value={pos} disabled={optionDisabled}>
                          {pos}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Access Allowed */}
                <div className="rounded-lg border border-slate-200 dark:border-[#1B202C] bg-white dark:bg-[#0B0D13] p-3.5 space-y-3">
                  <div className="relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Access Allowed
                      </label>
                      {selectedRoleIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedRoleIds([])}
                          className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Clear All
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setRolesDropdownOpen((prev) => !prev)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800/60 text-xs text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 hover:border-slate-300 dark:hover:border-slate-700 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500 transition-colors cursor-pointer"
                    >
                      <span className="truncate text-left">
                        {selectedRoleIds.length === 0 ? (
                          <span className="text-slate-400 dark:text-slate-500">Select roles...</span>
                        ) : (
                          selectedRoleIds
                            .map((id) => allRoles.find((r) => r.id === id)?.name || id)
                            .join(', ')
                        )}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          rolesDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {rolesDropdownOpen && (
                      <div className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-lg max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {allRoles.length === 0 ? (
                          <div className="px-3 py-2.5 text-[11px] text-slate-400 dark:text-slate-500 italic">
                            No roles available
                          </div>
                        ) : (
                          allRoles.map((role) => {
                            const checked = selectedRoleIds.includes(role.id);
                            const isTeamHeld = teamHeldRoleIds.has(role.id);
                            const isPersonalLocked = !isSuperAdmin && !isTeamHeld;
                            return (
                              <label
                                key={role.id}
                                className={`flex items-center justify-between gap-2.5 px-3 py-2 text-xs transition-colors ${
                                  isPersonalLocked
                                    ? 'opacity-60 cursor-not-allowed bg-slate-50/50 dark:bg-slate-900/40 text-slate-400'
                                    : checked
                                      ? 'bg-blue-50/70 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-300 font-semibold cursor-pointer'
                                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={isPersonalLocked}
                                    onChange={() =>
                                      setSelectedRoleIds((prev) =>
                                        prev.includes(role.id)
                                          ? prev.filter((id) => id !== role.id)
                                          : [...prev, role.id]
                                      )
                                    }
                                    className="rounded border-slate-300 dark:border-slate-600 text-[#1E40AF] focus:ring-0 disabled:opacity-50"
                                  />
                                  <span className="truncate">{role.name}</span>
                                </span>
                                {isPersonalLocked && (
                                  <span className="text-[10px] font-medium text-slate-400 shrink-0">
                                    Super Admin only
                                  </span>
                                )}
                              </label>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {selectedRoleIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {selectedRoleIds.map((roleId) => {
                        const roleObj = allRoles.find((r) => r.id === roleId);
                        return (
                          <span
                            key={roleId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold"
                          >
                            {roleObj?.name || roleId}
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedRoleIds((prev) =>
                                  prev.filter((id) => id !== roleId)
                                )
                              }
                              className="hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                              aria-label={`Remove ${roleObj?.name || roleId}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={
                      accessModalMember.banned
                        ? 'text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
                        : 'text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-50 dark:hover:bg-amber-500/15'
                    }
                    onClick={() => {
                      const target = accessModalMember;
                      setAccessModalMember(null);
                      setSuspendConfirmMember(target);
                    }}
                  >
                    {accessModalMember.banned ? 'Unsuspend' : 'Suspend'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/30 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                    onClick={() => {
                      const target = accessModalMember;
                      setAccessModalMember(null);
                      setRemoveConfirmMember(target);
                    }}
                  >
                    Delete
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAccessModalMember(null)}
                    disabled={savingAccess}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSaveAdditionalAccess}
                    disabled={savingAccess}
                  >
                    {savingAccess ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(suspendConfirmMember)}
          onClose={() => setSuspendConfirmMember(null)}
          onConfirm={handleToggleSuspendMember}
          title={suspendConfirmMember?.banned ? 'Unsuspend Member' : 'Suspend Member'}
          message={
            suspendConfirmMember?.banned
              ? `Restore access for "${suspendConfirmMember?.name || suspendConfirmMember?.email}"?`
              : `Suspend "${suspendConfirmMember?.name || suspendConfirmMember?.email}" and revoke their active sessions?`
          }
          confirmText={suspendConfirmMember?.banned ? 'Unsuspend' : 'Suspend'}
          variant={suspendConfirmMember?.banned ? 'primary' : 'danger'}
        />

        <ConfirmModal
          isOpen={Boolean(removeConfirmMember)}
          onClose={() => setRemoveConfirmMember(null)}
          onConfirm={handleRemoveMember}
          title="Remove Team Member"
          message={`Remove "${removeConfirmMember?.name || removeConfirmMember?.email}" from ${team?.name}? They will lose access inherited from this team.`}
          confirmText="Remove Member"
          variant="danger"
        />

        {/* Edit Team Info & Roles Modal */}
        {isEditTeamOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80">
            <div className="bg-white dark:bg-[#0E131D] rounded-lg shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] w-full max-w-lg max-h-[90vh] flex flex-col border border-slate-200 dark:border-[#28354E] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E273B] flex items-center justify-between bg-slate-50/70 dark:bg-[#090D14]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center">
                    <Users2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {isSuperAdmin ? 'Edit Team Information' : 'Edit Team Description'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isSuperAdmin
                        ? 'Update team details and team-held roles.'
                        : 'Update your team description.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditTeamOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveTeamInfo} className="flex-1 overflow-y-auto p-5 space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Team Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={teamForm.name}
                    onChange={(e) => setTeamForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Media & Design Team"
                    disabled={!isSuperAdmin}
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={teamForm.description}
                    onChange={(e) => setTeamForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Brief description of team responsibilities..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1E40AF] dark:focus:border-blue-500"
                  />
                </div>

                {isSuperAdmin && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                      Team-Held Roles
                    </label>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto">
                      {allRoles
                        .filter((r) => r.name !== 'Super Admin')
                        .map((role) => {
                          const checked = teamForm.roleIds.includes(role.id);
                          return (
                            <label
                              key={role.id}
                              className={`flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-blue-50/70 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-300 font-semibold'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setTeamForm((prev) => ({
                                    ...prev,
                                    roleIds: prev.roleIds.includes(role.id)
                                      ? prev.roleIds.filter((id) => id !== role.id)
                                      : [...prev.roleIds, role.id],
                                  }))
                                }
                                className="rounded border-slate-300 dark:border-slate-600 text-[#1E40AF] focus:ring-0"
                              />
                              <span>{role.name}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditTeamOpen(false)}
                    disabled={savingTeam}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={savingTeam}>
                    {savingTeam ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={deleteTeamConfirmOpen}
          onClose={() => setDeleteTeamConfirmOpen(false)}
          onConfirm={handleDeleteTeam}
          title="Delete Team"
          message={`Are you sure you want to delete "${team?.name}"? Members will remain as users, but will lose permissions inherited from this team.`}
          confirmText="Delete Team"
          variant="danger"
        />
      </div>
    </ProtectedRoute>
  );
}
