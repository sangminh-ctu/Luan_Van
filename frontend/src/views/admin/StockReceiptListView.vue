<template>
  <div class="container-fluid py-2">
    <!-- Tiêu đề & Nút thao tác -->
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h4 class="fw-bold text-dark mb-1">Quản lý Phiếu Nhập Kho</h4>
        <p class="text-muted small mb-0">Theo dõi lịch sử chứng từ nhập hàng hóa từ nhà cung cấp vào kho</p>
      </div>
      <div class="d-flex gap-2">
        <router-link to="/admin/inventory" class="btn btn-outline-secondary shadow-sm">
          <i class="bi bi-boxes me-1"></i> Báo cáo tồn kho
        </router-link>
        <router-link v-if="canCreateReceipt" to="/admin/stock-receipts/create" class="btn btn-primary shadow-sm">
          <i class="bi bi-plus-circle me-1"></i> Lập phiếu nhập mới
        </router-link>
      </div>
    </div>

    <!-- Thông báo lỗi / thành công -->
    <div v-if="alertMsg" :class="`alert ${alertType === 'success' ? 'alert-success' : 'alert-danger'} alert-dismissible fade show shadow-sm`" role="alert">
      {{ alertMsg }}
      <button type="button" class="btn-close" @click="alertMsg = ''"></button>
    </div>

    <!-- Bộ lọc & Tìm kiếm -->
    <div class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3">
        <div class="row g-2 align-items-center">
          <div class="col-md-4">
            <div class="input-group">
              <span class="input-group-text bg-white border-end-0 text-muted"><i class="bi bi-search"></i></span>
              <input 
                type="text" 
                class="form-control border-start-0 ps-0 shadow-none" 
                v-model="filters.search" 
                placeholder="Tìm mã phiếu, ghi chú..."
                @keyup.enter="handleSearch"
              >
            </div>
          </div>
          <div class="col-md-3">
            <select class="form-select shadow-none" v-model="filters.supplier_id" @change="handleSearch">
              <option value="">Tất cả Nhà cung cấp</option>
              <option v-for="s in suppliersList" :key="s.supplier_id" :value="s.supplier_id">
                {{ s.supplier_name }}
              </option>
            </select>
          </div>
          <div class="col-md-3">
            <select class="form-select shadow-none" v-model="filters.status" @change="handleSearch">
              <option value="">Tất cả trạng thái</option>
              <option value="pending">Chờ duyệt (Pending)</option>
              <option value="completed">Đã hoàn thành</option>
              <option value="cancelled">Đã hủy</option>
            </select>
          </div>
          <div class="col-md-2 d-flex gap-2">
            <button class="btn btn-primary w-100" @click="handleSearch">Lọc</button>
            <button class="btn btn-light" @click="resetFilter" title="Đặt lại bộ lọc"><i class="bi bi-arrow-counterclockwise"></i></button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bảng danh sách phiếu -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden mb-4">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th scope="col" class="ps-4" style="width: 170px;">Mã phiếu</th>
              <th scope="col">Đối tác / Nhà cung cấp</th>
              <th scope="col" class="text-end" style="width: 150px;">Tổng giá trị</th>
              <th scope="col" style="width: 170px;">Ngày tạo</th>
              <th scope="col" class="text-center" style="width: 140px;">Trạng thái</th>
              <th scope="col" class="text-end pe-4" style="width: 160px;">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="6" class="text-center py-5">
                <div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>
              </td>
            </tr>
            <tr v-else-if="receipts.length === 0">
              <td colspan="6" class="text-center py-5 text-muted">
                <i class="bi bi-journal-x fs-1 d-block mb-2 text-secondary opacity-50"></i>
                Không tìm thấy phiếu nhập kho nào.
              </td>
            </tr>
            <tr v-else v-for="receipt in receipts" :key="receipt.receipt_id">
              <!-- Mã phiếu -->
              <td class="ps-4">
                <span class="font-monospace fw-bold text-dark">{{ receipt.receipt_code }}</span>
              </td>

              <!-- Nhà cung cấp / Ghi chú -->
              <td>
                <div class="fw-bold text-dark">
                  {{ receipt.supplier_name || 'Không xác định' }}
                </div>
                <small v-if="receipt.note" class="text-muted text-truncate d-block" style="max-width: 250px;" :title="receipt.note">
                  {{ receipt.note }}
                </small>
              </td>

              <!-- Tổng giá trị -->
              <td class="text-end fw-bold text-dark">
                {{ formatCurrency(receipt.total_cost) }}
              </td>

              <!-- Ngày tạo -->
              <td>
                <div class="small text-secondary">{{ formatDate(receipt.created_date) }}</div>
                <small v-if="receipt.creator?.full_name" class="text-muted d-block" style="font-size: 11px;">
                  Lập bởi: {{ receipt.creator.full_name }}
                </small>
                <small v-if="receipt.approver?.full_name && receipt.status !== 'pending'" class="text-muted d-block" style="font-size: 11px;">
                  {{ receipt.status === 'cancelled' ? 'Hủy bởi:' : 'Duyệt bởi:' }} {{ receipt.approver.full_name }}
                </small>
              </td>

              <!-- Trạng thái -->
              <td class="text-center">
                <span 
                  class="badge px-3 py-2"
                  :class="getStatusBadgeClass(receipt.status)"
                >
                  {{ getStatusText(receipt.status) }}
                </span>
              </td>

              <!-- Thao tác -->
              <td class="text-end pe-4">
                <button 
                  class="btn btn-sm btn-outline-info me-1" 
                  @click="viewDetails(receipt.receipt_id)"
                  title="Xem chi tiết"
                >
                  <i class="bi bi-eye"></i>
                </button>

                <!-- Nút Duyệt chỉ hiện khi Pending & có quyền duyệt -->
                <button 
                  v-if="receipt.status === 'pending' && canApproveReceipt"
                  class="btn btn-sm btn-outline-success me-1" 
                  @click="openCompleteModal(receipt)"
                  title="Duyệt hoàn tất phiếu"
                >
                  <i class="bi bi-check-lg"></i>
                </button>

                <!-- Nút Hủy chỉ hiện khi Pending & có quyền hủy phiếu này -->
                <button 
                  v-if="receipt.status === 'pending' && canCancelReceipt(receipt)"
                  class="btn btn-sm btn-outline-danger" 
                  @click="openCancelModal(receipt)"
                  title="Hủy phiếu"
                >
                  <i class="bi bi-x-lg"></i>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Phân trang -->
      <div v-if="pagination.totalPages > 1" class="card-footer bg-white border-0 py-3">
        <BasePagination
          :page="pagination.page"
          :total-pages="pagination.totalPages"
          :total="pagination.total"
          item-label="phiếu"
          :disabled="isLoading"
          @change="changePage"
        />
      </div>
    </div>

    <!-- MODAL XEM CHI TIẾT PHIẾU -->
    <div v-if="showDetailModal" class="modal-backdrop fade show" style="opacity: 0.5;"></div>
    <div v-if="showDetailModal" class="modal fade show d-block" tabindex="-1">
      <div class="modal-dialog modal-dialog-centered modal-lg">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-bottom-0 pb-0 pt-4 px-4">
            <h5 class="modal-title fw-bold text-dark">
              Chi tiết phiếu: <span class="text-primary font-monospace">{{ selectedReceipt?.receipt_code }}</span>
            </h5>
            <button type="button" class="btn-close" @click="showDetailModal = false"></button>
          </div>
          <div class="modal-body p-4">
            <!-- Banner cảnh báo khi phiếu Đã hủy -->
            <div v-if="selectedReceipt?.status === 'cancelled'" class="alert alert-danger border-danger-subtle rounded-3 py-2 px-3 mb-3">
              <div class="fw-bold text-danger d-flex align-items-center gap-2">
                <i class="bi bi-slash-circle-fill"></i>
                <span>PHIẾU ĐÃ HỦY</span>
              </div>
              <div v-if="selectedReceipt?.cancel_reason" class="small text-dark mt-1 ps-4">
                <strong>Lý do:</strong> {{ selectedReceipt.cancel_reason }}
              </div>
            </div>

            <!-- Khung thông tin chứng từ 2 cột -->
            <div class="bg-light border rounded-3 p-3 mb-3 small">
              <div class="row g-2">
                <div class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">Loại phiếu:</span>
                  <strong class="text-dark">{{ selectedReceipt?.type === 'import' ? 'Nhập kho' : 'Xuất kho' }}</strong>
                </div>
                <div class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">Ngày tạo:</span>
                  <strong class="text-dark">{{ formatDate(selectedReceipt?.created_date) }}</strong>
                </div>
                <div class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">
                    {{ selectedReceipt?.type === 'import' ? 'Nhà cung cấp:' : 'Hình thức:' }}
                  </span>
                  <strong :class="selectedReceipt?.type === 'import' ? 'text-primary' : 'text-dark'">
                    {{ selectedReceipt?.type === 'import' ? (selectedReceipt?.supplier_name || 'Không xác định') : 'Xuất kho nội bộ' }}
                  </strong>
                  <!-- Thông tin liên hệ nếu có -->
                  <div v-if="selectedReceipt?.supplier" class="small text-muted mt-1 ps-2 border-start">
                    <div v-if="selectedReceipt.supplier.contact_person">
                      <i class="bi bi-person me-1"></i>Liên hệ: {{ selectedReceipt.supplier.contact_person }}
                    </div>
                    <div v-if="selectedReceipt.supplier.phone">
                      <i class="bi bi-telephone me-1"></i>SĐT: {{ selectedReceipt.supplier.phone }}
                    </div>
                    <div v-if="selectedReceipt.supplier.email">
                      <i class="bi bi-envelope me-1"></i>Email: {{ selectedReceipt.supplier.email }}
                    </div>
                  </div>
                </div>
                <div class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">Trạng thái:</span>
                  <span class="badge" :class="getStatusBadgeClass(selectedReceipt?.status)">{{ getStatusText(selectedReceipt?.status) }}</span>
                </div>
                <div class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">Người lập:</span>
                  <strong class="text-dark">{{ selectedReceipt?.creator?.full_name || '—' }}</strong>
                </div>
                <div v-if="selectedReceipt?.status !== 'pending'" class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">
                    {{ selectedReceipt?.status === 'cancelled' ? 'Người hủy:' : 'Người duyệt:' }}
                  </span>
                  <strong class="text-dark">{{ selectedReceipt?.approver?.full_name || '—' }}</strong>
                </div>
                <div v-if="selectedReceipt?.status !== 'pending' && selectedReceipt?.approved_at" class="col-sm-6">
                  <span class="text-secondary d-inline-block" style="width: 110px;">
                    {{ selectedReceipt?.status === 'cancelled' ? 'Thời gian hủy:' : 'Thời gian duyệt:' }}
                  </span>
                  <strong class="text-dark">{{ formatDate(selectedReceipt.approved_at) }}</strong>
                </div>
                <div v-if="selectedReceipt?.note" class="col-12 pt-2 border-top mt-2">
                  <span class="text-secondary d-inline-block" style="width: 110px;">Ghi chú:</span>
                  <span class="text-dark">{{ selectedReceipt.note }}</span>
                </div>
              </div>
            </div>

            <div class="table-responsive rounded-3 border">
              <table class="table table-sm align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th scope="col" class="ps-3">#</th>
                    <th scope="col">Tên sách</th>
                    <th scope="col" class="text-center" style="width: 100px;">Số lượng</th>
                    <th scope="col" class="text-end" style="width: 130px;">Đơn giá</th>
                    <th scope="col" class="text-end pe-3" style="width: 150px;">Thành tiền</th>
                  </tr>
                </thead>
                <tbody :class="{ 'opacity-50': selectedReceipt?.status === 'cancelled' }">
                  <tr v-for="(item, idx) in selectedReceipt?.details" :key="idx">
                    <td class="ps-3 text-muted">{{ idx + 1 }}</td>
                    <td>
                      <div class="fw-bold text-dark">{{ item.book?.title }}</div>
                      <small class="text-secondary">{{ item.book?.isbn ? 'Mã sản phẩm: ' + item.book.isbn : '' }}</small>
                    </td>
                    <td class="text-center fw-bold">{{ item.quantity }}</td>
                    <td class="text-end">{{ formatCurrency(item.unit_cost) }}</td>
                    <td class="text-end pe-3 fw-bold">{{ formatCurrency(item.quantity * (item.unit_cost || 0)) }}</td>
                  </tr>
                </tbody>
                <tfoot class="table-light">
                  <tr>
                    <td colspan="4" class="text-end fw-bold" :class="{ 'text-muted': selectedReceipt?.status === 'cancelled' }">
                      {{ selectedReceipt?.status === 'cancelled' ? 'Giá trị phiếu (không ghi nhận):' : 'Tổng cộng:' }}
                    </td>
                    <td 
                      class="text-end pe-3 fw-bold fs-6"
                      :class="selectedReceipt?.status === 'cancelled' ? 'text-muted text-decoration-line-through' : 'text-danger'"
                    >
                      {{ formatCurrency(selectedReceipt?.total_cost) }}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div class="d-flex justify-content-end gap-2 mt-4">
              <button type="button" class="btn btn-light" @click="showDetailModal = false">Đóng</button>
              <button 
                v-if="selectedReceipt?.status === 'pending' && canApproveReceipt" 
                type="button" 
                class="btn btn-success" 
                @click="openCompleteModal(selectedReceipt)"
              >
                <i class="bi bi-check-circle me-1"></i> Duyệt phiếu này
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL XÁC NHẬN DUYỆT PHIẾU -->
    <div v-if="showCompleteModal" class="modal-backdrop fade show" style="opacity: 0.5;"></div>
    <div v-if="showCompleteModal" class="modal fade show d-block" tabindex="-1">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-bottom-0 pb-0">
            <h5 class="modal-title fw-bold text-success"><i class="bi bi-check-circle me-2"></i>Xác nhận duyệt phiếu</h5>
            <button type="button" class="btn-close" @click="showCompleteModal = false"></button>
          </div>
          <div class="modal-body p-4">
            <p class="mb-2">
              Bạn có chắc chắn muốn duyệt hoàn tất phiếu <strong>{{ targetReceipt?.receipt_code }}</strong>?
            </p>
            <div class="alert alert-warning small mb-0">
              <i class="bi bi-exclamation-triangle-fill me-1"></i>
              Hành động này sẽ <strong>{{ targetReceipt?.type === 'import' ? 'cộng dồn' : 'khấu trừ' }}</strong> số lượng trực tiếp vào tồn kho và không thể hoàn tác.
            </div>
            <div class="d-flex justify-content-end gap-2 mt-4">
              <button type="button" class="btn btn-light" @click="showCompleteModal = false">Hủy bỏ</button>
              <button 
                type="button" 
                class="btn btn-success px-4" 
                :disabled="isSubmitting"
                @click="confirmComplete"
              >
                <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
                Xác nhận Duyệt
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- MODAL HỦY PHIẾU -->
    <div v-if="showCancelModal" class="modal-backdrop fade show" style="opacity: 0.5;"></div>
    <div v-if="showCancelModal" class="modal fade show d-block" tabindex="-1">
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-bottom-0 pb-0">
            <h5 class="modal-title fw-bold text-danger"><i class="bi bi-x-circle me-2"></i>Hủy phiếu kho</h5>
            <button type="button" class="btn-close" @click="showCancelModal = false"></button>
          </div>
          <div class="modal-body p-4">
            <p class="mb-3">
              Bạn đang yêu cầu hủy phiếu <strong>{{ targetReceipt?.receipt_code }}</strong>.
            </p>
            <div class="mb-3">
              <label class="form-label small fw-bold text-secondary">
                Lý do hủy <span class="text-danger">*</span>
              </label>
              <textarea
                class="form-control"
                :class="{ 'is-invalid': cancelReasonError }"
                rows="3"
                maxlength="500"
                v-model="cancelReason"
                placeholder="Nhập lý do hủy phiếu này..."
                @input="cancelReasonError = ''"
              ></textarea>
              <div class="d-flex justify-content-between align-items-center mt-1">
                <div v-if="cancelReasonError" class="invalid-feedback d-block m-0">
                  {{ cancelReasonError }}
                </div>
                <small class="text-muted ms-auto">{{ cancelReason.trim().length }}/500</small>
              </div>
            </div>
            <div class="d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-light" @click="showCancelModal = false">Bỏ qua</button>
              <button 
                type="button" 
                class="btn btn-danger px-4" 
                :disabled="isSubmitting"
                @click="confirmCancel"
              >
                <span v-if="isSubmitting" class="spinner-border spinner-border-sm me-2"></span>
                Xác nhận Hủy
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRealtimeSync } from '@/composables/useRealtimeSync'
import { useRoute } from 'vue-router'
import { inventoryService, supplierService } from '@/services/adminService'
import { useAuthStore } from '@/stores/authStore'
import BasePagination from '@/components/common/BasePagination.vue'

