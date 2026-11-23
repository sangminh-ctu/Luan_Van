import axios from 'axios';
import { useAuthStore } from '@/stores/authStore';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const token = localStorage.getItem('token');
        const requestToken = error.config?.headers?.Authorization;
        const authPaths = ['/auth/login', '/auth/admin/login', '/auth/register'];
        if (error.response?.status === 401 && token && requestToken === `Bearer ${token}` &&
            !authPaths.includes(error.config.url)) {
            useAuthStore().logout();
        }
        return Promise.reject(error);
    }
);

export default api;
