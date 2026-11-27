<template>
  <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
    <div>
      <h1 class="h3 fw-bold mb-1">Thông tin tài khoản</h1>
      <p class="text-secondary mb-0">
        Xem hồ sơ cá nhân, cập nhật thông tin liên hệ, đổi mật khẩu và kiểm tra phạm vi quyền hạn.
      </p>
    </div>
  </header>

  <div v-if="loading" class="text-secondary text-center py-5" role="status">
    Đang tải thông tin tài khoản…
  </div>
  <div v-else-if="loadError" class="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
    {{ loadError }}
    <button type="button" class="btn btn-sm btn-outline-danger" @click="loadProfile">Thử lại</button>
  </div>

  <div v-else-if="profile" class="row g-4 align-items-start">
    <!-- Cột trái: Thẻ tổng quan tài khoản -->
    <div class="col-12 col-lg-4">
      <section class="card border-0 shadow-sm rounded-4">
        <div class="card-body p-4 text-center">
          <img
            :src="avatarUrl"
            :alt="profile.full_name"
            width="84"
            height="84"
            class="rounded-circle shadow-sm mb-3"
          />
          <h2 class="h5 fw-bold mb-1">{{ profile.full_name }}</h2>
          <div class="d-flex justify-content-center align-items-center flex-wrap gap-2 mb-3">
            <span v-if="profile.staff_code" class="badge bg-dark font-monospace px-2 py-1">
              {{ profile.staff_code }}
            </span>
            <span v-else class="badge bg-secondary-subtle text-secondary border px-2 py-1">
              Tài khoản gốc
            </span>
            <span class="badge rounded-pill fw-semibold px-2 py-1" :class="userRoleClass[profile.role]">
              {{ userRoles[profile.role] || profile.role }}
            </span>
          </div>

          <div class="border-top pt-3 text-start small">
            <div class="d-flex justify-content-between align-items-center py-2 border-bottom">
              <span class="text-secondary">Trạng thái</span>
              <span class="badge rounded-pill" :class="userStatusClass[profile.status] || 'text-bg-success'">
                {{ userStatuses[profile.status] || 'Đang hoạt động' }}
              </span>
            </div>
            <div class="d-flex justify-content-between align-items-start gap-2 py-2 border-bottom">
              <span class="text-secondary text-nowrap">Email</span>
              <span class="fw-medium text-end text-break">{{ profile.email }}</span>
            </div>
            <div class="d-flex justify-content-between align-items-center py-2 border-bottom">
              <span class="text-secondary">Bộ phận</span>
              <span class="fw-medium">{{ profile.department || '—' }}</span>
            </div>
            <div v-if="profile.creator_name" class="d-flex justify-content-between align-items-center py-2 border-bottom">
              <span class="text-secondary">Người tạo hồ sơ</span>
              <span class="fw-medium">{{ profile.creator_name }}</span>
            </div>
            <div class="d-flex justify-content-between align-items-center pt-2">
              <span class="text-secondary">Ngày tạo</span>
              <span class="fw-medium">{{ formatUserDate(profile.created_at) }}</span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Cột phải: 3 tab chức năng -->
    <div class="col-12 col-lg-8">
      <section class="card border-0 shadow-sm rounded-4">
        <div class="card-header bg-white border-bottom px-3 px-lg-4 pt-3 pb-0 rounded-top-4">
          <ul class="nav nav-tabs card-header-tabs" role="tablist">
            <li class="nav-item" role="presentation">
              <button
                type="button"
                class="nav-link fw-semibold"
                :class="{ active: activeTab === 'profile' }"
                @click="switchTab('profile')"
              >
                <i class="bi bi-person-vcard me-1"></i>Thông tin cá nhân
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button
                type="button"
                class="nav-link fw-semibold"
                :class="{ active: activeTab === 'password' }"
                @click="switchTab('password')"
              >
                <i class="bi bi-shield-lock me-1"></i>Đổi mật khẩu
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button
                type="button"
                class="nav-link fw-semibold"
                :class="{ active: activeTab === 'permissions' }"
                @click="switchTab('permissions')"
              >
                <i class="bi bi-key me-1"></i>Quyền hạn ({{ grantedPermissions.length }})
              </button>
            </li>
          </ul>
        </div>

        <div class="card-body p-3 p-lg-4">
          <!-- Tab 1: Thông tin cá nhân -->
          <div v-if="activeTab === 'profile'">
            <div v-if="profileNotice" class="alert alert-success alert-dismissible fade show py-2 small" role="status">
              <i class="bi bi-check-circle-fill me-2"></i>{{ profileNotice }}
              <button type="button" class="btn-close" @click="profileNotice = ''"></button>
            </div>
            <div v-if="profileError" class="alert alert-danger py-2 small" role="alert">
              <i class="bi bi-exclamation-triangle-fill me-2"></i>{{ profileError }}
            </div>

            <form @submit.prevent="submitProfile">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold text-secondary">Mã nhân viên</label>
                  <input
                    type="text"
                    class="form-control bg-light font-monospace"
                    :value="profile.staff_code || 'Tài khoản quản trị gốc'"
                    disabled
                    readonly
                  />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold text-secondary">Vai trò</label>
                  <input
                    type="text"
                    class="form-control bg-light"
                    :value="userRoles[profile.role] || profile.role"
                    disabled
                    readonly
                  />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold text-secondary">Email đăng nhập</label>
                  <input
                    type="email"
                    class="form-control bg-light"
                    :value="profile.email"
                    disabled
                    readonly
                  />
                  <div class="form-text text-secondary" style="font-size: 12px;">
                    <i class="bi bi-lock-fill me-1"></i>Email đăng nhập là cố định và không thể tự thay đổi.
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold text-secondary">Bộ phận</label>
                  <input
                    type="text"
                    class="form-control bg-light"
                    :value="profile.department || '—'"
                    disabled
                    readonly
                  />
                </div>

                <div class="col-12">
                  <hr class="my-1" />
                </div>

                <div class="col-md-6">
                  <label for="profile-full-name" class="form-label small fw-semibold">
                    Họ và tên <span class="text-danger">*</span>
                  </label>
                  <input
                    id="profile-full-name"
                    v-model="profileForm.full_name"
                    type="text"
                    class="form-control"
                    minlength="2"
                    maxlength="150"
                    required
                    :disabled="savingProfile"
                  />
                </div>
                <div class="col-md-6">
                  <label for="profile-phone" class="form-label small fw-semibold">Số điện thoại</label>
                  <input
                    id="profile-phone"
                    v-model="profileForm.phone"
                    type="text"
                    class="form-control"
                    maxlength="20"
                    :disabled="savingProfile"
                  />
                  <div class="form-text text-secondary" style="font-size: 12px;">
                    10 chữ số bắt đầu bằng 0 hoặc +84.
                  </div>
                </div>
              </div>

              <div class="d-flex justify-content-end mt-4">
                <button
                  type="submit"
                  class="btn btn-primary fw-semibold px-4"
                  :disabled="savingProfile || !profileForm.full_name.trim()"
                >
                  <span v-if="savingProfile" class="spinner-border spinner-border-sm me-2"></span>
                  {{ savingProfile ? 'Đang lưu…' : 'Lưu thay đổi' }}
                </button>
              </div>
            </form>
          </div>

          <!-- Tab 2: Đổi mật khẩu -->
          <div v-else-if="activeTab === 'password'">
            <div v-if="passwordNotice" class="alert alert-success alert-dismissible fade show py-2 small" role="status">
              <i class="bi bi-check-circle-fill me-2"></i>{{ passwordNotice }}
              <button type="button" class="btn-close" @click="passwordNotice = ''"></button>
            </div>
            <div v-if="passwordError" class="alert alert-danger py-2 small" role="alert">
              <i class="bi bi-exclamation-triangle-fill me-2"></i>{{ passwordError }}
            </div>

            <p class="text-secondary small mb-3">
              Sau khi đổi mật khẩu thành công, mọi phiên đăng nhập cũ trên các thiết bị khác sẽ tự động bị đăng xuất.
            </p>

            <form autocomplete="off" @submit.prevent="submitPassword">
              <div class="mb-3">
                <label for="current-password" class="form-label small fw-semibold">
                  Mật khẩu hiện tại <span class="text-danger">*</span>
                </label>
                <div class="input-group">
                  <input
                    id="current-password"
                    v-model="passwordForm.current_password"
                    :type="showPassword.current ? 'text' : 'password'"
                    class="form-control"
                    autocomplete="current-password"
                    required
                    :disabled="savingPassword"
                  />
                  <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :aria-label="showPassword.current ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'"
                    @click="showPassword.current = !showPassword.current"
                  >
                    <i class="bi" :class="showPassword.current ? 'bi-eye-slash' : 'bi-eye'"></i>
                  </button>
                </div>
              </div>

              <div class="mb-3">
                <label for="new-password" class="form-label small fw-semibold">
                  Mật khẩu mới <span class="text-danger">*</span>
                </label>
                <div class="input-group">
                  <input
                    id="new-password"
                    v-model="passwordForm.new_password"
                    :type="showPassword.next ? 'text' : 'password'"
                    class="form-control"
                    minlength="6"
                    maxlength="100"
                    autocomplete="new-password"
                    required
                    :disabled="savingPassword"
                  />
                  <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :aria-label="showPassword.next ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'"
                    @click="showPassword.next = !showPassword.next"
                  >
                    <i class="bi" :class="showPassword.next ? 'bi-eye-slash' : 'bi-eye'"></i>
                  </button>
                </div>
                <div class="form-text text-secondary" style="font-size: 12px;">
                  Tối thiểu 6 ký tự và phải khác mật khẩu hiện tại.
                </div>
              </div>

              <div class="mb-3">
                <label for="confirm-password" class="form-label small fw-semibold">
                  Xác nhận mật khẩu mới <span class="text-danger">*</span>
                </label>
                <div class="input-group">
                  <input
                    id="confirm-password"
                    v-model="passwordForm.confirm_password"
                    :type="showPassword.confirm ? 'text' : 'password'"
                    class="form-control"
                    minlength="6"
                    maxlength="100"
                    autocomplete="new-password"
                    required
                    :disabled="savingPassword"
                  />
                  <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :aria-label="showPassword.confirm ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'"
                    @click="showPassword.confirm = !showPassword.confirm"
                  >
                    <i class="bi" :class="showPassword.confirm ? 'bi-eye-slash' : 'bi-eye'"></i>
                  </button>
                </div>
              </div>

              <div class="d-flex justify-content-end mt-4">
                <button
                  type="submit"
                  class="btn btn-primary fw-semibold px-4"
                  :disabled="savingPassword || !passwordForm.current_password || passwordForm.new_password.length < 6"
                >
                  <span v-if="savingPassword" class="spinner-border spinner-border-sm me-2"></span>
                  {{ savingPassword ? 'Đang cập nhật…' : 'Cập nhật mật khẩu' }}
                </button>
              </div>
            </form>
          </div>

          <!-- Tab 3: Quyền hạn được cấp -->
          <div v-else>
            <p class="text-secondary small mb-3">
              Danh sách quyền vận hành hiện được cấp cho vai trò
              <strong>{{ userRoles[profile.role] || profile.role }}</strong>.
            </p>
            <div class="row g-3">
              <div v-for="group in groupedPermissions" :key="group.name" class="col-12 col-md-6">
                <div class="border rounded-3 p-3 h-100 bg-light-subtle">
                  <h3 class="h6 fw-bold text-primary mb-2">{{ group.name }}</h3>
                  <ul class="list-unstyled mb-0 small">
                    <li v-for="item in group.items" :key="item.code" class="d-flex align-items-start gap-2 mb-1">
                      <i class="bi bi-check-circle-fill text-success mt-1 flex-shrink-0"></i>
                      <span>{{ item.label }}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import authService from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'
