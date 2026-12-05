import api from './api';

const authService = {
    async register(data) {
        const response = await api.post('/auth/register', data);
        return response.data;
    },
    async login(data) {
        const response = await api.post('/auth/login', data);
        return response.data;
    },
    async googleLogin(credential) {
        const response = await api.post('/auth/google', { credential });
        return response.data;
    },
    async adminLogin(data) {
        const response = await api.post('/auth/admin/login', data);
        return response.data;
    },
    async getMe(signal) {
        const response = await api.get('/auth/me', { signal });
        return response.data;
    },
    async updateProfile(data) {
        const response = await api.put('/auth/profile', data);
        return response.data;
    },
    async changePassword(data) {
        const response = await api.put('/auth/password', data);
        return response.data;
    },
    async requestPasswordOtp(email) {
        const response = await api.post('/auth/forgot-password', { email });
        return response.data;
    },
    async verifyPasswordOtp({ email, otp }) {
        const response = await api.post('/auth/verify-otp', { email, otp });
        return response.data;
    },
    async resetPasswordWithOtp({ email, otp, new_password }) {
        const response = await api.post('/auth/reset-password', { email, otp, new_password });
        return response.data;
    }
};

export default authService;
