<template>
  <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
    <div>
      <h1 class="h3 fw-bold mb-1">
        {{ canManageUsers ? 'Quản lý người dùng & Phân quyền' : 'Tra cứu khách hàng' }}
      </h1>
      <p class="text-secondary mb-0">
        {{ canManageUsers
          ? 'Quản lý hồ sơ nhân sự nội bộ, phân quyền vai trò và tra cứu tài khoản khách hàng.'
          : 'Xem thông tin tài khoản khách hàng để hỗ trợ xử lý đơn hàng.' }}
      </p>
    </div>
    <button
      v-if="canManageUsers"
      type="button"
      class="btn btn-primary fw-semibold shadow-sm"
      @click="openCreateModal"
    >
      <i class="bi bi-person-plus-fill me-2"></i>Tạo nhân viên mới
    </button>
  </header>

  <div v-if="notice" class="alert alert-success alert-dismissible fade show" role="status">
    <i class="bi bi-check-circle-fill me-2"></i>{{ notice }}
    <button type="button" class="btn-close" @click="notice = ''"></button>
  </div>

  <!-- Tab phân nhóm nhanh (Chỉ hiện cho Admin) -->
  <ul v-if="canManageUsers" class="nav nav-pills gap-2 mb-3">
    <li class="nav-item">
      <button
        type="button"
        class="nav-link fw-semibold"
        :class="activeGroup === '' ? 'active' : 'bg-white text-secondary border'"
        @click="switchGroup('')"
      >
        <i class="bi bi-people me-1"></i>Tất cả tài khoản
      </button>
    </li>
    <li class="nav-item">
      <button
        type="button"
        class="nav-link fw-semibold"
        :class="activeGroup === 'internal' ? 'active' : 'bg-white text-secondary border'"
        @click="switchGroup('internal')"
      >
        <i class="bi bi-shield-lock me-1"></i>Nhân sự nội bộ
      </button>
    </li>
    <li class="nav-item">
      <button
        type="button"
        class="nav-link fw-semibold"
        :class="activeGroup === 'customer' ? 'active' : 'bg-white text-secondary border'"
        @click="switchGroup('customer')"
      >
        <i class="bi bi-person-badge me-1"></i>Khách hàng
      </button>
    </li>
  </ul>

  <section class="card border-0 shadow-sm rounded-4">
    <div class="card-body p-3 p-lg-4">
      <form class="row g-3 align-items-end mb-4" @submit.prevent="applyFilters">
        <div class="col-12 col-xl">
          <label for="user-search" class="form-label">Tìm người dùng</label>
          <input
            id="user-search"
            v-model="filters.q"
            type="search"
            maxlength="150"
            class="form-control"
            :placeholder="canManageUsers ? 'Mã nhân viên, họ tên, email hoặc số điện thoại' : 'Họ tên, email hoặc số điện thoại'"
          />
        </div>
        <div v-if="canManageUsers && activeGroup !== 'customer'" class="col-6 col-xl-2">
          <label for="user-role" class="form-label">Vai trò</label>
          <select id="user-role" v-model="filters.role" class="form-select">
            <option value="">Tất cả vai trò</option>
            <option
              v-for="(label, value) in roleOptions"
              :key="value"
              :value="value"
            >{{ label }}</option>
          </select>
        </div>
        <div class="col-6 col-xl-2">
          <label for="user-status" class="form-label">Trạng thái</label>
          <select id="user-status" v-model="filters.status" class="form-select">
            <option value="">Tất cả trạng thái</option>
            <option v-for="(label, value) in userStatuses" :key="value" :value="value">{{ label }}</option>
          </select>
        </div>
        <div class="col-12 col-xl-auto d-flex gap-2">
          <button class="btn btn-primary" type="submit">
            <i class="bi bi-search me-2" aria-hidden="true"></i>Tìm kiếm
          </button>
          <button class="btn btn-outline-secondary" type="button" @click="clearFilters">Xóa bộ lọc</button>
        </div>
      </form>

      <div v-if="loading" class="text-secondary text-center py-5" role="status">Đang tải danh sách…</div>
      <div v-else-if="error" class="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
        {{ error }}
        <button class="btn btn-sm btn-outline-danger" type="button" @click="reload++">Thử lại</button>
      </div>
      <p v-else-if="!users.length" class="text-center text-secondary py-5 mb-0">Không tìm thấy tài khoản phù hợp.</p>
      <template v-else>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th v-if="canManageUsers" scope="col" class="text-nowrap">Mã NV</th>
                <th scope="col">Họ và tên</th>
                <th scope="col">Email</th>
                <th scope="col" class="text-nowrap">Số điện thoại</th>
                <th scope="col" class="text-nowrap">Vai trò</th>
                <th scope="col">Trạng thái</th>
                <th scope="col" class="text-nowrap">Ngày tạo</th>
                <th scope="col"><span class="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in users" :key="user.user_id">
                <td v-if="canManageUsers" class="text-nowrap">
                  <span v-if="user.staff_code" class="badge bg-dark font-monospace px-2 py-1">{{ user.staff_code }}</span>
                  <span v-else class="text-muted">—</span>
                </td>
                <th scope="row">
                  <div>{{ user.full_name }}</div>
                  <small v-if="user.department" class="text-muted fw-normal">{{ user.department }}</small>
                </th>
                <td>{{ user.email }}</td>
                <td class="text-nowrap">{{ user.phone || '—' }}</td>
                <td class="text-nowrap">
                  <span class="badge rounded-pill fw-semibold px-2 py-1" :class="userRoleClass[user.role]">
                    {{ userRoles[user.role] || user.role }}
                  </span>
                </td>
                <td>
                  <span class="badge rounded-pill" :class="userStatusClass[user.status]">
                    {{ userStatuses[user.status] }}
                  </span>
                </td>
                <td class="text-nowrap">{{ formatUserDate(user.created_at) }}</td>
                <td class="text-end text-nowrap">
                  <RouterLink
                    :to="{ name: 'admin-user-detail', params: { id: user.user_id }, query: route.query }"
                    :aria-label="`Xem chi tiết ${user.full_name}`"
                    class="btn btn-sm btn-outline-primary"
                  >Xem chi tiết</RouterLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <nav class="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3" aria-label="Phân trang người dùng">
          <span class="small text-secondary">{{ firstResult }}–{{ lastResult }} / {{ total }} tài khoản</span>
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-sm btn-outline-secondary" type="button" :disabled="page <= 1" @click="goToPage(page - 1)">Trước</button>
            <span class="small">Trang {{ page }} / {{ pageCount }}</span>
            <button class="btn btn-sm btn-outline-secondary" type="button" :disabled="page >= pageCount" @click="goToPage(page + 1)">Sau</button>
          </div>
        </nav>
      </template>
    </div>
  </section>

  <!-- Modal Tạo nhân viên mới (Chỉ Admin) -->
  <div v-if="showCreateModal" class="modal-backdrop fade show" style="opacity: 0.5; z-index: 1055;"></div>
  <div v-if="showCreateModal" class="modal fade show d-block" tabindex="-1" role="dialog" aria-modal="true" style="z-index: 1060;">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content border-0 shadow-lg rounded-4">
        <div class="modal-header border-bottom-0 pb-0">
          <h5 class="modal-title fw-bold">
            <i class="bi bi-person-plus-fill text-primary me-2"></i>Tạo tài khoản nhân sự
          </h5>
          <button type="button" class="btn-close" :disabled="creating" @click="showCreateModal = false"></button>
        </div>
        <form @submit.prevent="submitCreateStaff">
          <div class="modal-body">
            <div v-if="createError" class="alert alert-danger py-2 small" role="alert">
              <i class="bi bi-exclamation-triangle-fill me-1"></i>{{ createError }}
            </div>

            <div class="row g-3">
              <div class="col-sm-6">
                <label class="form-label fw-semibold small">Mã nhân viên <span class="text-danger">*</span></label>
                <input
                  v-model="createForm.staff_code"
                  type="text"
                  class="form-control font-monospace text-uppercase"
                  maxlength="20"
                  pattern="[A-Za-z0-9_\-]{3,20}"
                  placeholder="VD: NV001, KHO-01"
                  required
                  :disabled="creating"
                  @input="createForm.staff_code = createForm.staff_code.toUpperCase()"
                />
                <div class="form-text text-warning-emphasis" style="font-size: 11px;">
                  <i class="bi bi-lock-fill me-1"></i>Duy nhất, không thể đổi sau khi tạo.
                </div>
              </div>

              <div class="col-sm-6">
                <label class="form-label fw-semibold small">Vai trò <span class="text-danger">*</span></label>
                <select v-model="createForm.role" class="form-select" required :disabled="creating">
                  <option v-for="(label, val) in internalRoles" :key="val" :value="val">{{ label }}</option>
                </select>
              </div>

              <div class="col-12">
                <label class="form-label fw-semibold small">Họ và tên <span class="text-danger">*</span></label>
                <input
                  v-model="createForm.full_name"
                  type="text"
                  class="form-control"
                  maxlength="150"
                  placeholder="Nhập họ và tên nhân viên"
                  required
                  :disabled="creating"
                />
              </div>

              <div class="col-sm-6">
                <label class="form-label fw-semibold small">Email đăng nhập <span class="text-danger">*</span></label>
                <input
                  v-model="createForm.email"
                  type="email"
                  class="form-control"
                  maxlength="150"
                  placeholder="nhanvien@bookstore.com"
                  required
                  :disabled="creating"
                />
              </div>

              <div class="col-sm-6">
                <label class="form-label fw-semibold small">Số điện thoại</label>
                <input
                  v-model="createForm.phone"
                  type="text"
                  class="form-control"
                  maxlength="20"
                  placeholder="0901234567"
                  :disabled="creating"
                />
              </div>

              <div class="col-sm-6">
                <label class="form-label fw-semibold small">Bộ phận</label>
                <input
                  v-model="createForm.department"
                  type="text"
                  class="form-control"
                  maxlength="100"
                  placeholder="VD: Kho tổng / Cửa hàng"
                  :disabled="creating"
                />
              </div>

              <div class="col-sm-6">
                <label class="form-label fw-semibold small">Mật khẩu ban đầu <span class="text-danger">*</span></label>
                <input
                  v-model="createForm.password"
                  type="password"
                  class="form-control"
                  minlength="6"
                  maxlength="100"
                  placeholder="Tối thiểu 6 ký tự"
                  required
                  :disabled="creating"
                />
              </div>
            </div>
          </div>
          <div class="modal-footer border-top-0 pt-0">
            <button type="button" class="btn btn-light" :disabled="creating" @click="showCreateModal = false">Hủy</button>
            <button type="submit" class="btn btn-primary fw-semibold px-4" :disabled="creating">
              <span v-if="creating" class="spinner-border spinner-border-sm me-2"></span>
              {{ creating ? 'Đang tạo…' : 'Tạo nhân viên' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { adminUserService } from '@/services/adminService'
import { useAuthStore } from '@/stores/authStore'
import {
  formatUserDate,
  internalRoles,
  userRoleClass,
  userRoles,
  userStatuses,
  userStatusClass,
} from '@/utils/adminUsers'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const canManageUsers = computed(() => authStore.hasPermission('users.manage'))

const filters = reactive({ q: '', role: '', status: '' })
const pageSize = 20
const users = ref([])
const total = ref(0)
const loading = ref(true)
const error = ref('')
const notice = ref('')
const reload = ref(0)

const showCreateModal = ref(false)
const creating = ref(false)
const createError = ref('')
const createForm = reactive({
  staff_code: '',
  role: 'manager',
  full_name: '',
  email: '',
  phone: '',
  department: '',
  password: '',
})

const activeGroup = computed(() => {
  if (!canManageUsers.value) return 'customer'
  const g = route.query.group
  return g === 'internal' || g === 'customer' ? g : ''
})

const roleOptions = computed(() => {
  if (activeGroup.value === 'internal') return internalRoles
  return userRoles
})

const page = computed(() => {
  const value = Number(route.query.page)
  return typeof route.query.page === 'string' && Number.isInteger(value) &&
    value > 0 && value <= 2147483647 ? value : 1
})
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const firstResult = computed(() => (page.value - 1) * pageSize + 1)
const lastResult = computed(() => firstResult.value + users.value.length - 1)

watch([() => route.query, reload], async ([query], _, onCleanup) => {
  if (route.name !== 'admin-users') return
  const controller = new AbortController()
  onCleanup(() => controller.abort())

  const activeFilters = {
    q: typeof query.q === 'string' ? query.q.trim().slice(0, 150) : '',
    role: canManageUsers.value && typeof query.role === 'string' && Object.hasOwn(userRoles, query.role) ? query.role : '',
    status: typeof query.status === 'string' && Object.hasOwn(userStatuses, query.status) ? query.status : '',
    group: canManageUsers.value && (query.group === 'internal' || query.group === 'customer') ? query.group : '',
  }
  Object.assign(filters, { q: activeFilters.q, role: activeFilters.role, status: activeFilters.status })
  loading.value = true
  error.value = ''
  const currentPage = page.value
  try {
    const result = await adminUserService.list({ ...activeFilters, page: currentPage, limit: pageSize }, controller.signal)
    if (controller.signal.aborted) return
    total.value = result.total
    if (currentPage > pageCount.value) {
      await router.replace({ name: 'admin-users', query: { ...query, page: pageCount.value > 1 ? pageCount.value : undefined } })
      return
    }
    users.value = result.users
  } catch (cause) {
    if (!controller.signal.aborted) error.value = cause.response?.data?.message || 'Không thể tải danh sách người dùng.'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })

function switchGroup(group) {
  filters.role = ''
  router.push({
    name: 'admin-users',
    query: {
      group: group || undefined,
      q: filters.q.trim() || undefined,
      status: filters.status || undefined,
    },
  })
}

function applyFilters() {
  router.push({
    name: 'admin-users',
    query: {
      group: activeGroup.value && canManageUsers.value ? activeGroup.value : undefined,
      q: filters.q.trim() || undefined,
      role: canManageUsers.value && activeGroup.value !== 'customer' ? (filters.role || undefined) : undefined,
      status: filters.status || undefined,
    },
  })
}

function clearFilters() {
  Object.assign(filters, { q: '', role: '', status: '' })
  router.push({ name: 'admin-users' })
}

function goToPage(value) {
  router.push({ name: 'admin-users', query: { ...route.query, page: value > 1 ? value : undefined } })
}

function openCreateModal() {
  createError.value = ''
  Object.assign(createForm, {
    staff_code: '',
    role: 'manager',
    full_name: '',
    email: '',
    phone: '',
    department: '',
    password: '',
  })
  showCreateModal.value = true
}

async function submitCreateStaff() {
  if (creating.value) return
  creating.value = true
  createError.value = ''
  try {
    const res = await adminUserService.createStaff({
      staff_code: createForm.staff_code.trim().toUpperCase(),
      role: createForm.role,
      full_name: createForm.full_name.trim(),
      email: createForm.email.trim(),
      phone: createForm.phone.trim(),
      department: createForm.department.trim(),
      password: createForm.password,
    })
    showCreateModal.value = false
    notice.value = res.message || 'Đã tạo tài khoản nhân sự thành công.'
    reload.value++
  } catch (cause) {
    createError.value = cause.response?.data?.message || 'Không thể tạo tài khoản nhân viên.'
  } finally {
    creating.value = false
  }
}
</script>
