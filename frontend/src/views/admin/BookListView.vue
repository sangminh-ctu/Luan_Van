<template>
  <div class="container-fluid py-2">
    <!-- Tiêu đề & Nút Thêm mới -->
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h4 class="fw-bold text-dark mb-1">{{ canManageBooks ? 'Quản lý Sách' : 'Tra cứu Danh mục Sách' }}</h4>
        <p class="text-muted small mb-0">
          {{ canManageBooks
            ? 'Quản lý danh mục sách, giá bán, tồn kho và trạng thái kinh doanh'
            : 'Kiểm tra thông tin sách, mã sản phẩm và số lượng tồn kho thực tế' }}
        </p>
      </div>
      <router-link v-if="canManageBooks" to="/admin/books/create" class="btn btn-primary shadow-sm">
        <i class="bi bi-plus-circle me-2"></i> Thêm sách mới
      </router-link>
    </div>

    <!-- Thông báo lỗi / thành công -->
    <div v-if="alertMsg" class="alert alert-dismissible fade show shadow-sm" :class="alertType === 'success' ? 'alert-success' : alertType === 'error' ? 'alert-danger' : 'alert-info'" role="alert">
      {{ alertMsg }}
      <button type="button" class="btn-close" @click="alertMsg = ''"></button>
    </div>

    <!-- Bộ lọc & Tìm kiếm -->
    <div class="card border-0 shadow-sm rounded-4 mb-4">
      <div class="card-body p-3">
        <div class="row g-2 align-items-center">
          <div class="col-md-5">
            <div class="input-group">
              <span class="input-group-text bg-white border-end-0 text-muted"><i class="bi bi-search"></i></span>
              <input 
                type="text" 
                class="form-control border-start-0 ps-0 shadow-none" 
                v-model="filters.search" 
                placeholder="Tìm theo tên sách hoặc mã sản phẩm..."
                @keyup.enter="handleSearch"
              >
            </div>
          </div>
          <div class="col-md-3">
            <select class="form-select shadow-none" v-model="filters.category_id" @change="handleSearch">
              <option value="">-- Tất cả thể loại --</option>
              <option v-for="cat in categories" :key="cat.category_id" :value="cat.category_id">
                {{ cat.category_name }}
              </option>
            </select>
          </div>
          <div class="col-md-2">
            <select class="form-select shadow-none" v-model="filters.is_active" @change="handleSearch">
              <option value="true">Đang hiển thị</option>
              <option value="false">Đang ẩn</option>
              <option value="">Tất cả trạng thái</option>
            </select>
          </div>
          <div class="col-md-2 d-flex gap-2">
            <button class="btn btn-primary w-100" @click="handleSearch">Lọc</button>
            <button class="btn btn-light" @click="resetFilter" title="Đặt lại bộ lọc"><i class="bi bi-arrow-counterclockwise"></i></button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bảng danh sách sách -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden mb-4">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th scope="col" class="ps-4" style="width: 80px;">Ảnh</th>
              <th scope="col" style="min-width: 260px;">Tên sách / Mã sản phẩm</th>
              <th scope="col" style="min-width: 140px;">Thể loại</th>
              <th scope="col" style="min-width: 140px;">Tác giả</th>
              <th scope="col" class="text-nowrap" style="min-width: 150px;">Giá bán</th>
              <th scope="col" class="text-center">Tồn kho</th>
              <th scope="col" class="text-center">Hiển thị</th>
              <th v-if="canManageBooks" scope="col" class="text-end pe-4" style="width: 140px;">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td :colspan="canManageBooks ? 8 : 7" class="text-center py-5">
                <div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>
              </td>
            </tr>
            <tr v-else-if="books.length === 0">
              <td :colspan="canManageBooks ? 8 : 7" class="text-center py-5 text-muted">
                <i class="bi bi-journal-x fs-1 d-block mb-2 text-secondary opacity-50"></i>
                Không tìm thấy cuốn sách nào phù hợp.
              </td>
            </tr>
            <tr v-else v-for="book in books" :key="book.book_id">
              <!-- Ảnh bìa -->
              <td class="ps-4">
                <img 
                  :src="getPrimaryImage(book.images)" 
                  alt="Cover" 
                  class="rounded shadow-sm border"
                  style="width: 50px; height: 68px; object-fit: cover;"
                >
              </td>

              <!-- Tên sách & ISBN -->
              <td>
                <div class="fw-bold text-dark mb-1 text-truncate" style="max-width: 280px;" :title="book.title">
                  {{ book.title }}
                </div>
                <div class="text-muted small">
                  <span class="badge bg-light text-secondary border me-1">{{ book.cover_type || 'Bìa mềm' }}</span>
                  <span v-if="book.isbn">Mã sản phẩm: {{ book.isbn }}</span>
                  <span v-else class="text-secondary opacity-50">Chưa có mã sản phẩm</span>
                </div>
                <div v-if="book.tags && book.tags.length" class="d-flex flex-wrap gap-1 mt-1">
                  <span
                    v-for="tag in book.tags"
                    :key="tag.tag_id"
                    class="badge rounded-pill"
                    :class="{ 'opacity-50': !tag.is_active }"
                    :style="{ backgroundColor: tag.color, fontSize: '10px' }"
                  >{{ tag.tag_name }}</span>
                </div>
              </td>

              <!-- Thể loại -->
              <td>
                <span
                  class="badge bg-info-subtle text-info-emphasis border border-info-subtle text-truncate d-inline-block align-middle"
                  style="max-width: 170px;"
                  :title="book.category?.category_name || 'Chưa phân loại'"
                >
                  {{ book.category?.category_name || 'Chưa phân loại' }}
                </span>
              </td>

              <!-- Tác giả -->
              <td>
                <div class="small text-truncate" style="max-width: 160px;" :title="formatAuthors(book.book_authors)">
                  {{ formatAuthors(book.book_authors) }}
                </div>
              </td>

              <!-- Giá bán & Khuyến mãi -->
              <td class="text-nowrap">
                <div class="fw-bold text-danger">
                  {{ formatCurrency(book.current_price || (book.price * (1 - book.discount_percent/100))) }}
                </div>
                <div v-if="book.discount_percent > 0" class="d-inline-flex align-items-center gap-1 mt-1">
                  <span class="text-muted small text-decoration-line-through">{{ formatCurrency(book.price) }}</span>
                  <span class="badge bg-danger">-{{ Math.round(book.discount_percent) }}%</span>
                </div>
              </td>

              <!-- Tồn kho -->
              <td class="text-center">
                <span 
                  class="badge px-3 py-2" 
                  :class="(book.inventory?.stock_quantity || 0) > 0 ? 'bg-success-subtle text-success-emphasis border border-success-subtle' : 'bg-danger-subtle text-danger-emphasis border border-danger-subtle'"
                >
                  {{ book.inventory?.stock_quantity || 0 }}
                </span>
              </td>

              <!-- Toggle Ẩn / Hiện sách -->
              <td class="text-center">
                <div v-if="canManageBooks" class="form-check form-switch d-inline-block">
                  <input 
                    class="form-check-input cursor-pointer" 
                    type="checkbox" 
                    role="switch"
                    :checked="book.is_active"
                    @change="toggleStatus(book)"
                  >
                </div>
                <span v-else class="badge" :class="book.is_active ? 'text-bg-success' : 'text-bg-secondary'">
                  {{ book.is_active ? 'Đang bán' : 'Đang ẩn' }}
                </span>
              </td>

              <!-- Thao tác Sửa / Xóa -->
              <td v-if="canManageBooks" class="text-end pe-4">
                <router-link
                  :to="{ path: `/admin/books/${book.book_id}/edit`, query: buildListQuery() }"
                  class="btn btn-sm btn-outline-primary me-2"
                  title="Chỉnh sửa"
                >
                  <i class="bi bi-pencil-square"></i>
                </router-link>
                <button class="btn btn-sm btn-outline-danger" @click="openDeleteModal(book)" title="Xóa sách">
                  <i class="bi bi-trash"></i>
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
          item-label="sách"
          :disabled="isLoading"
          @change="changePage"
        />
      </div>
    </div>

    <!-- Modal xác nhận xóa sách -->
    <div
      v-if="bookToDelete"
      class="modal fade show d-block delete-confirm-backdrop"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      @click.self="closeDeleteModal"
    >
      <div class="modal-dialog modal-dialog-centered" style="max-width: 440px;">
        <div class="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
          <div class="modal-body p-4 text-center">
            <div class="delete-icon-circle mx-auto mb-3">
              <i class="bi bi-exclamation-triangle-fill fs-3 text-danger"></i>
            </div>
            <h5 class="fw-bold text-dark mb-2">Xác nhận xóa sách</h5>
            <p class="text-secondary mb-2">
              Bạn có chắc chắn muốn xóa cuốn sách
              <strong class="text-dark">“{{ bookToDelete.title }}”</strong>?
            </p>
            <div class="alert alert-warning border-0 bg-warning-subtle text-warning-emphasis small text-start py-2 px-3 mb-4 rounded-3">
              <i class="bi bi-info-circle-fill me-1"></i>
              Lưu ý: Sách đã phát sinh đơn hàng hoặc phiếu nhập xuất sẽ không thể xóa vĩnh viễn.
            </div>
            <div class="d-flex justify-content-center gap-2">
              <button
                type="button"
                class="btn btn-light border px-4 fw-semibold"
                :disabled="isDeleting"
                @click="closeDeleteModal"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                class="btn btn-danger px-4 fw-semibold"
                :disabled="isDeleting"
                @click="confirmDeleteBook"
              >
                <span v-if="isDeleting" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                <i v-else class="bi bi-trash me-1"></i>
                {{ isDeleting ? 'Đang xóa...' : 'Xóa sách' }}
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
import { useRoute, useRouter } from 'vue-router'
import { bookService, categoryService } from '@/services/adminService'
import { useAuthStore } from '@/stores/authStore'
import BasePagination from '@/components/common/BasePagination.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const canManageBooks = computed(() => authStore.hasPermission('books.manage'))

