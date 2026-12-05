import api from './api'

export const supportChatService = {
  // Khách hàng
  getCurrent: (signal) =>
    api.get('/support-chat/current', { signal }).then((res) => res.data),
  markRead: () =>
    api.post('/support-chat/read').then((res) => res.data),
  sendMessage: (content) =>
    api.post('/support-chat/messages', { content }).then((res) => res.data),

  // Quản trị / Nhân viên
  getAdminUnreadCount: (signal) =>
    api.get('/admin/support-chat/unread-count', { signal }).then((res) => res.data),
  listAdminConversations: (params, signal) =>
    api.get('/admin/support-chat/conversations', { params, signal }).then((res) => res.data),
  getAdminConversationDetail: (id, signal) =>
    api
      .get(`/admin/support-chat/conversations/${encodeURIComponent(id)}`, { signal })
      .then((res) => res.data),
  assignConversation: (id) =>
    api.post(`/admin/support-chat/conversations/${encodeURIComponent(id)}/assign`).then((res) => res.data),
  sendStaffMessage: (id, content) =>
    api
      .post(`/admin/support-chat/conversations/${encodeURIComponent(id)}/messages`, { content })
      .then((res) => res.data),
  closeConversation: (id) =>
    api.post(`/admin/support-chat/conversations/${encodeURIComponent(id)}/close`).then((res) => res.data),
  reopenConversation: (id) =>
    api.post(`/admin/support-chat/conversations/${encodeURIComponent(id)}/reopen`).then((res) => res.data),
}
