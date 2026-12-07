<template>
  <div class="admin-login-page min-vh-100 d-flex align-items-center justify-content-center p-3 p-md-4">
    <div class="admin-login-card card border-0 rounded-4 shadow-lg overflow-hidden w-100">
      <div class="row g-0">
        <!-- Cột trái: Thương hiệu & giới thiệu hệ thống -->
        <div class="col-md-5 admin-brand-panel text-white p-4 p-lg-5 d-none d-md-flex flex-column justify-content-between">
          <div class="position-relative z-1">
            <div class="brand-logo-wrap d-inline-flex align-items-center bg-white rounded-3 px-3 py-2 mb-4 shadow-sm">
              <img src="@/assets/images/logo/misalogo.png" alt="MISA" height="30" style="object-fit: contain" />
            </div>
            <h2 class="h4 fw-bold mb-2">Hệ Thống Quản Trị</h2>
            <p class="small text-white-50 mb-4">
              Cổng quản lý tập trung dành cho đội ngũ vận hành nhà sách trực tuyến Misa.
            </p>

            <ul class="list-unstyled d-flex flex-column gap-3 small mb-0">
              <li class="d-flex align-items-start gap-2">
                <span class="feature-icon"><i class="bi bi-journal-bookmark"></i></span>
                <span>Quản lý danh mục sách, giá bán và tồn kho theo thời gian thực.</span>
              </li>
              <li class="d-flex align-items-start gap-2">
                <span class="feature-icon"><i class="bi bi-bag-check"></i></span>
                <span>Theo dõi đơn hàng, giao vận và chương trình khuyến mãi.</span>
              </li>
              <li class="d-flex align-items-start gap-2">
                <span class="feature-icon"><i class="bi bi-shield-lock"></i></span>
                <span>Phân quyền nội bộ bảo mật theo vai trò nhân sự.</span>
              </li>
            </ul>
          </div>

          <div class="position-relative z-1 small text-white-50 pt-4 border-top border-white border-opacity-10">
            <i class="bi bi-lock-fill me-1"></i>Khu vực truy cập nội bộ
          </div>
        </div>

        <!-- Cột phải: Form đăng nhập -->
        <div class="col-md-7 bg-white p-4 p-sm-5 d-flex flex-column justify-content-center">
          <div class="d-md-none text-center mb-3">
            <img src="@/assets/images/logo/misalogo.png" alt="MISA" height="36" style="object-fit: contain" />
          </div>

          <div class="mb-4">
            <h1 class="h4 fw-bold text-dark mb-1">Đăng nhập hệ thống</h1>
            <p class="text-secondary small mb-0">
              Dành cho Quản trị viên, Quản lý &amp; Nhân viên kho
            </p>
          </div>

          <div
            v-if="errorMessage"
            class="alert alert-danger d-flex align-items-center gap-2 py-2 px-3 small rounded-3"
            role="alert"
          >
            <i class="bi bi-exclamation-circle-fill flex-shrink-0"></i>
            <span>{{ errorMessage }}</span>
          </div>

          <form @submit.prevent="handleAdminLogin">
            <div class="mb-3">
              <label for="admin-email" class="form-label small fw-semibold text-dark">
                Email nội bộ
              </label>
              <div class="input-group admin-input-group">
                <span class="input-group-text bg-light border-end-0 text-secondary">
                  <i class="bi bi-envelope"></i>
                </span>
                <input
                  id="admin-email"
                  v-model.trim="email"
                  type="email"
                  class="form-control border-start-0 bg-light"
                  placeholder="admin@bookstore.com"
                  autocomplete="username"
                  required
                />
              </div>
            </div>

            <div class="mb-4">
              <label for="admin-password" class="form-label small fw-semibold text-dark">
                Mật khẩu
              </label>
              <div class="input-group admin-input-group">
                <span class="input-group-text bg-light border-end-0 text-secondary">
                  <i class="bi bi-lock"></i>
                </span>
                <input
                  id="admin-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  class="form-control border-start-0 border-end-0 bg-light"
                  placeholder="Nhập mật khẩu"
                  autocomplete="current-password"
                  required
                  minlength="6"
                />
                <button
                  type="button"
                  class="input-group-text bg-light border-start-0 text-secondary toggle-pass-btn"
                  :aria-label="showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                  @click="showPassword = !showPassword"
                >
                  <i :class="showPassword ? 'bi bi-eye-slash' : 'bi bi-eye'"></i>
                </button>
              </div>
            </div>

            <button
              type="submit"
              class="btn btn-primary admin-submit-btn w-100 py-2 fw-semibold rounded-3 d-flex align-items-center justify-content-center gap-2"
              :disabled="isLoading"
            >
              <span v-if="isLoading" class="spinner-border spinner-border-sm" aria-hidden="true"></span>
              <i v-else class="bi bi-box-arrow-in-right"></i>
              <span>{{ isLoading ? 'Đang xác thực...' : 'Đăng nhập hệ thống' }}</span>
            </button>
          </form>

          <div class="text-center mt-4 pt-3 border-top">
            <router-link to="/" class="small text-secondary text-decoration-none back-home-link">
              <i class="bi bi-arrow-left me-1"></i>Quay lại trang cửa hàng
            </router-link>
          </div>
        </div>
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
const showPassword = ref(false)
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

<style scoped>
.admin-login-page {
  background: radial-gradient(circle at top left, #e0ecff 0%, transparent 45%),
    radial-gradient(circle at bottom right, #e2e8f0 0%, transparent 45%),
    #f1f5f9;
}

.admin-login-card {
  max-width: 860px;
}

.admin-brand-panel {
  position: relative;
  background: linear-gradient(155deg, #0f172a 0%, #1e3a8a 60%, #1d4ed8 100%);
  overflow: hidden;
}

.admin-brand-panel::before {
  content: '';
  position: absolute;
  top: -70px;
  right: -70px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  pointer-events: none;
}

.admin-brand-panel::after {
  content: '';
  position: absolute;
  bottom: -90px;
  left: -60px;
  width: 240px;
  height: 240px;
  border-radius: 50%;
  background: rgba(56, 189, 248, 0.12);
  pointer-events: none;
}

.feature-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.14);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.admin-input-group .form-control,
.admin-input-group .input-group-text {
  border-color: #dee2e6;
  padding-top: 0.625rem;
  padding-bottom: 0.625rem;
}

.admin-input-group:focus-within .form-control,
.admin-input-group:focus-within .input-group-text {
  border-color: #2563eb;
  background-color: #ffffff !important;
  box-shadow: none;
}

.admin-input-group:focus-within {
  border-radius: 0.375rem;
  box-shadow: 0 0 0 0.2rem rgba(37, 99, 235, 0.15);
}

.toggle-pass-btn {
  cursor: pointer;
}

.toggle-pass-btn:hover {
  color: #1e293b !important;
}

.admin-submit-btn {
  background: linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%);
  border: none;
  padding-top: 0.65rem !important;
  padding-bottom: 0.65rem !important;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.admin-submit-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(37, 99, 235, 0.3);
}

.back-home-link:hover {
  color: #1d4ed8 !important;
}
</style>