import {
  formatUserDate,
  getPermissionsForRole,
  permissionLabels,
  userRoleClass,
  userRoles,
  userStatusClass,
  userStatuses,
} from '@/utils/adminUsers'

const authStore = useAuthStore()

const loading = ref(true)
const loadError = ref('')
const profile = ref(null)
const activeTab = ref('profile')

const profileForm = reactive({ full_name: '', phone: '' })
const savingProfile = ref(false)
const profileNotice = ref('')
const profileError = ref('')

const passwordForm = reactive({
  current_password: '',
  new_password: '',
  confirm_password: '',
})
const showPassword = reactive({ current: false, next: false, confirm: false })
const savingPassword = ref(false)
const passwordNotice = ref('')
const passwordError = ref('')

let activeController = null

const avatarUrl = computed(() => {
  const name = encodeURIComponent(profile.value?.full_name || 'Staff')
  return `https://ui-avatars.com/api/?name=${name}&background=0D8ABC&color=fff&size=168`
})

const grantedPermissions = computed(() => {
  if (Array.isArray(profile.value?.permissions)) {
    return profile.value.permissions
  }
  return getPermissionsForRole(profile.value?.role)
})

const groupedPermissions = computed(() => {
  const groups = new Map()
  for (const code of grantedPermissions.value) {
    const meta = permissionLabels[code] || { label: code, group: 'Khác' }
    if (!groups.has(meta.group)) {
      groups.set(meta.group, [])
    }
    groups.get(meta.group).push({ code, label: meta.label })
  }
  return Array.from(groups.entries()).map(([name, items]) => ({ name, items }))
})

