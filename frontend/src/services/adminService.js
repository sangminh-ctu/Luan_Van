import api from './api';

export const dashboardService = {
    getOverview: (params, signal) => api.get('/admin/dashboard', { params, signal }).then(res => res.data),
    getYears: (signal) => api.get('/admin/dashboard/years', { signal }).then(res => res.data)
};

export const adminUserService = {
    list: (params, signal) => api.get('/admin/users', { params, signal }).then(res => res.data),
    detail: (id, signal) => api.get(`/admin/users/${encodeURIComponent(id)}`, { signal }).then(res => res.data),
    createStaff: (payload) => api.post('/admin/users', payload).then(res => res.data),
    updateInfo: (id, payload) => api.patch(`/admin/users/${encodeURIComponent(id)}`, payload).then(res => res.data),
    updateRole: (id, payload) => api.patch(`/admin/users/${encodeURIComponent(id)}/role`, payload).then(res => res.data),
    updateStatus: (id, payload) => api.patch(`/admin/users/${encodeURIComponent(id)}/status`, payload).then(res => res.data),
    resetPassword: (id, payload) => api.post(`/admin/users/${encodeURIComponent(id)}/reset-password`, payload).then(res => res.data)
};

export const categoryService = {
    getAll: () => api.get('/admin/categories').then(res => res.data),
    create: (data) => api.post('/admin/categories', data).then(res => res.data),
    update: (id, data) => api.put(`/admin/categories/${id}`, data).then(res => res.data),
    delete: (id) => api.delete(`/admin/categories/${id}`).then(res => res.data),
    updateHomeDisplay: (items) => api.put('/admin/categories/home-display', { items }).then(res => res.data),
    uploadImage: (file) => {
        const data = new FormData();
        data.append('image', file);
        return api.post('/admin/categories/upload-image', data).then(res => res.data);
    }
};

export const authorService = {
    getAll: () => api.get('/admin/authors').then(res => res.data),
    create: (data) => api.post('/admin/authors', data).then(res => res.data),
    update: (id, data) => api.put(`/admin/authors/${id}`, data).then(res => res.data),
    delete: (id) => api.delete(`/admin/authors/${id}`).then(res => res.data)
};

export const publisherService = {
    getAll: () => api.get('/admin/publishers').then(res => res.data),
    create: (data) => api.post('/admin/publishers', data).then(res => res.data),
    update: (id, data) => api.put(`/admin/publishers/${id}`, data).then(res => res.data),
    delete: (id) => api.delete(`/admin/publishers/${id}`).then(res => res.data)
};

export const supplierService = {
    getAll: (params) => api.get('/admin/suppliers', { params }).then(res => res.data),
    getOptions: () => api.get('/admin/suppliers/options').then(res => res.data),
    getById: (id) => api.get(`/admin/suppliers/${id}`).then(res => res.data),
    create: (data) => api.post('/admin/suppliers', data).then(res => res.data),
    update: (id, data) => api.put(`/admin/suppliers/${id}`, data).then(res => res.data),
    delete: (id) => api.delete(`/admin/suppliers/${id}`).then(res => res.data)
};

export const tagService = {
  getAll: () => api.get('/admin/tags').then(res => res.data)
}

export const bookService = {
    getAll: (params) => api.get('/admin/books', { params }).then(res => res.data),
    getById: (id) => api.get(`/admin/books/${id}`).then(res => res.data),
    create: (data) => api.post('/admin/books', data).then(res => res.data),
    update: (id, data) => api.put(`/admin/books/${id}`, data).then(res => res.data),
    toggleActive: (id, is_active) => api.patch(`/admin/books/${id}/toggle-active`, { is_active }).then(res => res.data),
    delete: (id) => api.delete(`/admin/books/${id}`).then(res => res.data),
    uploadImage: (file) => {
        const formData = new FormData();
        formData.append('image', file);
        return api.post('/admin/books/upload-image', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        }).then(res => res.data);
    }
};

export const inventoryService = {
    getInventory: (params) => api.get('/admin/inventory', { params }).then(res => res.data),
    getReceipts: (params) => api.get('/admin/stock-receipts', { params }).then(res => res.data),
    getReceiptById: (id) => api.get(`/admin/stock-receipts/${id}`).then(res => res.data),
    createReceipt: (data) => api.post('/admin/stock-receipts', data).then(res => res.data),
    completeReceipt: (id) => api.patch(`/admin/stock-receipts/${id}/complete`).then(res => res.data),
    cancelReceipt: (id, reason) => api.patch(`/admin/stock-receipts/${id}/cancel`, { reason }).then(res => res.data)
};
