<template>
  <RouterLink
    :to="{ name: 'admin-users', query: route.query }"
    class="text-decoration-none text-secondary small fw-semibold"
  >
    <i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Quay lại danh sách người dùng
  </RouterLink>

  <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mt-2 mb-4">
    <div>
      <div class="d-flex align-items-center flex-wrap gap-2 mb-1">
        <h1 class="h3 fw-bold mb-0">{{ user?.full_name || 'Chi tiết tài khoản' }}</h1>
        <span v-if="user?.staff_code" class="badge bg-dark font-monospace px-2 py-1">
          {{ user.staff_code }}
        </span>
        <span v-if="user" class="badge rounded-pill fw-semibold px-2 py-1" :class="userRoleClass[user.role]">
          {{ userRoles[user.role] || user.role }}
        </span>
      </div>
      <span v-if="user?.department" class="text-secondary small">Bộ phận: {{ user.department }}</span>
    </div>

    <div v-if="user && canManageUsers" class="d-flex flex-wrap gap-2">
      <button type="button" class="btn btn-outline-primary btn-sm fw-semibold" @click="openEditModal">
        <i class="bi bi-pencil-square me-1"></i>Sửa thông tin
      </button>
      <button
        v-if="isInternalAccount"
        type="button"
        class="btn btn-outline-dark btn-sm fw-semibold"
        @click="openRoleModal"
      >
        <i class="bi bi-shield-check me-1"></i>Đổi vai trò
      </button>
      <button
        v-if="isInternalAccount"
        type="button"
        class="btn btn-outline-warning text-dark btn-sm fw-semibold"
        @click="openPasswordModal"
      >
        <i class="bi bi-key me-1"></i>Đặt lại mật khẩu
      </button>
      <button
        v-if="!isSelf"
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

  <div v-if="loading" class="text-secondary text-center py-5" role="status">Đang tải thông tin…</div>
  <div v-else-if="loadError" class="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
    {{ loadError }}
    <button type="button" class="btn btn-sm btn-outline-danger" @click="reload++">Thử lại</button>
  </div>

  <template v-else-if="user">
    <!-- Thông tin tài khoản & Hồ sơ nhân sự -->
    <section class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3 p-lg-4">
        <h2 class="h5 fw-bold mb-3">Thông tin tài khoản</h2>
        <dl class="row g-3 mb-0">
          <div v-if="isInternalAccount" class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Mã nhân viên</dt>
            <dd class="mb-0">
              <span v-if="user.staff_code" class="font-monospace fw-bold text-dark me-1">{{ user.staff_code }}</span>
              <span v-else class="text-muted">Chưa gán (Tài khoản gốc)</span>
              <span v-if="user.staff_code" class="badge bg-light text-secondary border ms-1" title="Mã nhân viên là duy nhất và không thể thay đổi">
                <i class="bi bi-lock-fill me-1"></i>Cố định
              </span>
            </dd>
          </div>
          <div class="col-12 col-md-6 col-xl-3">
            <dt class="small text-secondary">Email</dt>
            <dd class="mb-0 text-break">{{ user.email }}</dd>
          </div>
          <div class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Số điện thoại</dt>
            <dd class="mb-0">{{ user.phone || '—' }}</dd>
          </div>
          <div class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Vai trò</dt>
            <dd class="mb-0">
              <span class="badge rounded-pill fw-semibold px-2 py-1" :class="userRoleClass[user.role]">
                {{ userRoles[user.role] || user.role }}
              </span>
            </dd>
          </div>
          <div v-if="isInternalAccount" class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Bộ phận</dt>
            <dd class="mb-0">{{ user.department || '—' }}</dd>
          </div>
          <div v-if="isInternalAccount && user.staff_profile?.creator" class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Người tạo hồ sơ</dt>
            <dd class="mb-0">{{ user.staff_profile.creator.full_name }}</dd>
          </div>
          <div class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Ngày tạo</dt>
            <dd class="mb-0">{{ formatUserDate(user.created_at) }}</dd>
          </div>
          <div class="col-6 col-md-4 col-xl-3">
            <dt class="small text-secondary">Trạng thái</dt>
            <dd class="mb-0">
              <span class="badge rounded-pill" :class="userStatusClass[user.status]">{{ userStatuses[user.status] }}</span>
            </dd>
          </div>
          <div v-if="user.role === 'customer'" class="col-6 col-md-4 col-xl-3">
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

    <!-- Đơn hàng gần đây (Khách hàng) -->
    <section v-if="user.role === 'customer'" class="card border-0 shadow-sm rounded-4 mb-4">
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

    <!-- Nhật ký quản trị tài khoản (Chỉ Admin) -->
    <section v-if="canManageUsers" class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3 p-lg-4">
        <h2 class="h5 fw-bold mb-3">Lịch sử tác động tài khoản</h2>
        <p v-if="!history.length" class="text-secondary mb-0">Chưa có lịch sử thay đổi quản trị nào.</p>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th scope="col" class="text-nowrap">Thời gian</th>
                <th scope="col">Hành động</th>
                <th scope="col">Chi tiết thay đổi</th>
                <th scope="col">Lý do</th>
                <th scope="col" class="text-nowrap">Người thực hiện</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in history" :key="item.id">
                <td class="text-nowrap small text-secondary">{{ formatUserDate(item.created_at) }}</td>
                <td class="fw-semibold small">{{ auditActionLabels[item.action] || item.action }}</td>
                <td class="small">
                  <template v-if="item.action === 'role_changed'">
                    <span class="text-secondary">{{ userRoles[item.previous_value] || item.previous_value }}</span>
                    <i class="bi bi-arrow-right mx-1"></i>
                    <strong class="text-primary">{{ userRoles[item.new_value] || item.new_value }}</strong>
                  </template>
                  <template v-else-if="item.action === 'created_staff'">
                    Vai trò: <strong>{{ userRoles[item.new_value] || item.new_value }}</strong>
                  </template>
                  <template v-else-if="item.action === 'locked' || item.action === 'unlocked'">
                    <span class="text-secondary">{{ userStatuses[item.previous_value] || item.previous_value }}</span>
                    <i class="bi bi-arrow-right mx-1"></i>
                    <strong>{{ userStatuses[item.new_value] || item.new_value }}</strong>
                  </template>
                  <template v-else>—</template>
                </td>
                <td class="small text-break">{{ item.reason }}</td>
                <td class="text-nowrap small">{{ item.actor?.full_name || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Dialog Khóa / Mở khóa tài khoản -->
    <dialog ref="statusDialog" class="user-status-dialog border-0 rounded-4 shadow p-4" aria-labelledby="status-dialog-title" @cancel="handleCancel">
      <form @submit.prevent="saveStatus">
        <h2 id="status-dialog-title" class="h5 fw-bold">{{ actionLabel }}</h2>
        <p class="text-secondary text-break small">
          {{ user.email }} · {{ user.status === 'locked' ? 'Tài khoản có thể đăng nhập trở lại.' : 'Phiên đang dùng sẽ bị thu hồi ngay lập tức và tài khoản không thể đăng nhập.' }}
        </p>
        <label for="user-status-reason" class="form-label fw-semibold small">Lý do <span class="text-danger">*</span></label>
        <textarea
          id="user-status-reason"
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

    <!-- Dialog Sửa thông tin cơ bản (khóa cứng Mã NV) -->
    <dialog ref="editDialog" class="user-status-dialog border-0 rounded-4 shadow p-4" @cancel="handleCancel">
      <form @submit.prevent="saveInfo">
        <h2 class="h5 fw-bold mb-3">Cập nhật thông tin tài khoản</h2>
        <div v-if="isInternalAccount && user.staff_code" class="mb-3">
          <label class="form-label small fw-semibold text-secondary">Mã nhân viên (Không thể thay đổi)</label>
          <input type="text" class="form-control font-monospace bg-light" :value="user.staff_code" disabled readonly />
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Họ và tên <span class="text-danger">*</span></label>
          <input v-model="editForm.full_name" type="text" class="form-control" maxlength="150" required :disabled="saving" />
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Số điện thoại</label>
          <input v-model="editForm.phone" type="text" class="form-control" maxlength="20" :disabled="saving" />
        </div>
        <div v-if="isInternalAccount" class="mb-3">
          <label class="form-label small fw-semibold">Bộ phận</label>
          <input v-model="editForm.department" type="text" class="form-control" maxlength="100" :disabled="saving" />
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

    <!-- Dialog Đổi vai trò (Phân quyền) -->
    <dialog ref="roleDialog" class="user-status-dialog border-0 rounded-4 shadow p-4" @cancel="handleCancel">
      <form @submit.prevent="saveRole">
        <h2 class="h5 fw-bold mb-2">Phân quyền vai trò nhân sự</h2>
        <p class="text-secondary small mb-3">
          Khi thay đổi vai trò, phiên đăng nhập hiện tại của nhân sự sẽ được thu hồi để áp dụng quyền mới ngay lập tức.
        </p>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Vai trò mới <span class="text-danger">*</span></label>
          <select v-model="roleForm.role" class="form-select" required :disabled="saving || isSelf">
            <option v-for="(label, val) in internalRoles" :key="val" :value="val">{{ label }}</option>
          </select>
          <div v-if="isSelf" class="form-text text-danger">Bạn không thể tự thay đổi vai trò của chính mình.</div>
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Lý do phân quyền <span class="text-danger">*</span></label>
          <textarea
            v-model="roleForm.reason"
            class="form-control"
            rows="3"
            maxlength="500"
            placeholder="VD: Điều chuyển sang phụ trách quản lý cửa hàng"
            required
            :disabled="saving || isSelf"
          ></textarea>
        </div>
        <p v-if="actionError" class="text-danger mt-2 mb-0 small" role="alert">{{ actionError }}</p>
        <div class="d-flex justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="roleDialog.close()">Hủy</button>
          <button
            type="submit"
            class="btn btn-dark fw-semibold"
            :disabled="saving || isSelf || !roleForm.reason.trim()"
          >{{ saving ? 'Đang lưu…' : 'Xác nhận đổi vai trò' }}</button>
        </div>
      </form>
    </dialog>

    <!-- Dialog Đặt lại mật khẩu nhân viên -->
    <dialog ref="passwordDialog" class="user-status-dialog border-0 rounded-4 shadow p-4" @cancel="handleCancel">
      <form @submit.prevent="saveResetPassword">
        <h2 class="h5 fw-bold mb-2">Đặt lại mật khẩu nhân sự</h2>
        <p class="text-secondary small mb-3">
          Cấp mật khẩu mới cho <strong>{{ user.full_name }}</strong> ({{ user.email }}). Mọi phiên đăng nhập cũ sẽ bị đăng xuất.
        </p>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Mật khẩu mới <span class="text-danger">*</span></label>
          <input
            v-model="passwordForm.new_password"
            type="password"
            class="form-control"
            minlength="6"
            maxlength="100"
            placeholder="Tối thiểu 6 ký tự"
            required
            :disabled="saving"
          />
        </div>
        <div class="mb-3">
          <label class="form-label small fw-semibold">Lý do đặt lại <span class="text-danger">*</span></label>
          <textarea
            v-model="passwordForm.reason"
            class="form-control"
            rows="2"
            maxlength="500"
            placeholder="VD: Nhân viên quên mật khẩu, yêu cầu cấp lại"
            required
            :disabled="saving"
          ></textarea>
        </div>
        <p v-if="actionError" class="text-danger mt-2 mb-0 small" role="alert">{{ actionError }}</p>
        <div class="d-flex justify-content-end gap-2 mt-4">
          <button type="button" class="btn btn-outline-secondary" :disabled="saving" @click="passwordDialog.close()">Hủy</button>
          <button
            type="submit"
            class="btn btn-warning fw-semibold"
            :disabled="saving || passwordForm.new_password.length < 6 || !passwordForm.reason.trim()"
          >{{ saving ? 'Đang lưu…' : 'Đặt lại mật khẩu' }}</button>
        </div>
      </form>
    </dialog>
  </template>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { adminUserService } from '@/services/adminService'
import { useAuthStore } from '@/stores/authStore'
import {
  auditActionLabels,
  formatUserDate,
  internalRoles,
  userRoleClass,
  userRoles,
  userStatuses,
  userStatusClass,
} from '@/utils/adminUsers'

const route = useRoute()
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
const roleDialog = ref(null)
const passwordDialog = ref(null)

const reason = ref('')
const editForm = reactive({ full_name: '', phone: '', department: '' })
const roleForm = reactive({ role: 'manager', reason: '' })
const passwordForm = reactive({ new_password: '', reason: '' })

const isInternalAccount = computed(() => ['admin', 'manager', 'warehouse_staff'].includes(user.value?.role))
const isSelf = computed(() => Number(user.value?.user_id) === Number(authStore.user?.user_id))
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
    orders.value = detail.recent_orders || []
    lock.value = detail.lock
    history.value = detail.history || []
  } catch (cause) {
    if (!controller.signal.aborted) loadError.value = cause.response?.data?.message || 'Không thể tải thông tin tài khoản.'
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
    department: user.value?.department || '',
  })
  editDialog.value?.showModal()
}

