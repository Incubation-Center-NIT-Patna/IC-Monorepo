'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ContentService } from '@/services/main-website/contentService';
import { CategoryService } from '@/services/main-website/categoryService';
import { useAuth } from '@/context/AuthContext';
import { PERMISSIONS } from '@/constants/rbac';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DataTable from '@/components/Common/DataTable';
import PageHeader from '@/components/common/PageHeader';
import { Button, Input, Select, RichTextEditor, Badge, Card, ConfirmModal } from '@/components/ui';
import {
  HelpCircle,
  Plus,
  Edit2,
  Trash2,
  X,
  MessageSquare,
} from '@/components/icons';

export default function FaqsManagementPage() {
  const { isSuperAdmin } = useAuth();
  const [faqs, setFaqs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newCatInput, setNewCatInput] = useState('');
  const [showAddCat, setShowAddCat] = useState(false);
  const [formError, setFormError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [selectedFaq, setSelectedFaq] = useState(null);

  const [formData, setFormData] = useState({
    question: '',
    category: 'General',
    answer: '',
  });

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [items, cats] = await Promise.all([
        ContentService.getItems('faqs'),
        CategoryService.getCategories('faqs'),
      ]);
      setFaqs(items || []);
      setCategories(cats || []);
    } catch (err) {
      console.error('Failed to load FAQs:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddCategory = async () => {
    if (!newCatInput.trim()) return;
    const updated = await CategoryService.addCategory('faqs', newCatInput);
    if (updated) {
      setCategories(updated);
      setFormData((prev) => ({ ...prev, category: newCatInput.trim() }));
    }
    setNewCatInput('');
    setShowAddCat(false);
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

    try {
      if (editingItem) {
        await ContentService.updateItem('faqs', editingItem.id, formData);
      } else {
        await ContentService.addItem('faqs', formData);
      }
      await loadData();
      setIsModalOpen(false);
    } catch (err) {
      setFormError(err?.response?.data?.error || err?.message || 'Failed to save FAQ.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    await ContentService.deleteItem('faqs', deleteId);
    await loadData();
    setDeleteId(null);
  };

  return (
    <ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_FAQS}>
      <div className="space-y-5 animate-in fade-in duration-200">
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
        {selectedFaq && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] p-6 shadow-xl space-y-4 animate-in zoom-in-95 font-sans">
              <div className="flex items-start justify-between pb-3 border-b border-slate-200 dark:border-[#1B202C]">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-500/18 text-emerald-800 dark:text-emerald-300 border border-transparent dark:border-emerald-500/35 flex items-center justify-center font-bold">
                    <HelpCircle className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">FAQ Details</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-300">Knowledge Base</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedFaq(null)}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-[#121622] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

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
                  <div
                    dangerouslySetInnerHTML={{ __html: selectedFaq.answer }}
                    className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed prose prose-xs dark:prose-invert max-w-none"
                  />
                </div>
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
          </div>
        )}

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          isOpen={!!deleteId}
          onClose={() => setDeleteId(null)}
          onConfirm={handleConfirmDelete}
          title="Delete FAQ"
          message="Are you sure you want to delete this FAQ entry?"
        />

        {/* Add/Edit Modal */}
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/75 backdrop-blur-xs animate-in fade-in">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto my-auto rounded-lg bg-white dark:bg-[#0B0D13] border border-slate-200 dark:border-[#1B202C] p-5 shadow-xl space-y-4 animate-in zoom-in-95 font-sans">
              <Card.Header>
                <Card.Title>{editingItem ? 'Edit FAQ' : 'Create New FAQ'}</Card.Title>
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
                <Input label="Question" required value={formData.question} onChange={(e) => setFormData({ ...formData, question: e.target.value })} placeholder="e.g. Who is eligible to apply for incubation at NIT Patna?" />

                <div>
                  <div className="flex items-center justify-between mb-1 text-xs">
                    <label className="block text-slate-700 dark:text-slate-300 font-semibold">Category</label>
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
                    <Select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} options={categories} />
                  )}
                </div>

                <RichTextEditor simple label="Answer" rows={4} required value={formData.answer} onChange={(e) => setFormData({ ...formData, answer: e.target.value })} placeholder="Write answer..." />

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
