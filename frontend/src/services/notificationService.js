import api from './api';

export const notificationService = {
  async list() {
    const { data } = await api.get('/notifications');
    return data;
  },

  async markAsRead(notificationId) {
    const { data } = await api.patch(`/notifications/${notificationId}/read`);
    return data;
  },

  async markAllAsRead() {
    const { data } = await api.patch('/notifications/read-all');
    return data;
  },
};
