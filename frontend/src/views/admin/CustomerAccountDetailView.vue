<template>
  <RouterLink
    :to="{ name: 'admin-customers', query: route.query }"
    class="text-decoration-none text-secondary small fw-semibold"
  >
    <i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Quay lại danh sách khách hàng
  </RouterLink>

  <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-2 mb-4">
    <div>
      <div class="d-flex align-items-center flex-wrap gap-2 mb-1">
        <h1 class="h3 fw-bold mb-0">{{ user?.full_name || 'Chi tiết khách hàng' }}</h1>
        <span class="badge rounded-pill bg-light text-secondary border fw-semibold px-2 py-1">Khách hàng</span>
      </div>
    </div>

    <div v-if="user && canManageUsers" class="d-flex flex-wrap gap-2">
      <button type="button" class="btn btn-outline-primary btn-sm fw-semibold" @click="openEditModal">
        <i class="bi bi-pencil-square me-1"></i>Sửa thông tin
      </button>
      <button
        type="button"
        class="btn btn-sm fw-semibold"
        :class="user.status === 'locked' ? 'btn-outline-success' : 'btn-outline-danger'"
        @click="openStatusDialog"
      >
        <i class="bi me-1" :class="user.status === 'locked' ? 'bi-unlock' : 'bi-lock'"></i>{{ actionLabel }}
      </button>
    </div>
  </header>

  <div v-if="notice" class="alert alert-success alert-dismissible fade show" role="status">
    <i class="bi bi-check-circle-fill me-2"></i>{{ notice }}
    <button type="button" class="btn-close" @click="notice = ''"></button>
  </div>

  <div v-if="loading" class="text-secondary text-center py-5" role="status">Đang tải thông tin khách hàng…</div>
  <div v-else-if="loadError" class="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
    {{ loadError }}
    <button type="button" class="btn btn-sm btn-outline-danger" @click="reload++">Thử lại</button>
  </div>

  <template v-else-if="user">
    <section class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3 p-lg-4">
        <h2 class="h5 fw-bold mb-3">Thông tin khách hàng</h2>
        <dl class="row g-3 mb-0">
          <div class="col-12 col-md-6 col-xl-3">
            <dt class="small text-secondary">Email</dt>
            <dd class="mb-0 text-break">{{ user.email }}</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-3">
            <dt class="small text-secondary">Số điện thoại</dt>
            <dd class="mb-0">{{ user.phone || '—' }}</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-2">
            <dt class="small text-secondary">Ngày đăng ký</dt>
            <dd class="mb-0">{{ formatUserDate(user.created_at) }}</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-2">
            <dt class="small text-secondary">Điểm thưởng hiện có</dt>
            <dd class="mb-0 fw-semibold text-primary">{{ numberFormatter.format(user.reward_points_balance ?? 0) }} điểm</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-2">
            <dt class="small text-secondary">Trạng thái</dt>
            <dd class="mb-0">
              <span class="badge rounded-pill" :class="userStatusClass[user.status]">{{ userStatuses[user.status] }}</span>
            </dd>
          </div>
        </dl>

        <div v-if="lock" class="alert alert-danger mb-0 mt-4">
          <h3 class="h6 fw-bold">Thông tin khóa tài khoản</h3>
          <p class="small mb-1">{{ lock.actor?.full_name || '—' }} · {{ formatUserDate(lock.created_at) }}</p>
          <p class="lock-reason text-break mb-0">{{ lock.reason }}</p>
        </div>
      </div>
    </section>

    <section class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3 p-lg-4">
        <h2 class="h5 fw-bold mb-3">Đơn hàng gần đây</h2>
        <p v-if="!orders.length" class="text-secondary mb-0">Khách hàng chưa có đơn hàng.</p>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th scope="col">Mã đơn hàng</th>
                <th scope="col" class="text-nowrap">Ngày đặt</th>
                <th scope="col" class="text-nowrap">Tổng tiền</th>
                <th scope="col">Trạng thái</th>
                <th scope="col"><span class="visually-hidden">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="order in orders" :key="order.order_id">
                <th scope="row">{{ order.order_code }}</th>
                <td class="text-nowrap">{{ formatUserDate(order.order_date) }}</td>
                <td class="text-nowrap">{{ currencyFormatter.format(order.total_amount) }}</td>
                <td>{{ orderStatuses[order.order_status] || order.order_status }}</td>
                <td class="text-end text-nowrap">
                  <RouterLink
                    :to="{ name: 'admin-order-detail', params: { id: order.order_id }, query: { ...route.query, fromUser: user.user_id } }"
                    :aria-label="`Xem đơn ${order.order_code}`"
                    class="btn btn-sm btn-outline-primary"
                  >Xem đơn</RouterLink>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section v-if="canManageUsers && history.length" class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3 p-lg-4">
        <h2 class="h5 fw-bold mb-3">Lịch sử khóa / mở khóa tài khoản</h2>
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th scope="col" class="text-nowrap">Thời gian</th>
                <th scope="col">Hành động</th>
                <th scope="col">Lý do</th>
                <th scope="col" class="text-nowrap">Người thực hiện</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in history" :key="item.id">
                <td class="text-nowrap small text-secondary">{{ formatUserDate(item.created_at) }}</td>
                <td class="fw-semibold small">{{ auditActionLabels[item.action] || item.action }}</td>
                <td class="small text-break">{{ item.reason }}</td>
                <td class="text-nowrap small">{{ item.actor?.full_name || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Dialog Khóa / Mở khóa -->
    <dialog ref="statusDialog" class="user-status-dialog border-0 rounded-4 shadow p-4" aria-labelledby="cust-status-title" @cancel="handleCancel">
      <form @submit.prevent="saveStatus">
        <h2 id="cust-status-title" class="h5 fw-bold">{{ actionLabel }}</h2>
        <p class="text-secondary text-break small">
          {{ user.email }} · {{ user.status === 'locked' ? 'Khách hàng có thể đăng nhập lại.' : 'Phiên đang dùng sẽ bị thu hồi và khách hàng không thể đăng nhập.' }}
        </p>
        <label for="cust-status-reason" class="form-label fw-semibold small">Lý do <span class="text-danger">*</span></label>
        <textarea
          id="cust-status-reason"
          v-model="reason"
          class="form-control"
          rows="3"
          maxlength="500"
          required
          :disabled="saving"
        ></textarea>
        <p v-if="actionError" class="text-danger mt-2 mb-0 small" role="alert">{{ actionError }}</p>
        <div class="d-flex flex-wrap justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="statusDialog.close()">Hủy</button>
          <button
            type="submit"
            class="btn fw-semibold"
            :class="user.status === 'locked' ? 'btn-success' : 'btn-danger'"
            :disabled="saving || !reason.trim()"
          >{{ saving ? 'Đang lưu…' : actionLabel }}</button>
        </div>
      </form>
    </dialog>

    <!-- Dialog Sửa thông tin khách hàng -->
    <dialog ref="editDialog" class="user-status-dialog border-0 rounded-4 shadow p-4" @cancel="handleCancel">
      <form @submit.prevent="saveInfo">
        <h2 class="h5 fw-bold mb-3">Cập nhật thông tin khách hàng</h2>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Họ và tên <span class="text-danger">*</span></label>
          <input v-model="editForm.full_name" type="text" class="form-control" maxlength="150" required :disabled="saving" />
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Số điện thoại</label>
          <input v-model="editForm.phone" type="text" class="form-control" maxlength="20" :disabled="saving" />
        </div>
        <p v-if="actionError" class="text-danger mt-2 mb-0 small" role="alert">{{ actionError }}</p>
        <div class="d-flex justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="editDialog.close()">Hủy</button>
          <button type="submit" class="btn btn-primary fw-semibold" :disabled="saving">
            {{ saving ? 'Đang lưu…' : 'Lưu thay đổi' }}
          </button>
        </div>
      </form>
    </dialog>
  </template>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { adminUserService } from '@/services/adminService'
import { useAuthStore } from '@/stores/authStore'
import { auditActionLabels, formatUserDate, userStatuses, userStatusClass } from '@/utils/adminUsers'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const canManageUsers = computed(() => authStore.hasPermission('users.manage'))

const user = ref(null)
const orders = ref([])
const lock = ref(null)
const history = ref([])
const loading = ref(true)
const loadError = ref('')
const actionError = ref('')
const notice = ref('')
const reload = ref(0)
const saving = ref(false)

const statusDialog = ref(null)
const editDialog = ref(null)
const reason = ref('')
const editForm = reactive({ full_name: '', phone: '' })

const actionLabel = computed(() => (user.value?.status === 'locked' ? 'Mở khóa tài khoản' : 'Khóa tài khoản'))
const numberFormatter = new Intl.NumberFormat('vi-VN')
const currencyFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })
const orderStatuses = {
  processing: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao hàng',
  delivered: 'Giao thành công',
  cancelled: 'Đã hủy',
}

