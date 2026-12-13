/**
 * Main Website Content Management Service (CMS)
 * 
 * Powered by centralized Fastify API with PostgreSQL persistence.
 */
import apiClient from '@/lib/api';

export const ContentService = {
  // Generic section helpers
  getItems: async (section, query = {}) => {
    const res = await apiClient.get(`/cms/${section}`, { params: query });
    return res.items || [];
  },

  getItemById: async (section, id) => {
    const res = await apiClient.get(`/cms/${section}/${id}`);
    return res.item || null;
  },

  addItem: async (section, item) => {
    const res = await apiClient.post(`/cms/${section}`, item);
    return res.item || res;
  },

  updateItem: async (section, id, updatedFields) => {
    const res = await apiClient.put(`/cms/${section}/${id}`, updatedFields);
    return res.item || res;
  },

  deleteItem: async (section, id) => {
    const res = await apiClient.delete(`/cms/${section}/${id}`);
    return res;
  },

  // Statistics
  getStats: async () => {
    return apiClient.get('/cms/stats');
  },
};

export default ContentService;
