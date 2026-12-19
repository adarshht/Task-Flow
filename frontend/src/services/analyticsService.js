import api from './api';

export const analyticsService = {
  async getDashboard() {
    const { data } = await api.get('/analytics/dashboard');
    return data;
  },

  async getProjects() {
    const { data } = await api.get('/analytics/projects');
    return data;
  },

  async getProductivity() {
    const { data } = await api.get('/analytics/productivity');
    return data;
  },

  async getAdminOverview() {
    const { data } = await api.get('/analytics/admin');
    return data;
  },
};
