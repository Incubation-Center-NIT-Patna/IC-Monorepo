import apiClient from '@/lib/api';

export const CategoryService = {
  async getCategories(moduleName) {
    const res = await apiClient.get(`/cms/categories/${moduleName}`);
    return Array.isArray(res?.categories) ? res.categories : [];
  },

  async addCategory(moduleName, newCategory) {
    if (!newCategory || typeof newCategory !== 'string') return;
    const cleanCat = newCategory.trim();
    if (!cleanCat) return;

    await apiClient.post(`/cms/categories/${moduleName}`, { name: cleanCat });
    return this.getCategories(moduleName);
  },

  async deleteCategory(moduleName, categoryToDelete) {
    await apiClient.delete(`/cms/categories/${moduleName}/${encodeURIComponent(categoryToDelete)}`);
    return this.getCategories(moduleName);
  },
};

export default CategoryService;