const books = ref([])
const categories = ref([])
const isLoading = ref(false)
const bookToDelete = ref(null)
const isDeleting = ref(false)
const alertMsg = ref('')
const alertType = ref('info')

const showAlert = (msg, type = 'info') => {
  alertMsg.value = msg
  alertType.value = type
}

const filters = reactive({
  search: typeof route.query.search === 'string' ? route.query.search : '',
  category_id: typeof route.query.category_id === 'string' ? route.query.category_id : '',
  is_active: route.query.is_active !== undefined ? String(route.query.is_active) : 'true',
  page: Math.max(1, parseInt(route.query.page, 10) || 1),
  limit: 15
})

const buildListQuery = () => {
  const query = {}
  if (filters.page > 1) query.page = String(filters.page)
  if (filters.search) query.search = filters.search
  if (filters.category_id) query.category_id = String(filters.category_id)
  if (filters.is_active !== 'true') query.is_active = filters.is_active
  return query
}

const syncQueryToUrl = () => {
  router.replace({ query: buildListQuery() })
}

const pagination = reactive({
  total: 0,
  page: 1,
  limit: 15,
  totalPages: 1
})

const fetchCategories = async () => {
  try {
    categories.value = await categoryService.getAll()
  } catch (error) {
    console.error('Lỗi tải thể loại:', error)
  }
}

