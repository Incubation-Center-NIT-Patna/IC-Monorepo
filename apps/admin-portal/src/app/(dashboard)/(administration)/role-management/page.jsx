'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import PageHeader from '@/components/Common/PageHeader';
import DataTable from '@/components/Common/DataTable';
import Toast from '@/components/Common/Toast';
import TableActionButton from '@/components/Common/TableActionButton';
import { Button, Input, Badge, ConfirmModal } from '@/components/ui';
import apiClient from '@/lib/api';
import {
  Shield,
  Save,
  Lock,
  Loader2,
  RefreshCw,
  X,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
} from '@/components/icons';

const CORE_ROLE_ORDER = ['Super Admin', 'Developer', 'Member'];

function sortRoles(list = []) {
  return [...list].sort((a, b) => {
    const idxA = CORE_ROLE_ORDER.indexOf(a.name);
    const idxB = CORE_ROLE_ORDER.indexOf(b.name);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return (a.name || '').localeCompare(b.name || '');
  });
}

const RESOURCE_BUNDLES = [
  {
    id: 'induction',
    label: 'Induction',
    matchResources: [
      'induction',
      'induction_application',
      'induction_evaluation',
      'induction_interview',
      'induction_settings',
      'induction_account',
    ],
  },
  {
    id: 'inquiries',
    label: 'Inquiries',
    matchResources: ['cms_queries'],
  },
  {
    id: 'notices_faqs',
    label: 'Notices + FAQs',
    matchResources: ['cms_notices', 'cms_faqs'],
  },
  {
    id: 'incubations',
    label: 'Incubations',
    matchResources: ['cms_incubations'],
  },
  {
    id: 'talks',
    label: 'Entrepreneurship Talks',
    matchResources: ['cms_talks'],
  },
  {
    id: 'events',
    label: 'Events',
    matchResources: ['cms_events', 'event'],
  },
  {
    id: 'gallery',
    label: 'Gallery',
    matchResources: ['cms_gallery'],
  },
];

