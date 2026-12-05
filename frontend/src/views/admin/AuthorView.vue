<template>
  <div class="container-fluid py-2">
    <!-- Tiêu đề & Nút Thêm mới -->
    <div class="d-flex justify-content-between align-items-center mb-4">
      <h4 class="fw-bold text-dark mb-0">Quản lý Tác giả</h4>
      <button class="btn btn-primary shadow-sm" @click="openModal()">
        <i class="bi bi-plus-circle me-2"></i> Thêm tác giả mới
      </button>
    </div>

    <!-- Thông báo lỗi/thành công -->
    <div v-if="alertMsg" class="alert alert-dismissible fade show shadow-sm" :class="alertType === 'danger' ? 'alert-danger' : 'alert-info'" role="alert">
      {{ alertMsg }}
      <button type="button" class="btn-close" @click="alertMsg = ''"></button>
    </div>

    <!-- Bảng dữ liệu (Đã ẩn cột ID, hiển thị Mã tác giả để đối chiếu) -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th scope="col" class="ps-4" style="width: 140px;">Mã tác giả</th>
              <th scope="col" style="width: 250px;">Tên tác giả</th>
              <th scope="col">Tiểu sử</th>
              <th scope="col" class="text-end pe-4" style="width: 150px;">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="4" class="text-center py-4">
                <div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>
              </td>
            </tr>
            <tr v-else-if="authors.length === 0">
              <td colspan="4" class="text-center py-4 text-muted">Chưa có dữ liệu tác giả.</td>
            </tr>
            <tr v-else v-for="author in paginatedAuthors" :key="author.author_id">
              <td class="ps-4">
                <span v-if="author.author_code" class="badge bg-light text-secondary border px-2 py-1">{{ author.author_code }}</span>
                <span v-else class="text-warning small fst-italic">Chưa có mã</span>
              </td>
              <td class="fw-bold text-dark">{{ author.author_name }}</td>
              <td class="text-secondary small">{{ author.bio || 'Chưa có thông tin' }}</td>
              <td class="text-end pe-4">
                <button class="btn btn-sm btn-outline-primary me-2" @click="openModal(author)" title="Sửa tác giả">
                  <i class="bi bi-pencil-square"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger" @click="deleteAuthor(author.author_id)" title="Xóa tác giả">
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
          :total="authors.length"
          item-label="tác giả"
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
            <h5 class="modal-title fw-bold">{{ isEditing ? 'Cập nhật Tác giả' : 'Thêm Tác giả mới' }}</h5>
            <button type="button" class="btn-close" @click="closeModal()"></button>
          </div>
          <div class="modal-body">
            <div v-if="modalError" class="alert alert-danger py-2 small mb-3">
              <i class="bi bi-exclamation-circle me-1"></i>{{ modalError }}
            </div>
            <form @submit.prevent="saveAuthor">
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Mã tác giả <span class="text-danger">*</span></label>
                <input
                  type="text"
                  class="form-control text-uppercase"
                  v-model="formData.author_code"
                  required
                  maxlength="20"
                  pattern="[A-Za-z0-9_\-]{2,20}"
                  title="2-20 ký tự: chữ không dấu, số, dấu - hoặc _"
                  placeholder="VD: TG01, NNA"
                >
                <div class="form-text">2-20 ký tự: chữ không dấu, số, dấu - hoặc _. Tự động viết hoa.</div>
              </div>
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Tên tác giả <span class="text-danger">*</span></label>
                <input type="text" class="form-control" v-model="formData.author_name" required maxlength="150" placeholder="Nhập tên tác giả...">
              </div>
              <div class="mb-4">
                <label class="form-label fw-bold text-secondary small">Tiểu sử</label>
                <textarea class="form-control" rows="3" v-model="formData.bio" placeholder="Nhập tóm tắt tiểu sử hoặc giới thiệu..."></textarea>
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
import { authorService } from '@/services/adminService'
import BasePagination from '@/components/common/BasePagination.vue'

const PAGE_SIZE = 15
const authors = ref([])
const currentPage = ref(1)
const isLoading = ref(false)
const alertMsg = ref('')
const alertType = ref('info')

const totalPages = computed(() => Math.max(1, Math.ceil(authors.value.length / PAGE_SIZE)))
const paginatedAuthors = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return authors.value.slice(start, start + PAGE_SIZE)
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
const formData = ref({ author_id: null, author_code: '', author_name: '', bio: '' })

const fetchAuthors = async () => {
  try {
    isLoading.value = true
    authors.value = await authorService.getAll()
  } catch (error) {
    alertType.value = 'danger'
    alertMsg.value = 'Lỗi tải danh sách tác giả: ' + (error.response?.data?.message || error.message)
  } finally {
    isLoading.value = false
  }
}

const openModal = (author = null) => {
  modalError.value = ''
  if (author) {
    isEditing.value = true
    formData.value = {
      author_id: author.author_id,
      author_code: author.author_code || '',
      author_name: author.author_name || '',
      bio: author.bio || ''
    }
  } else {
    isEditing.value = false
    formData.value = { author_id: null, author_code: '', author_name: '', bio: '' }
  }
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
  modalError.value = ''
}

const saveAuthor = async () => {
  try {
    isSaving.value = true
    modalError.value = ''
    const payload = {
      author_code: (formData.value.author_code || '').trim().toUpperCase(),
      author_name: (formData.value.author_name || '').trim(),
      bio: formData.value.bio
    }
    if (isEditing.value) {
      await authorService.update(formData.value.author_id, payload)
      alertType.value = 'info'
      alertMsg.value = 'Cập nhật tác giả thành công!'
    } else {
      await authorService.create(payload)
      alertType.value = 'info'
      alertMsg.value = 'Thêm tác giả thành công!'
    }
    closeModal()
    await fetchAuthors()
  } catch (error) {
    modalError.value = error.response?.data?.message || 'Lỗi lưu dữ liệu: ' + error.message
  } finally {
    isSaving.value = false
  }
}

const deleteAuthor = async (id) => {
  if (!confirm('Bạn có chắc chắn muốn xóa tác giả này không?')) return
  try {
    await authorService.delete(id)
    alertType.value = 'info'
    alertMsg.value = 'Đã xóa tác giả thành công!'
    await fetchAuthors()
  } catch (error) {
    alertType.value = 'danger'
    alertMsg.value = error.response?.data?.message || 'Lỗi xóa tác giả: ' + error.message
  }
}

onMounted(() => {
  fetchAuthors()
})
</script>