function switchTab(tab) {
  activeTab.value = tab
  profileError.value = ''
  passwordError.value = ''
}

async function loadProfile() {
  activeController?.abort()
  activeController = new AbortController()
  loading.value = true
  loadError.value = ''
  try {
    const res = await authService.getMe(activeController.signal)
    if (activeController.signal.aborted) return
    profile.value = res.user
    profileForm.full_name = res.user?.full_name || ''
    profileForm.phone = res.user?.phone || ''
    if (res.user) {
      authStore.updateUser(res.user)
    }
  } catch (cause) {
    if (!activeController.signal.aborted) {
      loadError.value = cause.response?.data?.message || 'Không thể tải thông tin tài khoản.'
    }
  } finally {
    if (!activeController.signal.aborted) {
      loading.value = false
    }
  }
}

async function submitProfile() {
  if (savingProfile.value) return
  savingProfile.value = true
  profileNotice.value = ''
  profileError.value = ''
  try {
    const res = await authService.updateProfile({
      full_name: profileForm.full_name.trim(),
      phone: profileForm.phone.trim(),
    })
    profile.value = { ...(profile.value || {}), ...(res.user || {}) }
    profileForm.full_name = profile.value.full_name || ''
    profileForm.phone = profile.value.phone || ''
    authStore.updateUser(res.user)
    profileNotice.value = res.message || 'Cập nhật thông tin tài khoản thành công.'
  } catch (cause) {
    profileError.value = cause.response?.data?.message || 'Không thể cập nhật thông tin tài khoản.'
  } finally {
    savingProfile.value = false
  }
}

async function submitPassword() {
  if (savingPassword.value) return
  passwordNotice.value = ''
  passwordError.value = ''

  if (passwordForm.new_password !== passwordForm.confirm_password) {
    passwordError.value = 'Mật khẩu xác nhận không khớp với mật khẩu mới.'
    return
  }
  if (passwordForm.new_password === passwordForm.current_password) {
    passwordError.value = 'Mật khẩu mới phải khác mật khẩu hiện tại.'
    return
  }

  savingPassword.value = true
  try {
    const res = await authService.changePassword({
      current_password: passwordForm.current_password,
      new_password: passwordForm.new_password,
    })
    if (res.token) {
      authStore.setAuth(res.token, authStore.user)
    }
    passwordForm.current_password = ''
    passwordForm.new_password = ''
    passwordForm.confirm_password = ''
    passwordNotice.value = res.message || 'Đổi mật khẩu thành công.'
  } catch (cause) {
    passwordError.value = cause.response?.data?.message || 'Không thể đổi mật khẩu.'
  } finally {
    savingPassword.value = false
  }
}

onMounted(loadProfile)
onBeforeUnmount(() => activeController?.abort())
</script>