const route = useRoute()
const authStore = useAuthStore()
const canCreateReceipt = computed(() => authStore.hasPermission('stock_receipts.create'))
const canApproveReceipt = computed(() => authStore.hasPermission('stock_receipts.approve'))
function canCancelReceipt(receipt) {
  if (canApproveReceipt.value) return true
  return authStore.hasPermission('stock_receipts.cancel') &&
    Number(receipt?.created_by) === Number(authStore.user?.user_id)
}
const receipts = ref([])
const suppliersList = ref([])
const isLoading = ref(false)
const isSubmitting = ref(false)
const alertMsg = ref('')
const alertType = ref('success')

// Modals state
const showDetailModal = ref(false)
const selectedReceipt = ref(null)

const showCompleteModal = ref(false)
const targetReceipt = ref(null)

const showCancelModal = ref(false)
const cancelReason = ref('')
const cancelReasonError = ref('')

const filters = reactive({
  search: '',
  supplier_id: '',
  type: 'import',
  status: '',
  page: 1,
  limit: 15
})

const pagination = reactive({
  total: 0,
  page: 1,
  limit: 15,
  totalPages: 1
})

const fetchSuppliers = async () => {
  try {
    suppliersList.value = await supplierService.getOptions()
  } catch (e) {
    console.error('Lỗi tải danh mục nhà cung cấp:', e)
  }
}

