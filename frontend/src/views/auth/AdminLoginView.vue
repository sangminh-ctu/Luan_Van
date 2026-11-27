<template>
  <div class="container mt-5" style="max-width: 400px;">
    <div class="card shadow-sm border-0">
      <div class="card-body p-4 bg-dark text-white rounded">
        <h3 class="text-center mb-1 text-uppercase">Hệ Thống Quản Trị</h3>
        <p class="text-center text-secondary small mb-4">Dành cho Quản trị viên, Quản lý &amp; Nhân viên kho</p>
        
        <div v-if="errorMessage" class="alert alert-danger">{{ errorMessage }}</div>
        
        <form @submit.prevent="handleAdminLogin">
          <div class="mb-3">
            <label class="form-label">Email nội bộ</label>
            <input type="email" v-model="email" class="form-control" required />
          </div>
          
          <div class="mb-4">
            <label class="form-label">Mật khẩu</label>
            <input type="password" v-model="password" class="form-control" required minlength="6" />
          </div>
          
          <button type="submit" class="btn btn-warning w-100 fw-bold" :disabled="isLoading">
            {{ isLoading ? 'Đang xác thực...' : 'ĐĂNG NHẬP HỆ THỐNG' }}
          </button>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import authService from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const authStore = useAuthStore()

const email = ref('')
const password = ref('')
const errorMessage = ref('')
const isLoading = ref(false)

const handleAdminLogin = async () => {
  try {
    isLoading.value = true
    errorMessage.value = ''
    
    const data = await authService.adminLogin({ email: email.value, password: password.value })
    authStore.setAuth(data.token, data.user)
    if (authStore.hasPermission('dashboard.view')) {
      router.push('/admin')
    } else if (authStore.hasPermission('inventory.view')) {
      router.push('/admin/inventory')
    } else {
      router.push('/admin/profile')
    }
  } catch (error) {
    errorMessage.value = error.response?.data?.message || 'Có lỗi xảy ra, vui lòng thử lại'
  } finally {
    isLoading.value = false
  }
}
</script>
