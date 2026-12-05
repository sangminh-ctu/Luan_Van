<template>
  <div class="container-fluid py-2">
    <!-- Tiêu đề & Nút Thêm mới -->
    <div class="d-flex justify-content-between align-items-center mb-4">
      <h4 class="fw-bold text-dark mb-0">Quản lý Nhà xuất bản</h4>
      <button class="btn btn-primary shadow-sm" @click="openModal()">
        <i class="bi bi-plus-circle me-2"></i> Thêm NXB mới
      </button>
    </div>

    <!-- Thông báo lỗi/thành công -->
    <div v-if="alertMsg" class="alert alert-dismissible fade show shadow-sm" :class="alertType === 'danger' ? 'alert-danger' : 'alert-info'" role="alert">
      {{ alertMsg }}
      <button type="button" class="btn-close" @click="alertMsg = ''"></button>
    </div>

    <!-- Bảng dữ liệu (Đã ẩn cột ID, hiển thị Mã NXB để đối chiếu) -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th scope="col" class="ps-4" style="width: 140px;">Mã NXB</th>
              <th scope="col" style="width: 250px;">Tên nhà xuất bản</th>
              <th scope="col">Địa chỉ</th>
              <th scope="col" class="text-end pe-4" style="width: 150px;">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="4" class="text-center py-4">
                <div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>
              </td>
            </tr>
            <tr v-else-if="publishers.length === 0">
              <td colspan="4" class="text-center py-4 text-muted">Chưa có dữ liệu nhà xuất bản.</td>
            </tr>
            <tr v-else v-for="pub in paginatedPublishers" :key="pub.publisher_id">
              <td class="ps-4">
                <span v-if="pub.publisher_code" class="badge bg-light text-secondary border px-2 py-1">{{ pub.publisher_code }}</span>
                <span v-else class="text-warning small fst-italic">Chưa có mã</span>
              </td>
              <td class="fw-bold text-dark">{{ pub.publisher_name }}</td>
              <td class="text-secondary small">{{ pub.address || 'Chưa có thông tin' }}</td>
              <td class="text-end pe-4">
                <button class="btn btn-sm btn-outline-primary me-2" @click="openModal(pub)" title="Sửa nhà xuất bản">
                  <i class="bi bi-pencil-square"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger" @click="deletePublisher(pub.publisher_id)" title="Xóa nhà xuất bản">
                  <i class="bi bi-trash"></i>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="totalPages > 1" class="card-footer bg-white border-0 py-3">
        <BasePagination
          :page="currentPage"
          :total-pages="totalPages"
          :total="publishers.length"
          item-label="nhà xuất bản"
          :disabled="isLoading"
          @change="changePage"
        />
      </div>
    </div>

    <!-- Modal Thêm/Sửa (Bootstrap 5 Styled Modal) -->
    <div v-if="showModal" class="modal-backdrop fade show" style="opacity: 0.5;"></div>
    <div v-if="showModal" class="modal fade show d-block" tabindex="-1" role="dialog">
      <div class="modal-dialog modal-dialog-centered" role="document">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-bottom-0 pb-0">
            <h5 class="modal-title fw-bold">{{ isEditing ? 'Cập nhật Nhà xuất bản' : 'Thêm Nhà xuất bản mới' }}</h5>
            <button type="button" class="btn-close" @click="closeModal()"></button>
          </div>
          <div class="modal-body">
            <div v-if="modalError" class="alert alert-danger py-2 small mb-3">
              <i class="bi bi-exclamation-circle me-1"></i>{{ modalError }}
            </div>
            <form @submit.prevent="savePublisher">
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Mã nhà xuất bản <span class="text-danger">*</span></label>
                <input
                  type="text"
                  class="form-control text-uppercase"
                  v-model="formData.publisher_code"
                  required
                  maxlength="20"
                  pattern="[A-Za-z0-9_\-]{2,20}"
                  title="2-20 ký tự: chữ không dấu, số, dấu - hoặc _"
                  placeholder="VD: NXB01, NXBTRE"
                >
                <div class="form-text">2-20 ký tự: chữ không dấu, số, dấu - hoặc _. Tự động viết hoa.</div>
              </div>
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Tên nhà xuất bản <span class="text-danger">*</span></label>
                <input type="text" class="form-control" v-model="formData.publisher_name" required maxlength="150" placeholder="Nhập tên nhà xuất bản...">
              </div>
              <div class="mb-4">
                <label class="form-label fw-bold text-secondary small">Địa chỉ</label>
                <input type="text" class="form-control" v-model="formData.address" maxlength="255" placeholder="Nhập địa chỉ trụ sở NXB...">
              </div>
              <div class="d-flex justify-content-end gap-2">
                <button type="button" class="btn btn-light" @click="closeModal()">Hủy bỏ</button>
                <button type="submit" class="btn btn-primary px-4" :disabled="isSaving">
                  <span v-if="isSaving" class="spinner-border spinner-border-sm me-2"></span>
                  Lưu lại
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
    <!-- End Modal -->
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { publisherService } from '@/services/adminService'
import BasePagination from '@/components/common/BasePagination.vue'

