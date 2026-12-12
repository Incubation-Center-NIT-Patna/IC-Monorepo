'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ContentService } from '@/services/main-website/contentService';
import { CategoryService } from '@/services/main-website/categoryService';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import PageHeader from '@/components/common/PageHeader';
import { Button, Input, Select, Textarea, RichTextEditor, Badge, Card, ConfirmModal } from '@/components/ui';
import {
  Bell,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  Archive,
  Clock,
  X,
  Loader2,
} from '@/components/icons';

export default function NoticesManagementPage() {
  const { isSuperAdmin } = useAuth();
  const [notices, setNotices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newCatInput, setNewCatInput] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [formError, setFormError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const getTodayDate = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
  };

  const [formData, setFormData] = useState({
    title: '',
    tag: 'Incubation',
    date: getTodayDate(),
    priority: 'High',
    link: '',
    description: '',
    active: true,
  });

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [items, cats] = await Promise.all([
        ContentService.getItems('notices'),
        CategoryService.getCategories('notices'),
      ]);
      setNotices(items || []);
      setCategories(cats || []);
    } catch (err) {
      console.error('Failed to load notices data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddCategory = async () => {
    if (!newCatInput.trim()) return;
    const updated = await CategoryService.addCategory('notices', newCatInput);
    if (updated) {
      setCategories(updated);
      setFormData((prev) => ({ ...prev, tag: newCatInput.trim() }));
    }
    setNewCatInput('');
    setShowAddCat(false);
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormError('');
    setFormData({
      title: '',
      tag: categories[0] || 'Incubation',
      date: getTodayDate(),
      priority: 'High',
      link: '',
      description: '',
      active: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormError('');
    const rawDate = item.date || '';
    const dateOnly = rawDate ? rawDate.slice(0, 10) : getTodayDate();
    setFormData({
      title: item.title,
      tag: item.tag || categories[0] || 'Incubation',
      date: dateOnly,
      priority: item.priority || 'Medium',
      link: item.link || '',
      description: item.description || '',
      active: item.active !== false,
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) return;
    setFormError('');

    const rawLink = (formData.link || '').trim();
    const normalizedLink = !rawLink
      ? ''
      : /^(https?:\/\/|\/|#)/i.test(rawLink)
        ? rawLink
        : `https://${rawLink}`;

    const payload = {
      ...formData,
      link: normalizedLink,
    };

    try {
      if (editingItem) {
        await ContentService.updateItem('notices', editingItem.id, payload);
      } else {
        await ContentService.addItem('notices', payload);
      }
      await loadData();
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.response?.data?.error || err?.message || 'Failed to save notice.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    await ContentService.deleteItem('notices', deleteId);
    await loadData();
    setDeleteId(null);
  };

  const toggleActive = async (item) => {
    await ContentService.updateItem('notices', item.id, { active: !item.active });
    await loadData();
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_NOTICES}>
      <div className="space-y-5 animate-in fade-in duration-200">
        {/* Page Header */}
        <PageHeader
          icon={Bell}
          title="Manage Notices"
          description="Create and manage website notices and announcements."
          actionText="Add Notice"
          actionIcon={Plus}
          onAction={handleOpenAdd}
        />

        {/* Notices Table */}
        <DataTable
          data={notices}
          columns={[
            {
              key: 'title',
              header: 'Title & Details',
              sortable: true,
              render: (notice) => (
                <div className="max-w-md">
                  <div className="font-semibold text-slate-900 dark:text-white hover:text-[#1E40AF] dark:hover:text-blue-400 transition-colors">
                    {notice.title}
                  </div>
                  {notice.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {notice.description.replace(/<[^>]*>?/gm, '')}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: 'tag',
              header: 'Category',
              sortable: true,
              render: (notice) => <Badge variant="slate">{notice.tag}</Badge>,
            },
            {
              key: 'date',
              header: 'Date',
              sortable: true,
              render: (notice) => {
                const dateOnly = (notice.date || '').slice(0, 10);
                return <span className="text-slate-500 dark:text-slate-300 font-medium">{dateOnly}</span>;
              },
            },
            {
              key: 'priority',
              header: 'Priority',
              sortable: true,
              render: (notice) => (
                <Badge variant={notice.priority === 'High' ? 'rose' : 'amber'}>
                  {notice.priority}
                </Badge>
              ),
            },
            {
              key: 'active',
              header: 'Status',
              sortable: true,
              render: (notice) => {
                const isScheduled = notice.active && (notice.date || '').slice(0, 10) > getTodayDate();
                if (!notice.active) {
                  return (
                    <Badge variant="slate" icon={Archive}>
                      Archived
                    </Badge>
                  );
                }
                if (isScheduled) {
                  return (
                    <Badge variant="amber" icon={Clock}>
                      Scheduled
                    </Badge>
                  );
                }
                return (
                  <Badge variant="emerald" icon={CheckCircle}>
                    Live
                  </Badge>
                );
              },
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              className: 'text-right',
              render: (notice) => (
                <div className="inline-flex items-center gap-1">
                  {notice.active && (
                    <Button
                      variant="outline"
                      size="xs"
                      icon={Archive}
                      title="Move to Archive"
                      onClick={() => toggleActive(notice)}
                    />
                  )}
                  <Button variant="outline" size="xs" icon={Edit2} title="Edit" onClick={() => handleOpenEdit(notice)} />
                  <Button variant="outline" size="xs" icon={Trash2} title="Delete" className="hover:bg-rose-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-red-400" onClick={() => setDeleteId(notice.id)} />
                </div>
              ),
            },
          ]}
          searchPlaceholder="Search notices by title, tag, or description..."
          searchKeys={['title', 'tag', 'description', 'priority']}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50]}
          emptyMessage="No notices found matching your search."
        />

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleConfirmDelete}
          title="Remove Notice"
          message="Are you sure you want to delete this notice announcement?"
        />

        {/* Add/Edit Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] p-5 shadow-xl space-y-4 animate-in zoom-in-95 font-sans">
              <Card.Header>
                <Card.Title>{editingItem ? 'Edit Notice' : 'Create New Notice'}</Card.Title>
                <button onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="w-4 h-4" />
                </button>
              </Card.Header>

              <form onSubmit={handleSave} className="space-y-3">
                {formError && (
                  <div className="p-2.5 rounded-md bg-rose-50 dark:bg-red-500/15 border border-rose-200 dark:border-red-500/35 text-rose-700 dark:text-red-300 text-xs font-medium">
                    {formError}
                  </div>
                )}
                <Input label="Notice Headline" required value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="e.g. Call for Seed Cohort 2026 Applications Open" />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-slate-700 dark:text-slate-300 font-semibold text-xs">Category / Tag</label>
                      {isSuperAdmin && (
                        <button type="button" onClick={() => setShowAddCat((p) => !p)} className="text-[10px] text-[#1E40AF] dark:text-blue-400 hover:underline font-semibold">
                          + Add Category
                        </button>
                      )}
                    </div>
                    {showAddCat ? (
                      <div className="flex items-center gap-1">
                        <Input value={newCatInput} onChange={(e) => setNewCatInput(e.target.value)} placeholder="New..." />
                        <Button size="xs" onClick={handleAddCategory}>Save</Button>
                      </div>
                    ) : (
                      <Select value={formData.tag} onChange={(e) => setFormData({ ...formData, tag: e.target.value })} options={categories} />
                    )}
                  </div>

                  <Select
                    label="Priority"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    options={[
                      { label: 'High', value: 'High' },
                      { label: 'Medium', value: 'Medium' },
                      { label: 'Low', value: 'Low' },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Publication Date"
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  />
                  <Input label="Action Link (Optional)" value={formData.link} onChange={(e) => setFormData({ ...formData, link: e.target.value })} placeholder="https://..." />
                </div>

                <RichTextEditor simple label="Description" rows={3} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Write notice description..." />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#1B202C]">
                  {editingItem ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant={formData.active ? 'outline' : 'emerald'}
                        onClick={async () => {
                          await toggleActive(editingItem);
                          setIsModalOpen(false);
                        }}
                      >
                        {formData.active ? 'Archive' : 'Unarchive'}
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => {
                          const idToDelete = editingItem.id;
                          setIsModalOpen(false);
                          setDeleteId(idToDelete);
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <div />
                  )}
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                    <Button type="submit" variant="primary">Save</Button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
