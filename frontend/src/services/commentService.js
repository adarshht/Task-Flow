import api from './api';

export const commentService = {
  async list(taskId) {
    const { data } = await api.get(`/tasks/${taskId}/comments`);
    return data;
  },

  async create(taskId, content) {
    const { data } = await api.post(`/tasks/${taskId}/comments`, { content });
    return data;
  },
};