watch([() => route.params.id, reload], async ([id], [previousId], onCleanup) => {
  if (route.name !== 'admin-customer-detail') return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  if (id !== previousId) notice.value = ''
  loading.value = true
  loadError.value = ''
  user.value = null
  try {
    const detail = await adminUserService.detail(id, controller.signal)
    if (controller.signal.aborted) return
    if (detail.user?.role !== 'customer') {
      if (canManageUsers.value) {
        await router.replace({ name: 'admin-staff-detail', params: { id } })
        return
      }
      loadError.value = 'Tài khoản này không phải là khách hàng.'
      return
    }
    user.value = detail.user
    orders.value = detail.recent_orders || []
    lock.value = detail.lock
    history.value = detail.history || []
  } catch (cause) {
    if (!controller.signal.aborted) loadError.value = cause.response?.data?.message || 'Không thể tải thông tin khách hàng.'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })

function handleCancel(event) {
  if (saving.value) event.preventDefault()
}

function openStatusDialog() {
  reason.value = ''
  actionError.value = ''
  statusDialog.value?.showModal()
}

function openEditModal() {
  actionError.value = ''
  Object.assign(editForm, {
    full_name: user.value?.full_name || '',
    phone: user.value?.phone || '',
  })
  editDialog.value?.showModal()
}

async function saveStatus() {
  if (saving.value || !reason.value.trim()) return
  const status = user.value.status === 'locked' ? 'active' : 'locked'
  saving.value = true
  actionError.value = ''
  try {
    const result = await adminUserService.updateStatus(route.params.id, { status, reason: reason.value.trim() })
    statusDialog.value?.close()
    notice.value = result.changed
      ? (status === 'locked' ? 'Đã khóa tài khoản khách hàng.' : 'Đã mở khóa tài khoản khách hàng.')
      : 'Tài khoản đã ở trạng thái đã chọn.'
    reload.value++
  } catch (cause) {
    actionError.value = cause.response?.data?.message || 'Không thể cập nhật trạng thái tài khoản.'
  } finally {
    saving.value = false
  }
}

async function saveInfo() {
  if (saving.value) return
  saving.value = true
  actionError.value = ''
  try {
    const res = await adminUserService.updateInfo(route.params.id, {
      full_name: editForm.full_name.trim(),
      phone: editForm.phone.trim(),
    })
    editDialog.value?.close()
    notice.value = res.message || 'Đã cập nhật thông tin khách hàng.'
    reload.value++
  } catch (cause) {
    actionError.value = cause.response?.data?.message || 'Không thể cập nhật thông tin.'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.user-status-dialog {
  width: min(32rem, calc(100% - 2rem));
}
.user-status-dialog::backdrop {
  background: rgb(15 23 42 / 55%);
}
.lock-reason {
  white-space: pre-wrap;
}
</style>
