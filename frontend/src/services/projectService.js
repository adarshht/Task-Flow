import api from './api';

export const projectService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined && value !== 'ALL')
    );
    const { data } = await api.get('/projects', { params: cleanParams });
    return data;
  },

  async getById(projectId) {
    const { data } = await api.get(`/projects/${projectId}`);
    return data;
  },

  async create(payload) {
    const { data } = await api.post('/projects', payload);
    return data;
  },

  async update(projectId, payload) {
    const { data } = await api.put(`/projects/${projectId}`, payload);
    return data;
  },

  async remove(projectId) {
    const { data } = await api.delete(`/projects/${projectId}`);
    return data;
  },

  async addMember(projectId, payload) {
    const { data } = await api.post(`/projects/${projectId}/members`, payload);
    return data;
  },

  async removeMember(projectId, userId) {
    const { data } = await api.delete(`/projects/${projectId}/members/${userId}`);
    return data;
  },
};
