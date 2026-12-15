import apiClient from '@/lib/api';

export const ActivityService = {
  getActivities: async (params = {}) => {
    const res = await apiClient.get('/activity-logs', { params });
    return res.logs || [];
  },
};

export async function getAllActivities(params = { limit: 50 }) {
  return apiClient.get('/activity-logs', { params });
}

export async function getRecentActivitiesPreview(limit = 4) {
  const res = await apiClient.get('/activity-logs', { params: { limit } });
  return res?.logs ? res.logs.slice(0, limit) : [];
}

export default ActivityService;
