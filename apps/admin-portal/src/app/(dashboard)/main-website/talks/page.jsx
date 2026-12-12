'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ContentService } from '@/services/main-website/contentService';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import ImageUploader from '@/components/Common/ImageUploader';
import PageHeader from '@/components/common/PageHeader';
import { Button, Input, RichTextEditor, Badge, Card, ConfirmModal } from '@/components/ui';
import {
  Mic,
  Plus,
  Edit2,
  Trash2,
  X,
  Quote,
} from '@/components/icons';

export default function TalksManagementPage() {
  const [talks, setTalks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [formError, setFormError] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [selectedTalk, setSelectedTalk] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    role: '',
    photo: '',
    content: '',
  });

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const items = await ContentService.getItems('talks');
      setTalks(items || []);
    } catch (err) {
      console.error('Failed to load talks:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormError('');
    setFormData({
      name: '',
      role: '',
      photo: '',
      content: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormError('');
    setFormData({
      name: item.name || '',
      role: item.role || '',
      photo: item.photo || item.image || '',
      content: item.content || item.description || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    setFormError('');

    try {
      if (editingItem) {
        await ContentService.updateItem('talks', editingItem.id, formData);
      } else {
        await ContentService.addItem('talks', formData);
      }
      await loadData();
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.response?.data?.error || err?.message || 'Failed to save talk.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    await ContentService.deleteItem('talks', deleteId);
    await loadData();
    setDeleteId(null);
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TALKS}>
      <div className="space-y-5 animate-in fade-in duration-200">
        {/* Page Header */}
        <PageHeader
          icon={Mic}
          title="Entrepreneur Talks"
          description="Manage guest speaker sessions and founder keynotes."
          actionText="Add Talk"
          actionIcon={Plus}
          onAction={handleOpenAdd}
        />

        {/* Paginated Talks DataTable */}
        <DataTable
          data={talks}
          onRowClick={(talk) => setSelectedTalk(talk)}
          columns={[
            {
              key: 'name',
              header: 'Speaker',
              sortable: true,
              render: (talk) => {
                const photoUrl = talk.photo || talk.image;
                return (
                  <div className="flex items-center gap-3">
                    {photoUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={photoUrl}
                        alt={talk.name}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80';
                        }}
                        className="w-10 h-10 rounded-full object-cover border border-amber-500/30 shrink-0 shadow-2xs"
                      />
                    ) : (
                      <span className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300 flex items-center justify-center font-bold text-base border border-amber-200 dark:border-amber-500/35 shrink-0">
                        {talk.name[0]}
                      </span>
                    )}
                    <div className="font-bold text-slate-900 dark:text-white">
                      {talk.name}
                    </div>
                  </div>
                );
              },
            },
            {
              key: 'role',
              header: 'Role',
              sortable: true,
              render: (talk) => (
                <Badge variant="amber" className="font-semibold">
                  {talk.role || 'Keynote Speaker'}
                </Badge>
              ),
            },
            {
              key: 'content',
              header: 'Summary',
              sortable: false,
              render: (talk) => {
                const plain = (talk.content || '').replace(/<[^>]*>?/gm, '').trim();
                return plain ? (
                  <p className="line-clamp-2 text-slate-600 dark:text-slate-300 max-w-md">
                    {plain}
                  </p>
                ) : (
                  <span className="text-slate-400 dark:text-slate-400 italic">No summary provided</span>
                );
              },
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              className: 'text-right',
              render: (talk) => (
                <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Edit2}
                    onClick={() => handleOpenEdit(talk)}
                    title="Edit"
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Trash2}
                    className="hover:bg-rose-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-red-400"
                    onClick={() => setDeleteId(talk.id)}
                    title="Delete"
                  />
                </div>
              ),
            },
          ]}
          searchPlaceholder="Search by speaker, role, or summary..."
          searchKeys={['name', 'role', 'content']}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50]}
          emptyMessage={isLoading ? 'Loading talks...' : 'No entrepreneur talks found matching your search.'}
        />

        {/* Talk Detail Modal */}
        {selectedTalk && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] p-6 shadow-xl space-y-4 animate-in zoom-in-95 font-sans">
              <div className="flex items-start justify-between pb-3 border-b border-slate-200 dark:border-[#1B202C]">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300 border border-transparent dark:border-amber-500/35 flex items-center justify-center font-bold">
                    <Mic className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Talk Details</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-300">Speaker Profile</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedTalk(null)}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-[#121622] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="flex items-center gap-4 bg-slate-50 dark:bg-[#07090E] p-3.5 rounded-lg border border-slate-200 dark:border-[#1B202C]">
                  {selectedTalk.photo || selectedTalk.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={selectedTalk.photo || selectedTalk.image}
                      alt={selectedTalk.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';
                      }}
                      className="w-16 h-16 rounded-full object-cover border-2 border-amber-500/30 shrink-0 shadow-xs"
                    />
                  ) : (
                    <span className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-500/18 text-amber-800 dark:text-amber-300 flex items-center justify-center font-bold text-2xl border border-amber-200 dark:border-amber-500/35 shrink-0">
                      {selectedTalk.name[0]}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">{selectedTalk.name}</h3>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-0.5">{selectedTalk.role}</p>
                    <div className="mt-2">
                      <Badge variant="amber">Speaker</Badge>
                    </div>
                  </div>
                </div>

                <div className="bg-amber-50/60 dark:bg-amber-500/15 rounded-lg p-4 text-xs text-slate-800 dark:text-white leading-relaxed border border-amber-200/70 dark:border-amber-500/35 space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-300 text-xs">
                    <Quote className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Summary</span>
                  </div>
                  <div
                    dangerouslySetInnerHTML={{
                      __html: selectedTalk.content || selectedTalk.description || '<p className="italic text-slate-400">No detailed content written.</p>',
                    }}
                    className="prose prose-xs dark:prose-invert max-w-none text-slate-800 dark:text-slate-200 leading-relaxed"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1B202C] flex items-center justify-between">
                <Button
                  variant="outline"
                  onClick={() => {
                    const talk = selectedTalk;
                    setSelectedTalk(null);
                    handleOpenEdit(talk);
                  }}
                >
                  Edit
                </Button>

                <Button variant="primary" onClick={() => setSelectedTalk(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleConfirmDelete}
          title="Delete Speaker Talk"
          message="Are you sure you want to remove this talk entry from the portal?"
        />

        {/* Add/Edit Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] p-5 shadow-xl space-y-4 animate-in zoom-in-95 font-sans">
              <Card.Header>
                <Card.Title>{editingItem ? 'Edit Talk' : 'Create New Talk'}</Card.Title>
                <button onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-[#121622] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </Card.Header>

              <form onSubmit={handleSave} className="space-y-3">
                {formError && (
                  <div className="p-2.5 rounded-md bg-rose-50 dark:bg-red-500/15 border border-rose-200 dark:border-red-500/35 text-rose-700 dark:text-red-300 text-xs font-medium">
                    {formError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Speaker Name"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Antesh Anand"
                  />
                  <Input
                    label="Role / Designation"
                    required
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    placeholder="e.g. Founder, Brand Medix"
                  />
                </div>

                <ImageUploader
                  label="Speaker Photo"
                  value={formData.photo}
                  onChange={(url) => setFormData({ ...formData, photo: url })}
                  placeholder="Upload photo or paste URL"
                />

                <RichTextEditor
                  simple
                  label="Summary"
                  rows={4}
                  required
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  placeholder="Write talk summary..."
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#1B202C]">
                  {editingItem ? (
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