function openRoleModal() {
  actionError.value = ''
  Object.assign(roleForm, {
    role: user.value?.role || 'manager',
    reason: '',
  })
  roleDialog.value?.showModal()
}

function openPasswordModal() {
  actionError.value = ''
  Object.assign(passwordForm, {
    new_password: '',
    reason: '',
  })
  passwordDialog.value?.showModal()
}

async function saveStatus() {
  if (saving.value || !reason.value.trim()) return
  const id = route.params.id
  const status = user.value.status === 'locked' ? 'active' : 'locked'
  saving.value = true
  actionError.value = ''
  try {
    const result = await adminUserService.updateStatus(id, { status, reason: reason.value.trim() })
    statusDialog.value?.close()
    const success = status === 'locked' ? 'Đã khóa tài khoản và thu hồi phiên đăng nhập.' : 'Đã mở khóa tài khoản.'
    notice.value = result.changed ? success : 'Tài khoản đã ở trạng thái đã chọn.'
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
      department: isInternalAccount.value ? editForm.department.trim() : undefined,
    })
    editDialog.value?.close()
    if (isSelf.value) {
      authStore.updateUser({
        full_name: editForm.full_name.trim(),
        phone: editForm.phone.trim() || null,
        department: editForm.department.trim() || null,
      })
    }
    notice.value = res.message || 'Đã cập nhật thông tin tài khoản.'
    reload.value++
  } catch (cause) {
    actionError.value = cause.response?.data?.message || 'Không thể cập nhật thông tin.'
  } finally {
    saving.value = false
  }
}

