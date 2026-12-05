import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import router from '@/router';
import { getPermissionsForRole } from '@/utils/adminUsers';

const INTERNAL_ROLES = ['admin', 'manager', 'warehouse_staff'];

export const useAuthStore = defineStore('auth', () => {
    const token = ref(localStorage.getItem('token') || null);
    const user = ref(JSON.parse(localStorage.getItem('user')) || null);

    const isLoggedIn = computed(() => !!token.value);
    const isAdmin = computed(() => user.value?.role === 'admin');
    const isInternal = computed(() => INTERNAL_ROLES.includes(user.value?.role));
    const permissions = computed(() => {
        const rolePerms = getPermissionsForRole(user.value?.role);
        if (Array.isArray(user.value?.permissions)) {
            return [...new Set([...user.value.permissions, ...rolePerms])];
        }
        return rolePerms;
    });

    function hasPermission(permission) {
        return permissions.value.includes(permission);
    }

    function hasAnyPermission(...perms) {
        return perms.some(p => permissions.value.includes(p));
    }

    function setAuth(newToken, newUser) {
        token.value = newToken;
        user.value = newUser;
        localStorage.setItem('token', newToken);
        localStorage.setItem('user', JSON.stringify(newUser));
    }

    function updateUser(newUser) {
        user.value = { ...(user.value || {}), ...newUser };
        localStorage.setItem('user', JSON.stringify(user.value));
    }

    function logout() {
        token.value = null;
        user.value = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        if (router.currentRoute.value.path.startsWith('/admin')) {
            router.push('/admin/login');
        } else {
            router.push('/login');
        }
    }

    return {
        token,
        user,
        isLoggedIn,
        isAdmin,
        isInternal,
        permissions,
        hasPermission,
        hasAnyPermission,
        setAuth,
        updateUser,
        logout
    };
});