const fetchBooks = async () => {
  try {
    isLoading.value = true
    const res = await bookService.getAll({ ...filters })
    books.value = res.books
    pagination.total = res.pagination.total
    pagination.page = res.pagination.page
    pagination.totalPages = res.pagination.totalPages
  } catch (error) {
    alertMsg.value = 'Lỗi tải danh sách sách: ' + (error.response?.data?.message || error.message)
  } finally {
    isLoading.value = false
  }
}

const handleSearch = () => {
  filters.page = 1
  syncQueryToUrl()
  fetchBooks()
}

const resetFilter = () => {
  filters.search = ''
  filters.category_id = ''
  filters.is_active = ''
  filters.page = 1
  syncQueryToUrl()
  fetchBooks()
}

const changePage = (newPage) => {
  filters.page = newPage
  syncQueryToUrl()
  fetchBooks()
}

// Bật / Tắt Ẩn Hiện Sách (Soft Toggle)
const toggleStatus = async (book) => {
  try {
    const nextStatus = !book.is_active
    await bookService.toggleActive(book.book_id, nextStatus)
    book.is_active = nextStatus
    showAlert(`Đã ${nextStatus ? 'hiển thị' : 'ẩn'} cuốn sách: "${book.title}"`, 'success')
  } catch (error) {
    showAlert('Lỗi cập nhật trạng thái: ' + (error.response?.data?.message || error.message), 'error')
    // Hoàn tác lại trạng thái UI nếu lỗi
    book.is_active = !book.is_active
  }
}

// Mở / Đóng modal xác nhận xóa sách
const openDeleteModal = (book) => {
  bookToDelete.value = book
}

const closeDeleteModal = () => {
  if (isDeleting.value) return
  bookToDelete.value = null
}

// Xóa sách vĩnh viễn
const confirmDeleteBook = async () => {
  if (!bookToDelete.value || isDeleting.value) return
  const target = bookToDelete.value
  try {
    isDeleting.value = true
    await bookService.delete(target.book_id)
    bookToDelete.value = null
    showAlert(`Đã xóa sách "${target.title}" thành công!`, 'success')
    await fetchBooks()
  } catch (error) {
    bookToDelete.value = null
    showAlert(error.response?.data?.message || 'Lỗi xóa sách: ' + error.message, 'error')
  } finally {
    isDeleting.value = false
  }
}

// Helper: Tìm ảnh chính hoặc ảnh đầu tiên
const getPrimaryImage = (images) => {
  if (!images || images.length === 0) {
    return 'https://via.placeholder.com/150x200?text=No+Cover'
  }
  const primary = images.find(img => img.is_primary)
  const url = primary ? primary.image_url : images[0].image_url
  // Nếu là ảnh upload local thì ghép domain localhost
  if (url.startsWith('/uploads')) {
    return `http://localhost:5000${url}`
  }
  return url
}

// Helper: Định dạng danh sách tác giả
const formatAuthors = (bookAuthors) => {
  if (!bookAuthors || bookAuthors.length === 0) return 'Chưa có tác giả'
  return bookAuthors.map(ba => ba.author?.author_name || 'Vô danh').join(', ')
}

// Helper: Định dạng tiền tệ VND
const formatCurrency = (val) => {
  if (!val && val !== 0) return '0 đ'
  return Number(val).toLocaleString('vi-VN') + ' đ'
}

onMounted(() => {
  // Nhận thông báo thành công từ form Thêm/Sửa sách
  const flash = window.history.state?.flash
  if (flash) {
    showAlert(flash, 'success')
    window.history.replaceState({ ...window.history.state, flash: null }, '')
  }
  fetchCategories()
  fetchBooks()
})
</script>

<style scoped>
.cursor-pointer {
  cursor: pointer;
}
.delete-confirm-backdrop {
  background-color: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(2px);
}
.delete-icon-circle {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background-color: #fee2e2;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
