import { api } from './client';
export const attendanceApi = {
  sessions: () => api.get('/attendance/sessions').then((r) => r.data.data),
  checkIn: (id, code) => api.post(`/attendance/sessions/${id}/check-in`, { code }).then((r) => r.data),
};
