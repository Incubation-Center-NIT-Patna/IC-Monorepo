'use client';

import React, { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import PageHeader from '@/components/Common/PageHeader';
import Toast from '@/components/Common/Toast';
import Modal from '@/components/Common/Modal';
import CmsFormModal from '@/components/Common/CmsFormModal';
import { Button, Input, Select, RichTextEditor, SafeHtml, Badge, ConfirmModal } from '@/components/ui';
import {
  HelpCircle,
  Plus,
  Edit2,
  Trash2,
  MessageSquare,
} from '@/components/icons';
import { useCmsSection } from '@/hooks/useCmsSection';

export default function FaqsManagementPage() {
  const { isSuperAdmin } = useAuth();
  const {
    items: faqs,
    categories,
    isLoading,
    toast,
    setToast,
    deleteId,
    setDeleteId,
    saveItem,
    confirmDelete,
    addCategory,
  } = useCmsSection('faqs', { hasCategories: true, label: 'FAQ' });
  const [newCatInput, setNewCatInput] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedFaq, setSelectedFaq] = useState(null);

  const [formData, setFormData] = useState({
    question: '',
    category: 'General',
    answer: '',
  });

  const handleAddCategory = async () => {
    const val = await addCategory(newCatInput);
    if (val) {
      setFormData((prev) => ({ ...prev, category: val }));
      setNewCatInput('');
      setShowAddCat(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormError('');
    setFormData({
      question: '',
      category: categories[0] || 'General',
      answer: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setFormError('');
    setFormData({
      question: item.question,
      category: item.category || categories[0] || 'General',
      answer: item.answer || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.question.trim() || !formData.answer.trim()) return;
    setFormError('');
    setIsSubmitting(true);

    try {
      await saveItem(editingItem?.id, formData);
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.message || 'Failed to save FAQ.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_FAQS}>
      <div className="space-y-5 animate-in fade-in duration-200">
        <Toast toast={toast} onClose={() => setToast(null)} />
        {/* Page Header */}
        <PageHeader
          icon={HelpCircle}
          title="Manage FAQs"
          description="Manage frequently asked questions and answers."
          actionText="Add FAQ"
          actionIcon={Plus}
          onAction={handleOpenAdd}
        />

        {/* Paginated FAQs DataTable */}
        <DataTable
          data={faqs}
          onRowClick={(faq) => setSelectedFaq(faq)}
          columns={[
            {
              key: 'question',
              header: 'Question',
              sortable: true,
              render: (faq) => (
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/18 text-emerald-800 dark:text-emerald-300 border border-transparent dark:border-emerald-500/35 flex items-center justify-center font-bold shrink-0">
                    <HelpCircle className="w-4 h-4" />
                  </span>
                  <div className="font-bold text-slate-900 dark:text-white max-w-sm leading-snug">
                    {faq.question}
                  </div>
                </div>
              ),
            },
            {
              key: 'category',
              header: 'Category',
              sortable: true,
              render: (faq) => (
                <Badge variant="emerald" className="font-semibold">
                  {faq.category}
                </Badge>
              ),
            },
            {
              key: 'answer',
              header: 'Answer',
              sortable: false,
              render: (faq) => {
                const plain = (faq.answer || '').replace(/<[^>]*>?/gm, '').trim();
                return plain ? (
                  <p className="line-clamp-2 text-slate-600 dark:text-slate-300 max-w-md">
                    {plain}
                  </p>
                ) : (
                  <span className="text-slate-400 dark:text-slate-400 italic">No answer provided</span>
                );
              },
            },
            {
              key: 'actions',
              header: 'Actions',
              sortable: false,
              className: 'text-right',
              render: (faq) => (
                <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Edit2}
                    onClick={() => handleOpenEdit(faq)}
                    title="Edit"
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    icon={Trash2}
                    className="hover:bg-rose-50 dark:hover:bg-red-500/15 text-slate-400 hover:text-rose-600 dark:hover:text-red-400"
                    onClick={() => setDeleteId(faq.id)}
                    title="Delete"
                  />
                </div>
              ),
            },
          ]}
          searchPlaceholder="Search by question, answer, or category..."
          searchKeys={['question', 'answer', 'category']}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50]}
          emptyMessage={isLoading ? 'Loading FAQs...' : 'No FAQ entries found matching your search.'}
        />

        {/* FAQ Detail Modal */}
        <Modal
          isOpen={!!selectedFaq}
          onClose={() => setSelectedFaq(null)}
          title="FAQ Details"
          maxWidth="max-w-lg"
        >
          {selectedFaq && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Badge variant="emerald">{selectedFaq.category}</Badge>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">{selectedFaq.question}</h3>
              </div>

              <div className="bg-slate-50 dark:bg-[#07090E] rounded-lg p-4 text-xs text-slate-800 dark:text-white leading-relaxed border border-slate-200 dark:border-[#1B202C] space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white text-xs">
                  <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Answer</span>
                </div>
                <SafeHtml
                  html={selectedFaq.answer}
                  className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed prose prose-xs dark:prose-invert max-w-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-[#1B202C] flex items-center justify-between">
                <Button
                  variant="outline"
                  onClick={() => {
                    const faq = selectedFaq;
                    setSelectedFaq(null);
                    handleOpenEdit(faq);
                  }}
                >
                  Edit
                </Button>

                <Button variant="primary" onClick={() => setSelectedFaq(null)}>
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
          title="Delete FAQ"
          message="Are you sure you want to delete this FAQ entry?"
        />

        {/* Add/Edit Modal */}
        <CmsFormModal
          isOpen={isModalOpen}
          title={editingItem ? 'Edit FAQ' : 'Create New FAQ'}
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
          <Input
            label="Question"
            required
            value={formData.question}
            onChange={(e) => setFormData({ ...formData, question: e.target.value })}
            placeholder="e.g. Who is eligible to apply for incubation at NIT Patna?"
          />

          <div>
            <div className="flex items-center justify-between mb-1 text-xs">
              <label className="block text-slate-700 dark:text-slate-300 font-semibold">Category</label>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddCat((p) => !p)}
                  className="text-[10px] text-[#1E40AF] dark:text-blue-400 hover:underline font-semibold"
                >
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
              <Select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                options={categories}
              />
            )}
          </div>

          <RichTextEditor
            simple
            label="Answer"
            rows={4}
            required
            value={formData.answer}
            onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
            placeholder="Write answer..."
          />
        </CmsFormModal>
      </div>
    </ProtectedRoute>
  );
}
