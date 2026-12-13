'use client';

import { useState, useEffect, useCallback } from 'react';
import { ContentService } from '@/services/main-website/contentService';
import { CategoryService } from '@/services/main-website/categoryService';

export function useCmsSection(section, { hasCategories = false, label = 'Item' } = {}) {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      const [fetchedItems, fetchedCats] = await Promise.all([
        ContentService.getItems(section),
        hasCategories ? CategoryService.getCategories(section) : Promise.resolve([]),
      ]);
      setItems(fetchedItems || []);
      if (hasCategories) {
        setCategories(fetchedCats || []);
      }
    } catch (err) {
      console.error(`Failed to load ${section}:`, err);
      setToast({ type: 'error', message: err?.message || `Failed to load ${section}.` });
    } finally {
      setIsLoading(false);
    }
  }, [section, hasCategories]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const saveItem = useCallback(
    async (payload, editingItem) => {
      if (editingItem) {
        await ContentService.updateItem(section, editingItem.id, payload);
        setToast({ type: 'success', message: `${label} updated.` });
      } else {
        await ContentService.addItem(section, payload);
        setToast({ type: 'success', message: `${label} created.` });
      }
      await loadData();
    },
    [section, label, loadData]
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteId) return;
    try {
      await ContentService.deleteItem(section, deleteId);
      await loadData();
      setToast({ type: 'success', message: `${label} deleted.` });
    } catch (err) {
      setToast({ type: 'error', message: err?.message || `Failed to delete ${label.toLowerCase()}.` });
    } finally {
      setDeleteId(null);
    }
  }, [section, label, deleteId, loadData]);

  const addCategory = useCallback(
    async (name) => {
      const clean = (name || '').trim();
      if (!clean) return null;
      try {
        const updated = await CategoryService.addCategory(section, clean);
        if (updated) setCategories(updated);
        setToast({ type: 'success', message: 'Category added.' });
        return updated;
      } catch (err) {
        setToast({ type: 'error', message: err?.message || 'Failed to add category.' });
        return null;
      }
    },
    [section]
  );

  return {
    items,
    categories,
    isLoading,
    toast,
    setToast,
    deleteId,
    setDeleteId,
    loadData,
    saveItem,
    confirmDelete,
    addCategory,
  };
}