export default function RoleManagementPage() {
  const [roles, setRoles] = useState([]);
  const [canonicalPermissions, setCanonicalPermissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Create / Edit Role modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [savingRole, setSavingRole] = useState(false);
  const [roleForm, setRoleForm] = useState({
    name: '',
    bundleIds: [],
    permissionKeys: [],
  });
  const [deleteRoleTarget, setDeleteRoleTarget] = useState(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [rolesRes, permRes] = await Promise.all([
        apiClient.get('/roles'),
        apiClient.get('/roles/permissions'),
      ]);
      setRoles(sortRoles(rolesRes?.roles || []));
      setCanonicalPermissions(permRes?.permissions || []);
    } catch (err) {
      console.error('Failed to load roles:', err);
      setToast({
        type: 'error',
        message: 'Failed to load roles and resources from backend.',
      });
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

  const resourceBundles = useMemo(
    () =>
      RESOURCE_BUNDLES.map((bundle) => ({
        ...bundle,
        perms: canonicalPermissions.filter((p) =>
          bundle.matchResources.includes(p.resource)
        ),
      })).filter((b) => b.perms.length > 0),
    [canonicalPermissions]
  );

  const getRolePermKeySet = useCallback((role) => {
    return new Set(
      (role?.permissions || []).map((p) =>
        typeof p === 'string' ? p : p.key || `${p.resource}:${p.action}:${String(p.scope || '').toLowerCase()}`
      )
    );
  }, []);

  const getRoleBundleIds = useCallback(
    (role) => {
      if (!role) return [];
      if (role.name === 'Super Admin') return resourceBundles.map((b) => b.id);
      const roleKeys = getRolePermKeySet(role);
      return resourceBundles
        .filter((b) => b.perms.some((p) => roleKeys.has(p.key)))
        .map((b) => b.id);
    },
    [resourceBundles, getRolePermKeySet]
  );

  const handleOpenCreate = () => {
    setEditingRole(null);
    setRoleForm({ name: '', bundleIds: [], permissionKeys: [] });
    setIsModalOpen(true);
  };

  const handleOpenEdit = useCallback(
    (role) => {
      setEditingRole(role);
      setRoleForm({
        name: role.name || '',
        bundleIds: getRoleBundleIds(role),
        permissionKeys: Array.from(getRolePermKeySet(role)),
      });
      setIsModalOpen(true);
    },
    [getRoleBundleIds, getRolePermKeySet]
  );

  const toggleBundle = (bundleId) => {
    const bundle = resourceBundles.find((b) => b.id === bundleId);
    if (!bundle) return;
    const bundleKeys = new Set(bundle.perms.map((p) => p.key));

    setRoleForm((prev) => {
      const exists = prev.bundleIds.includes(bundleId);
      const nextBundleIds = exists
        ? prev.bundleIds.filter((id) => id !== bundleId)
        : [...prev.bundleIds, bundleId];

      const nextKeys = new Set(prev.permissionKeys);
      if (exists) {
        bundleKeys.forEach((k) => nextKeys.delete(k));
      } else {
        bundleKeys.forEach((k) => nextKeys.add(k));
      }

      return {
        ...prev,
        bundleIds: nextBundleIds,
        permissionKeys: Array.from(nextKeys),
      };
    });
  };

  const togglePermissionKey = (bundle, permKey) => {
    setRoleForm((prev) => {
      const nextKeys = new Set(prev.permissionKeys);
      if (nextKeys.has(permKey)) {
        nextKeys.delete(permKey);
      } else {
        nextKeys.add(permKey);
      }

      const hasAnyInBundle = bundle.perms.some((p) => nextKeys.has(p.key));
      const nextBundleIds = hasAnyInBundle
        ? Array.from(new Set([...prev.bundleIds, bundle.id]))
        : prev.bundleIds.filter((id) => id !== bundle.id);

      return {
        ...prev,
        bundleIds: nextBundleIds,
        permissionKeys: Array.from(nextKeys),
      };
    });
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!roleForm.name.trim()) return;

    setSavingRole(true);
    try {
      const uniqueKeys = Array.from(new Set(roleForm.permissionKeys));

      if (editingRole) {
        const isCore = editingRole.isSystem || CORE_ROLE_ORDER.includes(editingRole.name);
        if (isCore) {
          await apiClient.put(`/roles/${editingRole.id}/permissions`, {
            permissionKeys: uniqueKeys,
          });
        } else {
          await apiClient.put(`/roles/${editingRole.id}`, {
            name: roleForm.name.trim(),
            permissionKeys: uniqueKeys,
          });
        }
        setToast({
          type: 'success',
          message: `Role "${roleForm.name.trim()}" updated.`,
        });
      } else {
        await apiClient.post('/roles', {
          name: roleForm.name.trim(),
          permissionKeys: uniqueKeys,
        });
        setToast({
          type: 'success',
          message: `Role "${roleForm.name.trim()}" created.`,
        });
      }

      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.message || 'Failed to save role.',
      });
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!deleteRoleTarget) return;
    try {
      await apiClient.delete(`/roles/${deleteRoleTarget.id}`);
      setToast({
        type: 'success',
        message: `Role "${deleteRoleTarget.name}" deleted.`,
      });
      setDeleteRoleTarget(null);
      await loadData();
    } catch (err) {
      setToast({
        type: 'error',
        message: err.message || 'Failed to delete role.',
      });
      setDeleteRoleTarget(null);
    }
  };

  const isEditingSuperAdmin = editingRole?.name === 'Super Admin';
  const isEditingCore =
    Boolean(editingRole) &&
    (editingRole.isSystem || CORE_ROLE_ORDER.includes(editingRole.name));

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: 'Role Name',
        sortable: true,
        render: (role) => (
          <span className="font-bold text-slate-900 dark:text-white text-sm">{role.name}</span>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        sortable: false,
        render: (role) => {
          const isCustom = !role.isSystem && !CORE_ROLE_ORDER.includes(role.name);
          return (
            <Badge variant={isCustom ? 'blue' : 'slate'} size="xs">
              {isCustom ? 'Custom' : 'System'}
            </Badge>
          );
        },
      },
      {
        key: 'resources',
        header: 'Resources',
        sortable: false,
        render: (role) => {
          const isSuper = role.name === 'Super Admin';
          if (isSuper) {
            return (
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="purple" size="xs">
                  All Resources (Full Authority)
                </Badge>
              </div>
            );
          }

          const roleKeys = getRolePermKeySet(role);
          const bundleBadges = resourceBundles
            .map((b) => {
              const granted = b.perms.filter((p) => roleKeys.has(p.key)).length;
              if (granted === 0) return null;
              const isPartial = granted < b.perms.length;
              return {
                id: b.id,
                label: isPartial ? `${b.label} (${granted}/${b.perms.length})` : b.label,
                isPartial,
              };
            })
            .filter(Boolean);

          return bundleBadges.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {bundleBadges.map((b) => (
                <Badge key={b.id} variant={b.isPartial ? 'slate' : 'blue'} size="xs">
                  {b.label}
                </Badge>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
              No resources assigned
            </span>
          );
        },
      },
      {
        key: 'actions',
        header: 'Actions',
        sortable: false,
        className: 'text-center',
        render: (role) => {
          const isCustom = !role.isSystem && !CORE_ROLE_ORDER.includes(role.name);
          const isSuper = role.name === 'Super Admin';

          if (isSuper) {
            return (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500 font-semibold">
                <Lock className="w-3.5 h-3.5" />
                Locked
              </span>
            );
          }

          return (
            <div className="inline-flex items-center justify-center gap-1.5">
              <TableActionButton
                icon={Edit2}
                label="Edit"
                onClick={() => handleOpenEdit(role)}
              />
              {isCustom && (
                <TableActionButton
                  icon={Trash2}
                  label="Delete"
                  tone="danger"
                  onClick={() => setDeleteRoleTarget(role)}
                />
              )}
            </div>
          );
        },
      },
    ],
    [resourceBundles, getRolePermKeySet, handleOpenEdit]
  );

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_USERS}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />

        <PageHeader
          icon={Shield}
          title="Role Management"
          description="Create and manage roles and their assigned resource permissions."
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
              <TableActionButton
                icon={Plus}
                label="Add Role"
                tone="primary"
                size="md"
                tooltipSide="bottom"
                onClick={handleOpenCreate}
              />
            </div>
          }
        />

        {/* Roles DataTable */}
        {isLoading ? (
          <div className="p-12 text-center text-slate-500 dark:text-slate-400 bg-white dark:bg-[#111827] rounded-md border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#1E40AF] dark:text-blue-400" />
            <p className="text-xs">Loading roles...</p>
          </div>
        ) : (
          <DataTable
            data={roles}
            columns={columns}
            searchPlaceholder="Search roles..."
            searchKeys={['name']}
            defaultPageSize={10}
            pageSizeOptions={[10, 25, 50]}
            emptyMessage="No roles found."
          />
        )}

        {/* Create / Edit Role Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 dark:bg-black/80">
            <div className="bg-white dark:bg-[#0E131D] opacity-100 rounded-lg shadow-lg dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] dark:ring-1 dark:ring-white/[0.06] w-full max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 dark:border-[#28354E] overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1E273B] flex items-center justify-between bg-slate-50/70 dark:bg-[#090D14]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-[#1E40AF] dark:text-blue-400 flex items-center justify-center">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                      {editingRole ? 'Edit Role' : 'Add Role'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Assign resource access permissions for this role.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveRole} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Role Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="text"
                    placeholder="e.g. Media Manager, Induction Coordinator"
                    value={roleForm.name}
                    disabled={isEditingCore}
                    onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Assigned Resources
                    </label>
                    <span className="text-[11px] text-[#1E40AF] dark:text-blue-400 font-semibold">
                      {roleForm.bundleIds.length} / {resourceBundles.length} selected
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {resourceBundles.map((bundle) => {
                      const selected = roleForm.bundleIds.includes(bundle.id);
                      const activeKeySet = new Set(roleForm.permissionKeys);
                      const grantedCount = bundle.perms.filter((p) =>
                        activeKeySet.has(p.key)
                      ).length;
                      const isPartial = grantedCount > 0 && grantedCount < bundle.perms.length;

                      return (
                        <div
                          key={bundle.id}
                          className={`rounded-lg border transition-colors ${
                            selected
                              ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/30'
                              : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isEditingSuperAdmin}
                            onClick={() => toggleBundle(bundle.id)}
                            className={`w-full px-3 py-2.5 text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer ${
                              selected
                                ? 'text-[#1E40AF] dark:text-blue-300'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            <span className="truncate flex items-center gap-1.5">
                              <span>{bundle.label}</span>
                              {isPartial && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                                  {grantedCount}/{bundle.perms.length}
                                </span>
                              )}
                            </span>
                            {selected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                          </button>

                          {isPartial && (
                            <div className="px-3 pb-2.5 pt-1 border-t border-blue-200/60 dark:border-blue-500/20 flex flex-wrap gap-1.5">
                              {bundle.perms.map((perm) => {
                                const permChecked = activeKeySet.has(perm.key);
                                return (
                                  <button
                                    key={perm.key}
                                    type="button"
                                    disabled={isEditingSuperAdmin}
                                    onClick={() => togglePermissionKey(bundle, perm.key)}
                                    className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                                      permChecked
                                        ? 'bg-[#1E40AF] dark:bg-blue-600 text-white border-transparent'
                                        : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:border-slate-300'
                                    }`}
                                  >
                                    {perm.resource}:{perm.action}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsModalOpen(false)}
                    disabled={savingRole}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={savingRole || !roleForm.name.trim()}
                  >
                    {savingRole ? 'Saving...' : editingRole ? 'Save' : 'Create Role'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={Boolean(deleteRoleTarget)}
          onClose={() => setDeleteRoleTarget(null)}
          onConfirm={handleDeleteRole}
          title="Delete Role"
          message={`Are you sure you want to delete "${deleteRoleTarget?.name}"? Any users with only this role will be reassigned to Member.`}
          confirmText="Delete Role"
          variant="danger"
        />
      </div>
    </ProtectedRoute>
  );
}
