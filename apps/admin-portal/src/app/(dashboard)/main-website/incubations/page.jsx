'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import ImageUploader from '@/components/Common/ImageUploader';
import PageHeader from '@/components/Common/PageHeader';
import Toast from '@/components/Common/Toast';
import Modal from '@/components/Common/Modal';
import CmsFormModal from '@/components/Common/CmsFormModal';
import { Button, Input, Select, RichTextEditor, SafeHtml, Badge, ConfirmModal } from '@/components/ui';
import {
  Rocket,
  Plus,
  Edit2,
  Trash2,
  Building2,
  IndianRupee,
  ExternalLink,
} from '@/components/icons';
import { useCmsSection } from '@/hooks/useCmsSection';

export default function IncubationsManagementPage() {
  const { isSuperAdmin } = useAuth();
  const {
    items: incubations,
    categories,
    isLoading,
    toast,
    setToast,
    deleteId,
    setDeleteId,
    saveItem,
    confirmDelete,
    addCategory,
  } = useCmsSection('incubations', { hasCategories: true, label: 'Incubation' });
  const [newCatInput, setNewCatInput] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedIncubation, setSelectedIncubation] = useState(null);

  const [formData, setFormData] = useState({
    name: '',
    sector: '',
    founder: '',
    funding: '',
    status: 'Incubated',
    website: '',
    image: '',
    description: '',
  });

  const handleAddCategory = async () => {
    const val = await addCategory(newCatInput);
    if (val) {
      setFormData((prev) => ({ ...prev, sector: val }));
      setNewCatInput('');
      setShowAddCat(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormError('');
    setFormData({
      name: '',
      sector: categories[0] || 'CleanTech',
      founder: '',
      funding: '',
      status: 'Incubated',
      website: '',
      image: '',
      description: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormError('');
    setFormData({
      name: item.name,
      sector: item.sector || categories[0] || 'CleanTech',
      founder: item.founder || '',
      funding: item.funding || '',
      status: item.status || 'Incubated',
      website: item.website || '',
      image: item.image || '',
      description: item.description || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    setFormError('');
    setIsSubmitting(true);

    const rawWebsite = (formData.website || '').trim();
    const normalizedWebsite = !rawWebsite
      ? ''
      : /^(https?:\/\/|\/|#)/i.test(rawWebsite)
        ? rawWebsite
        : `https://${rawWebsite}`;

    const payload = {
      ...formData,
      website: normalizedWebsite,
    };

    try {
      await saveItem(editingItem?.id, payload);
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.message || 'Failed to save incubation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_INCUBATIONS}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />
        {/* Page Header */}
        <PageHeader
          icon={Rocket}
          title="Manage Incubations"
          description="Manage incubated ventures, startups, and founder profiles."
          actionText="Add Incubation"
          actionIcon={Plus}
          onAction={handleOpenAdd}
        />

        {/* Paginated Incubations DataTable */}
        <DataTable
          data={incubations}
          onRowClick={(startup) => setSelectedIncubation(startup)}
          columns={[
            {
              key: 'name',
              header: 'Startup',
              sortable: true,
              render: (startup) => (
                <div className="flex items-center gap-3">
                  {startup.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={startup.image}
                      alt={startup.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=200&auto=format&fit=crop&q=80';
                      }}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-[#1B202C] shrink-0 shadow-2xs bg-slate-50 dark:bg-[#07090E]"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-500/18 text-purple-800 dark:text-purple-300 flex items-center justify-center font-bold text-sm border border-purple-200 dark:border-purple-500/35 shrink-0 shadow-2xs">
                      {startup.name[0]}
                    </span>
                  )}
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {startup.name}
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-300 font-normal">
                      Founder: {startup.founder || 'Student Cohort'}
                    </span>
                  </div>
                </div>
              ),
            },
            {
              key: 'sector',
              header: 'Sector / Domain',
              sortable: true,
              render: (startup) => (
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0" />
                  <span>{startup.sector}</span>
                </div>
              ),
            },
            {
              key: 'funding',
              header: 'Funding Status',
              sortable: true,
              render: (startup) =>
                startup.funding ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/18 text-[#1E40AF] dark:text-blue-300 text-[11px] font-bold border border-blue-200 dark:border-blue-500/35">
                    <IndianRupee className="w-3 h-3 shrink-0" />
                    <span>{startup.funding}</span>
                  </span>
                ) : (
                  <span className="text-slate-400 dark:text-slate-400 italic text-[11px]">Bootstrapped</span>
                ),
            },
            {
              key: 'status',
              header: 'Status',
              sortable: true,
              render: (startup) => (
                <Badge
                  variant={startup.status === 'Graduated' ? 'emerald' : startup.status === 'Incubated' ? 'blue' : 'amber'}
                  className="font-bold"
                >
                  {startup.status}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              className: 'text-right',
              render: (startup) => (
                <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Edit2}
                    onClick={() => handleOpenEdit(startup)}
                    title="Edit"
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Trash2}
                    className="hover:bg-rose-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-red-400"
                    onClick={() => setDeleteId(startup.id)}
                    title="Delete"
                  />
                </div>
              ),
            },
          ]}
          searchPlaceholder="Search by startup, founder, or sector..."
          searchKeys={['name', 'founder', 'sector', 'status', 'funding']}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50]}
          emptyMessage={isLoading ? 'Loading incubations...' : 'No incubation ventures found matching your search.'}
        />

        {/* Incubation Detail Modal */}
        <Modal
          isOpen={!!selectedIncubation}
          onClose={() => setSelectedIncubation(null)}
          title="Incubation Details"
          maxWidth="max-w-lg"
        >
          {selectedIncubation && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 bg-slate-50 dark:bg-[#07090E] p-4 rounded-lg border border-slate-200 dark:border-[#1B202C]">
                {selectedIncubation.image ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={selectedIncubation.image}
                    alt={selectedIncubation.name}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=200&auto=format&fit=crop&q=80';
                    }}
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-800 shrink-0 shadow-xs bg-white dark:bg-slate-900"
                  />
                ) : (
                  <span className="w-16 h-16 rounded-lg bg-purple-100 dark:bg-purple-500/15 text-purple-800 dark:text-purple-300 flex items-center justify-center font-bold text-2xl border border-purple-200 dark:border-purple-500/30 shrink-0">
                    {selectedIncubation.name[0]}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">{selectedIncubation.name}</h3>
                    <Badge
                      variant={selectedIncubation.status === 'Graduated' ? 'emerald' : selectedIncubation.status === 'Incubated' ? 'blue' : 'amber'}
                      className="font-bold shrink-0"
                    >
                      {selectedIncubation.status}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                    Founder: {selectedIncubation.founder || 'Student Cohort'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <span>{selectedIncubation.sector}</span>
                  </div>
                </div>
              </div>

              {selectedIncubation.funding && (
                <div className="bg-blue-50/70 dark:bg-blue-500/15 p-3 rounded-lg border border-blue-200 dark:border-blue-500/30 text-xs flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">Grant & Investment Support:</span>
                  <span className="font-bold text-[#1E40AF] dark:text-blue-300 flex items-center gap-1">
                    <IndianRupee className="w-4 h-4" />
                    {selectedIncubation.funding}
                  </span>
                </div>
              )}

              {selectedIncubation.description && (
                <div className="space-y-1 bg-slate-50 dark:bg-slate-900/70 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Value Proposition & Description</span>
                  <SafeHtml
                    html={selectedIncubation.description}
                    className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed prose prose-xs dark:prose-invert max-w-none"
                  />
                </div>
              )}

              {selectedIncubation.website && (
                <div>
                  <a
                    href={selectedIncubation.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#1E40AF] dark:text-blue-300 hover:underline font-bold bg-blue-50 dark:bg-blue-500/15 px-3 py-1.5 rounded-md border border-blue-200 dark:border-blue-500/30"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Visit Company Official Website</span>
                  </a>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-[#1B202C] flex items-center justify-between">
                <Button
                  variant="outline"
                  onClick={() => {
                    const startup = selectedIncubation;
                    setSelectedIncubation(null);
                    handleOpenEdit(startup);
                  }}
                >
                  Edit
                </Button>

                <Button variant="primary" onClick={() => setSelectedIncubation(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </Modal>

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={confirmDelete}
          title="Delete Incubation Venture"
          message="Are you sure you want to delete this incubation entry? This action cannot be undone."
        />

        {/* Add/Edit Modal */}
        <CmsFormModal
          isOpen={isModalOpen}
          title={editingItem ? 'Edit Incubation' : 'Create New Incubation'}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSave}
          submitText="Save"
          formError={formError}
          isSubmitting={isSubmitting}
          extraActions={
            editingItem ? (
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
            ) : null
          }
        >
          <div className="grid grid-cols-2 gap-3">
            <Input label="Startup Name" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Shekhar Telesystems" />
            <Input label="Founder(s)" value={formData.founder} onChange={(e) => setFormData({ ...formData, founder: e.target.value })} placeholder="e.g. Alok Shekhar" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 dark:text-slate-300 font-semibold text-xs">Sector / Domain</label>
                {isSuperAdmin && (
                  <button type="button" onClick={() => setShowAddCat((p) => !p)} className="text-[10px] text-[#1E40AF] dark:text-blue-400 hover:underline font-semibold">
                    + Add Sector
                  </button>
                )}
              </div>
              {showAddCat ? (
                <div className="flex items-center gap-1">
                  <Input value={newCatInput} onChange={(e) => setNewCatInput(e.target.value)} placeholder="New..." />
                  <Button size="xs" onClick={handleAddCategory}>Save</Button>
                </div>
              ) : (
                <Select value={formData.sector} onChange={(e) => setFormData({ ...formData, sector: e.target.value })} options={categories} />
              )}
            </div>

            <Select
              label="Status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              options={['Incubated', 'Pre-Incubation', 'Graduated']}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input label="Funding Status" value={formData.funding} onChange={(e) => setFormData({ ...formData, funding: e.target.value })} placeholder="e.g. Seed Grant (₹10 Lakhs)" />
            <Input label="Website URL" value={formData.website} onChange={(e) => setFormData({ ...formData, website: e.target.value })} placeholder="https://..." />
          </div>

          <ImageUploader
            label="Logo / Image"
            value={formData.image}
            onChange={(url) => setFormData({ ...formData, image: url })}
            placeholder="Upload logo or paste URL"
          />

          <RichTextEditor simple label="Description" rows={3} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Write startup description..." />
        </CmsFormModal>
      </div>
    </ProtectedRoute>
  );
}