const fetchReceipts = async ({ silent = false } = {}) => {
  try {
    if (!silent) isLoading.value = true
    const res = await inventoryService.getReceipts({ ...filters })
    receipts.value = res.receipts
    pagination.total = res.pagination.total
    pagination.page = res.pagination.page
    pagination.totalPages = res.pagination.totalPages
  } catch (error) {
    if (!silent) {
      alertType.value = 'danger'
      alertMsg.value = 'Lỗi tải danh sách phiếu kho: ' + (error.response?.data?.message || error.message)
    }
  } finally {
    if (!silent) isLoading.value = false
  }
}

useRealtimeSync(['admin.inventory.updated'], () => fetchReceipts({ silent: true }))

const handleSearch = () => {
  filters.page = 1
  fetchReceipts()
}

const resetFilter = () => {
  filters.search = ''
  filters.supplier_id = ''
  filters.type = 'import'
  filters.status = ''
  filters.page = 1
  fetchReceipts()
}

const changePage = (newPage) => {
  filters.page = newPage
  fetchReceipts()
}

// Xem chi tiết phiếu
const viewDetails = async (id) => {
  try {
    const res = await inventoryService.getReceiptById(id)
    selectedReceipt.value = res
    showDetailModal.value = true
  } catch (error) {
    alertType.value = 'danger'
    alertMsg.value = 'Lỗi xem chi tiết: ' + (error.response?.data?.message || error.message)
  }
}

