<template>
  <header class="mb-4">
    <h1 class="h3 fw-bold mb-1">Quản lý người dùng</h1>
    <p class="text-secondary mb-0">Tra cứu tài khoản khách hàng và quản trị viên.</p>
  </header>

  <section class="card border-0 shadow-sm rounded-4">
    <div class="card-body p-3 p-lg-4">
      <form class="row g-3 align-items-end mb-4" @submit.prevent="applyFilters">
        <div class="col-12 col-xl">
          <label for="user-search" class="form-label">Tìm người dùng</label>
          <input
            id="user-search" v-model="filters.q" type="search" maxlength="150"
            class="form-control" placeholder="Tên, email hoặc số điện thoại"
          />
        </div>
        <div class="col-6 col-xl-2">
          <label for="user-role" class="form-label">Vai trò</label>
          <select id="user-role" v-model="filters.role" class="form-select">
            <option value="">Tất cả vai trò</option>
            <option v-for="(label, value) in userRoles" :key="value" :value="value">{{ label }}</option>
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
          <button class="btn btn-primary" type="submit"><i class="bi bi-search me-2" aria-hidden="true"></i>Tìm kiếm</button>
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
                <th scope="col">Họ và tên</th>
                <th scope="col">Email</th>
                <th scope="col" class="text-nowrap">Số điện thoại</th>
                <th scope="col" class="text-nowrap">Vai trò</th>
                <th scope="col">Trạng thái</th>
                <th scope="col" class="text-nowrap">Ngày đăng ký</th>
                <th scope="col"><span class="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in users" :key="user.user_id">
                <th scope="row">{{ user.full_name }}</th>
                <td>{{ user.email }}</td>
                <td class="text-nowrap">{{ user.phone || '—' }}</td>
                <td class="text-nowrap">{{ userRoles[user.role] || user.role }}</td>
                <td><span class="badge rounded-pill" :class="userStatusClass[user.status]">{{ userStatuses[user.status] }}</span></td>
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
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { adminUserService } from '@/services/adminService'
import { formatUserDate, userRoles, userStatuses, userStatusClass } from '@/utils/adminUsers'

const route = useRoute()
const router = useRouter()
const filters = reactive({ q: '', role: '', status: '' })
const pageSize = 20
const users = ref([])
const total = ref(0)
const loading = ref(true)
const error = ref('')
const reload = ref(0)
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
    role: typeof query.role === 'string' && Object.hasOwn(userRoles, query.role) ? query.role : '',
    status: typeof query.status === 'string' && Object.hasOwn(userStatuses, query.status) ? query.status : '',
  }
  Object.assign(filters, activeFilters)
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

function applyFilters() {
  router.push({
    name: 'admin-users',
    query: { q: filters.q.trim() || undefined, role: filters.role || undefined, status: filters.status || undefined },
  })
}

function clearFilters() {
  Object.assign(filters, { q: '', role: '', status: '' })
  router.push({ name: 'admin-users' })
}

function goToPage(value) {
  router.push({ name: 'admin-users', query: { ...route.query, page: value > 1 ? value : undefined } })
}
</script>