async function saveRole() {
  if (saving.value || !roleForm.reason.trim()) return
  saving.value = true
  actionError.value = ''
  try {
    const res = await adminUserService.updateRole(route.params.id, {
      role: roleForm.role,
      reason: roleForm.reason.trim(),
    })
    roleDialog.value?.close()
    notice.value = res.changed
      ? `Đã chuyển vai trò sang "${userRoles[roleForm.role]}" và thu hồi phiên đăng nhập cũ.`
      : 'Tài khoản đã có vai trò này.'
    reload.value++
  } catch (cause) {
    actionError.value = cause.response?.data?.message || 'Không thể cập nhật vai trò.'
  } finally {
    saving.value = false
  }
}

async function saveResetPassword() {
  if (saving.value || passwordForm.new_password.length < 6 || !passwordForm.reason.trim()) return
  saving.value = true
  actionError.value = ''
  try {
    const res = await adminUserService.resetPassword(route.params.id, {
      new_password: passwordForm.new_password,
      reason: passwordForm.reason.trim(),
    })
    passwordDialog.value?.close()
    notice.value = res.message || 'Đã đặt lại mật khẩu thành công.'
    reload.value++
  } catch (cause) {
    actionError.value = cause.response?.data?.message || 'Không thể đặt lại mật khẩu.'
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
