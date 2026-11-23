<template>
  <RouterLink
    :to="{ name: 'admin-users', query: route.query }"
    class="text-decoration-none text-secondary small fw-semibold"
  ><i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Quay lại danh sách người dùng</RouterLink>

  <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-2 mb-4">
    <div>
      <h1 class="h3 fw-bold mb-1">{{ user?.full_name || 'Chi tiết tài khoản' }}</h1>
      <span v-if="user" class="text-secondary">{{ userRoles[user.role] || user.role }}</span>
    </div>
    <button
      v-if="user?.role === 'customer'"
      type="button"
      class="btn"
      :class="user.status === 'locked' ? 'btn-outline-success' : 'btn-outline-danger'"
      @click="openDialog"
    >{{ actionLabel }}</button>
  </header>

  <div v-if="notice" class="alert alert-success" role="status">{{ notice }}</div>
  <div v-if="loading" class="text-secondary text-center py-5" role="status">Đang tải thông tin…</div>
  <div v-else-if="loadError" class="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
    {{ loadError }}
    <button type="button" class="btn btn-sm btn-outline-danger" @click="reload++">Thử lại</button>
  </div>
  <template v-else-if="user">
    <section class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3 p-lg-4">
        <h2 class="h5 fw-bold mb-3">Thông tin tài khoản</h2>
        <dl class="row g-3 mb-0">
          <div class="col-12 col-md-6 col-xl-3">
            <dt class="small text-secondary">Email</dt>
            <dd class="mb-0 text-break">{{ user.email }}</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-3">
            <dt class="small text-secondary">Số điện thoại</dt>
            <dd class="mb-0">{{ user.phone || '—' }}</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-3">
            <dt class="small text-secondary">Ngày đăng ký</dt>
            <dd class="mb-0">{{ formatUserDate(user.created_at) }}</dd>
          </div>
          <div class="col-6 col-md-6 col-xl-3">
            <dt class="small text-secondary">Trạng thái</dt>
            <dd class="mb-0">
              <span class="badge rounded-pill" :class="userStatusClass[user.status]">{{ userStatuses[user.status] }}</span>
            </dd>
          </div>
          <div v-if="user.role === 'customer'" class="col-6 col-md-6 col-xl-3">
            <dt class="small text-secondary">Điểm thưởng hiện có</dt>
            <dd class="mb-0">{{ numberFormatter.format(user.reward_points_balance ?? 0) }} điểm</dd>
          </div>
        </dl>
        <div v-if="lock" class="alert alert-danger mb-0 mt-4">
          <h3 class="h6 fw-bold">Thông tin khóa tài khoản</h3>
          <p class="small mb-1">{{ lock.actor?.full_name || '—' }} · {{ formatUserDate(lock.created_at) }}</p>
          <p class="lock-reason text-break mb-0">{{ lock.reason }}</p>
        </div>
      </div>
    </section>

    <section v-if="user.role === 'customer'" class="card border-0 shadow-sm rounded-4">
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

    <dialog v-if="user.role === 'customer'" ref="dialog" class="user-status-dialog border-0 rounded-4 shadow p-4" aria-labelledby="status-dialog-title" @cancel="handleCancel">
      <form @submit.prevent="saveStatus">
        <h2 id="status-dialog-title" class="h5 fw-bold">{{ actionLabel }}</h2>
        <p class="text-secondary text-break">
          {{ user.email }} · {{ user.status === 'locked' ? 'Khách hàng có thể đăng nhập lại.' : 'Phiên đang dùng sẽ bị thu hồi và khách hàng không thể đăng nhập.' }}
        </p>
        <label for="user-status-reason" class="form-label">Lý do</label>
        <textarea
          id="user-status-reason" v-model="reason" class="form-control" rows="4"
          maxlength="500" required autofocus :disabled="saving"
        ></textarea>
        <p v-if="actionError" class="text-danger mt-2 mb-0" role="alert">{{ actionError }}</p>
        <div class="d-flex flex-wrap justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="dialog.close()">Hủy</button>
          <button
            type="submit" class="btn" :class="user.status === 'locked' ? 'btn-success' : 'btn-danger'"
            :disabled="saving || !reason.trim()"
          >{{ saving ? 'Đang lưu…' : actionLabel }}</button>
        </div>
      </form>
    </dialog>
  </template>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { adminUserService } from '@/services/adminService'
import { formatUserDate, userRoles, userStatuses, userStatusClass } from '@/utils/adminUsers'

const route = useRoute()
const user = ref(null)
const orders = ref([])
const lock = ref(null)
const loading = ref(true)
const loadError = ref('')
const actionError = ref('')
const notice = ref('')
const reload = ref(0)
const dialog = ref(null)
const reason = ref('')
const saving = ref(false)
const actionLabel = computed(() => user.value?.status === 'locked' ? 'Mở khóa tài khoản' : 'Khóa tài khoản')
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
  if (route.name !== 'admin-user-detail') return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  if (id !== previousId) notice.value = ''
  loading.value = true
  loadError.value = ''
  user.value = null
  try {
    const detail = await adminUserService.detail(id, controller.signal)
    if (controller.signal.aborted) return
    user.value = detail.user
    orders.value = detail.recent_orders
    lock.value = detail.lock
  } catch (cause) {
    if (!controller.signal.aborted) loadError.value = cause.response?.data?.message || 'Không thể tải thông tin tài khoản.'
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })

function openDialog() {
  reason.value = ''
  actionError.value = ''
  dialog.value.showModal()
}

function handleCancel(event) {
  if (saving.value) event.preventDefault()
}

async function saveStatus() {
  if (saving.value || !reason.value.trim()) return
  const id = route.params.id
  const status = user.value.status === 'locked' ? 'active' : 'locked'
  const sourceDialog = dialog.value
  saving.value = true
  actionError.value = ''
  try {
    const result = await adminUserService.updateStatus(id, { status, reason: reason.value.trim() })
    if (dialog.value !== sourceDialog) return
    sourceDialog.close()
    const success = status === 'locked' ? 'Đã khóa tài khoản và thu hồi phiên đăng nhập.' : 'Đã mở khóa tài khoản.'
    notice.value = result.changed ? success : 'Tài khoản đã ở trạng thái đã chọn.'
    reload.value++
  } catch (cause) {
    if (dialog.value === sourceDialog) actionError.value = cause.response?.data?.message || 'Không thể cập nhật trạng thái tài khoản.'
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
