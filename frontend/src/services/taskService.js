import api from './api';

export const taskService = {
  async list(params = {}) {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== '' && value !== null && value !== undefined && value !== 'ALL')
    );
    const { data } = await api.get('/tasks', { params: cleanParams });
    return data;
  },

  async getById(taskId) {
    const { data } = await api.get(`/tasks/${taskId}`);
    return data;
  },

  async create(payload) {
    const { data } = await api.post('/tasks', payload);
    return data;
  },

  async update(taskId, payload) {
    const { data } = await api.put(`/tasks/${taskId}`, payload);
    return data;
  },

  async updateStatus(taskId, status, position = undefined) {
    const body = position !== undefined ? { status, position } : { status };
    const { data } = await api.patch(`/tasks/${taskId}/status`, body);
    return data;
  },

  async remove(taskId) {
    const { data } = await api.delete(`/tasks/${taskId}`);
    return data;
  },

  async listUsers() {
    const { data } = await api.get('/users');
    return data;
  },

  async listCategories() {
    const { data } = await api.get('/categories');
    return data;
  },

  async createCategory(payload) {
    const { data } = await api.post('/categories', payload);
    return data;
  },
};
