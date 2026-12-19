import api from './api';

export const teamService = {
  async listMembers() {
    const { data } = await api.get('/team/members');
    return data;
  },

  async inviteMember(payload) {
    const { data } = await api.post('/team/invite', payload);
    return data;
  },

  async getMemberTasks(userId) {
    const { data } = await api.get(`/team/members/${userId}/tasks`);
    return data;
  },
};