const PAGE_SIZE = 15
const publishers = ref([])
const currentPage = ref(1)
const isLoading = ref(false)
const alertMsg = ref('')
const alertType = ref('info')

const totalPages = computed(() => Math.max(1, Math.ceil(publishers.value.length / PAGE_SIZE)))
const paginatedPublishers = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return publishers.value.slice(start, start + PAGE_SIZE)
})

watch(totalPages, (maxPage) => {
  if (currentPage.value > maxPage) currentPage.value = maxPage
})

const changePage = (newPage) => {
  if (newPage >= 1 && newPage <= totalPages.value) {
    currentPage.value = newPage
  }
}

// Modal state
const showModal = ref(false)
const isEditing = ref(false)
const isSaving = ref(false)
const modalError = ref('')
const formData = ref({ publisher_id: null, publisher_code: '', publisher_name: '', address: '' })

const fetchPublishers = async () => {
  try {
    isLoading.value = true
    publishers.value = await publisherService.getAll()
  } catch (error) {
    alertType.value = 'danger'
    alertMsg.value = 'Lỗi tải danh sách nhà xuất bản: ' + (error.response?.data?.message || error.message)
  } finally {
    isLoading.value = false
  }
}

const openModal = (pub = null) => {
  modalError.value = ''
  if (pub) {
    isEditing.value = true
    formData.value = {
      publisher_id: pub.publisher_id,
      publisher_code: pub.publisher_code || '',
      publisher_name: pub.publisher_name || '',
      address: pub.address || ''
    }
  } else {
    isEditing.value = false
    formData.value = { publisher_id: null, publisher_code: '', publisher_name: '', address: '' }
  }
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
  modalError.value = ''
}

const savePublisher = async () => {
  try {
    isSaving.value = true
    modalError.value = ''
    const payload = {
      publisher_code: (formData.value.publisher_code || '').trim().toUpperCase(),
      publisher_name: (formData.value.publisher_name || '').trim(),
      address: formData.value.address
    }
    if (isEditing.value) {
      await publisherService.update(formData.value.publisher_id, payload)
      alertType.value = 'info'
      alertMsg.value = 'Cập nhật nhà xuất bản thành công!'
    } else {
      await publisherService.create(payload)
      alertType.value = 'info'
      alertMsg.value = 'Thêm nhà xuất bản thành công!'
    }
    closeModal()
    await fetchPublishers()
  } catch (error) {
    modalError.value = error.response?.data?.message || 'Lỗi lưu dữ liệu: ' + error.message
  } finally {
    isSaving.value = false
  }
}

const deletePublisher = async (id) => {
  if (!confirm('Bạn có chắc chắn muốn xóa nhà xuất bản này không?')) return
  try {
    await publisherService.delete(id)
    alertType.value = 'info'
    alertMsg.value = 'Đã xóa nhà xuất bản thành công!'
    await fetchPublishers()
  } catch (error) {
    alertType.value = 'danger'
    alertMsg.value = error.response?.data?.message || 'Lỗi xóa NXB: ' + error.message
  }
}

onMounted(() => {
  fetchPublishers()
})
</script>