// Mở modal duyệt phiếu
const openCompleteModal = (receipt) => {
  targetReceipt.value = receipt
  showDetailModal.value = false
  showCompleteModal.value = true
}

// Xác nhận duyệt phiếu
const confirmComplete = async () => {
  if (!targetReceipt.value) return
  try {
    isSubmitting.value = true
    const res = await inventoryService.completeReceipt(targetReceipt.value.receipt_id)
    alertType.value = 'success'
    alertMsg.value = res.message || 'Đã duyệt hoàn tất phiếu thành công!'
    showCompleteModal.value = false
    await fetchReceipts()
  } catch (error) {
    alertType.value = 'danger'
    alertMsg.value = error.response?.data?.message || 'Lỗi duyệt phiếu: ' + error.message
  } finally {
    isSubmitting.value = false
  }
}

// Mở modal hủy phiếu
const openCancelModal = (receipt) => {
  targetReceipt.value = receipt
  cancelReason.value = ''
  cancelReasonError.value = ''
  showCancelModal.value = true
}

// Xác nhận hủy phiếu
const confirmCancel = async () => {
  if (!targetReceipt.value) return
  const trimmedReason = cancelReason.value.trim()
  if (!trimmedReason) {
    cancelReasonError.value = 'Vui lòng nhập lý do hủy phiếu.'
    return
  }
  if (trimmedReason.length > 500) {
    cancelReasonError.value = 'Lý do hủy phiếu không được vượt quá 500 ký tự.'
    return
  }
  try {
    isSubmitting.value = true
    const res = await inventoryService.cancelReceipt(targetReceipt.value.receipt_id, trimmedReason)
    alertType.value = 'success'
    alertMsg.value = res.message || 'Đã hủy phiếu thành công!'
    showCancelModal.value = false
    await fetchReceipts()
  } catch (error) {
    const message = error.response?.data?.message || 'Lỗi hủy phiếu: ' + error.message
    if (error.response?.status === 400) {
      cancelReasonError.value = message
    } else {
      alertType.value = 'danger'
      alertMsg.value = message
    }
  } finally {
    isSubmitting.value = false
  }
}

// Helpers
const formatCurrency = (val) => {
  if (!val && val !== 0) return '0 đ'
  return Number(val).toLocaleString('vi-VN') + ' đ'
}

const formatDate = (dateStr) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const getStatusBadgeClass = (status) => {
  if (status === 'completed') return 'bg-success text-white'
  if (status === 'pending') return 'bg-warning-subtle text-warning-emphasis border border-warning'
  return 'bg-secondary text-white'
}

const getStatusText = (status) => {
  if (status === 'completed') return 'Hoàn tất'
  if (status === 'pending') return 'Chờ duyệt'
  if (status === 'cancelled') return 'Đã hủy'
  return status
}

onMounted(async () => {
  if (route.query.supplier_id) {
    filters.supplier_id = route.query.supplier_id
  }
  if (route.query.type) {
    filters.type = route.query.type
  }
  await Promise.all([
    fetchSuppliers(),
    fetchReceipts()
  ])
})
</script>
