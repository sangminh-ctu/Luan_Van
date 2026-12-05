<template>
  <div class="container-fluid py-2">
    <!-- Tiêu đề & Nút Thêm mới -->
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <h4 class="fw-bold text-dark mb-0">Quản lý Thể loại</h4>
      <div class="d-flex gap-2">
        <router-link to="/admin/category-config" class="btn btn-outline-secondary shadow-sm">
          <i class="bi bi-sliders me-1"></i> Cấu hình hiển thị trang chủ
        </router-link>
        <button class="btn btn-primary shadow-sm" @click="openModal()">
          <i class="bi bi-plus-circle me-2"></i> Thêm thể loại mới
        </button>
      </div>
    </div>

    <!-- Thông báo lỗi/thành công -->
    <div v-if="alertMsg" class="alert alert-info alert-dismissible fade show shadow-sm" role="alert">
      {{ alertMsg }}
      <button type="button" class="btn-close" @click="alertMsg = ''"></button>
    </div>

    <!-- Bảng dữ liệu -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th scope="col" class="ps-4">Ảnh</th>
              <th scope="col">Tên thể loại</th>
              <th scope="col">Thể loại cha (ID)</th>
              <th scope="col" class="text-center">Hiển thị trang chủ</th>
              <th scope="col" class="text-end pe-4">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="isLoading">
              <td colspan="5" class="text-center py-4">
                <div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div>
              </td>
            </tr>
            <tr v-else-if="categories.length === 0">
              <td colspan="5" class="text-center py-4 text-muted">Chưa có dữ liệu thể loại.</td>
            </tr>
            <tr v-else v-for="cat in paginatedCategories" :key="cat.category_id">
              <td class="ps-4">
                <div class="cat-thumb-preview bg-light rounded-3 border d-flex align-items-center justify-content-center overflow-hidden">
                  <img
                    v-if="cat.image_url"
                    :src="formatImageUrl(cat.image_url)"
                    :alt="cat.category_name"
                    class="w-100 h-100 object-fit-contain"
                  />
                  <i v-else class="bi bi-image text-muted"></i>
                </div>
              </td>
              <td class="fw-bold text-dark">{{ cat.category_name }}</td>
              <td>
                <span v-if="cat.parent_category_id" class="badge bg-light text-dark border">
                  {{ cat.parent_category_id }} - {{ getParentName(cat.parent_category_id) }}
                </span>
                <span v-else class="badge bg-secondary opacity-50">Không có</span>
              </td>
              <td class="text-center">
                <div class="form-check form-switch d-inline-flex justify-content-center mb-0">
                  <input
                    class="form-check-input"
                    type="checkbox"
                    :checked="cat.show_on_home"
                    :disabled="togglingId === cat.category_id"
                    :aria-label="'Hiển thị trang chủ: ' + cat.category_name"
                    @change="toggleShowOnHome(cat, $event.target.checked)"
                  />
                </div>
              </td>
              <td class="text-end pe-4">
                <button class="btn btn-sm btn-outline-primary me-2" @click="openModal(cat)">
                  <i class="bi bi-pencil-square"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger" @click="deleteCategory(cat.category_id)">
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
          :total="categories.length"
          item-label="thể loại"
          :disabled="isLoading"
          @change="changePage"
        />
      </div>
    </div>

    <!-- Modal Thêm/Sửa (Custom Vue Modal) -->
    <div v-if="showModal" class="modal-backdrop fade show" style="opacity: 0.5;"></div>
    <div v-if="showModal" class="modal fade show d-block" tabindex="-1" role="dialog">
      <div class="modal-dialog modal-dialog-centered" role="document">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-bottom-0 pb-0">
            <h5 class="modal-title fw-bold">{{ isEditing ? 'Cập nhật Thể loại' : 'Thêm Thể loại mới' }}</h5>
            <button type="button" class="btn-close" @click="closeModal()"></button>
          </div>
          <div class="modal-body">
            <form @submit.prevent="saveCategory">
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Tên thể loại <span class="text-danger">*</span></label>
                <input type="text" class="form-control" v-model="formData.category_name" required placeholder="Nhập tên thể loại...">
              </div>
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Thuộc thể loại cha</label>
                <select class="form-select" v-model="formData.parent_category_id">
                  <option :value="null">-- Không có (Thể loại gốc) --</option>
                  <option v-for="c in availableParents" :key="c.category_id" :value="c.category_id">
                    {{ c.category_name }}
                  </option>
                </select>
              </div>
              <div class="mb-3">
                <label class="form-label fw-bold text-secondary small">Ảnh đại diện danh mục</label>
                <input
                  ref="imageInputRef"
                  type="file"
                  class="form-control"
                  accept="image/jpeg,image/png,image/webp"
                  :disabled="isUploadingImage"
                  @change="handleImageUpload"
                />
                <div class="form-text">JPG, PNG, WebP tối đa 5 MB. Nên dùng ảnh tỉ lệ 1:1.</div>
                <div v-if="isUploadingImage" class="small text-primary mt-2">
                  <span class="spinner-border spinner-border-sm me-1"></span> Đang tải ảnh lên...
                </div>
                <div v-if="formData.image_url" class="mt-2 d-flex align-items-center gap-3">
                  <div class="cat-modal-preview bg-light rounded-3 border d-flex align-items-center justify-content-center overflow-hidden">
                    <img :src="formatImageUrl(formData.image_url)" alt="Xem trước ảnh danh mục" class="w-100 h-100 object-fit-contain" />
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-danger" @click="removeImage">
                    <i class="bi bi-x-circle me-1"></i> Bỏ ảnh
                  </button>
                </div>
              </div>
              <div class="row g-3 mb-4 align-items-center">
                <div class="col-sm-7">
                  <div class="form-check form-switch">
                    <input
                      id="cat-show-home"
                      v-model="formData.show_on_home"
                      type="checkbox"
                      class="form-check-input"
                    />
                    <label for="cat-show-home" class="form-check-label fw-semibold small">
                      Hiển thị ở trang chủ
                    </label>
                  </div>
                </div>
                <div class="col-sm-5">
                  <label for="cat-sort-order" class="form-label fw-bold text-secondary small mb-1">Thứ tự trang chủ</label>
                  <input
                    id="cat-sort-order"
                    v-model.number="formData.home_sort_order"
                    type="number"
                    min="0"
                    class="form-control form-control-sm"
                  />
                </div>
              </div>
              <div class="d-flex justify-content-end gap-2">
                <button type="button" class="btn btn-light" @click="closeModal()">Hủy bỏ</button>
                <button type="submit" class="btn btn-primary px-4" :disabled="isSaving || isUploadingImage">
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
import { ref, watch, onMounted, computed } from 'vue'
import { categoryService } from '@/services/adminService'
import { formatImageUrl } from '@/utils/imageHelper'
import BasePagination from '@/components/common/BasePagination.vue'

const PAGE_SIZE = 15
const currentPage = ref(1)

const categories = ref([])
const isLoading = ref(false)
const alertMsg = ref('')
const togglingId = ref(null)

const totalPages = computed(() => Math.max(1, Math.ceil(categories.value.length / PAGE_SIZE)))
const paginatedCategories = computed(() => {
  const start = (currentPage.value - 1) * PAGE_SIZE
  return categories.value.slice(start, start + PAGE_SIZE)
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
const isUploadingImage = ref(false)
const imageInputRef = ref(null)
const formData = ref({
  category_id: null,
  category_name: '',
  parent_category_id: null,
  image_url: null,
  show_on_home: false,
  home_sort_order: 0
})

// Lọc danh sách cha khả dụng (không chọn chính nó làm cha)
const availableParents = computed(() => {
  if (!isEditing.value) return categories.value
  return categories.value.filter(c => c.category_id !== formData.value.category_id)
})

const getParentName = (parentId) => {
  const parent = categories.value.find(c => c.category_id === parentId)
  return parent ? parent.category_name : ''
}

const fetchCategories = async () => {
  try {
    isLoading.value = true
    categories.value = await categoryService.getAll()
  } catch (error) {
    alertMsg.value = 'Lỗi tải danh sách thể loại: ' + (error.response?.data?.message || error.message)
  } finally {
    isLoading.value = false
  }
}

const openModal = (cat = null) => {
  if (cat) {
    isEditing.value = true
    formData.value = {
      category_id: cat.category_id,
      category_name: cat.category_name,
      parent_category_id: cat.parent_category_id,
      image_url: cat.image_url || null,
      show_on_home: Boolean(cat.show_on_home),
      home_sort_order: Number(cat.home_sort_order) || 0
    }
  } else {
    isEditing.value = false
    formData.value = {
      category_id: null,
      category_name: '',
      parent_category_id: null,
      image_url: null,
      show_on_home: false,
      home_sort_order: 0
    }
  }
  if (imageInputRef.value) imageInputRef.value.value = ''
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
}

const handleImageUpload = async (event) => {
  const file = event.target?.files?.[0]
  if (!file) return
  try {
    isUploadingImage.value = true
    const res = await categoryService.uploadImage(file)
    formData.value.image_url = res.image_url
  } catch (error) {
    alertMsg.value = 'Lỗi tải ảnh lên: ' + (error.response?.data?.message || error.message)
  } finally {
    isUploadingImage.value = false
    if (event.target) event.target.value = ''
  }
}

const removeImage = () => {
  formData.value.image_url = null
  if (imageInputRef.value) imageInputRef.value.value = ''
}

const toggleShowOnHome = async (cat, checked) => {
  try {
    togglingId.value = cat.category_id
    await categoryService.update(cat.category_id, { show_on_home: checked })
    cat.show_on_home = checked
  } catch (error) {
    alertMsg.value = 'Lỗi cập nhật trạng thái hiển thị: ' + (error.response?.data?.message || error.message)
    await fetchCategories()
  } finally {
    togglingId.value = null
  }
}

const saveCategory = async () => {
  try {
    isSaving.value = true
    const payload = {
      category_name: formData.value.category_name,
      parent_category_id: formData.value.parent_category_id,
      image_url: formData.value.image_url,
      show_on_home: formData.value.show_on_home,
      home_sort_order: formData.value.home_sort_order
    }
    if (isEditing.value) {
      await categoryService.update(formData.value.category_id, payload)
      alertMsg.value = 'Cập nhật thành công!'
    } else {
      await categoryService.create(payload)
      alertMsg.value = 'Thêm mới thành công!'
    }
    closeModal()
    await fetchCategories()
  } catch (error) {
    alertMsg.value = 'Lỗi lưu dữ liệu: ' + (error.response?.data?.message || error.message)
  } finally {
    isSaving.value = false
  }
}

const deleteCategory = async (id) => {
  if (!confirm('Bạn có chắc chắn muốn xóa thể loại này không?')) return
  try {
    await categoryService.delete(id)
    alertMsg.value = 'Đã xóa thể loại thành công!'
    await fetchCategories()
  } catch (error) {
    alertMsg.value = error.response?.data?.message || 'Đã xảy ra lỗi không xác định khi xóa dữ liệu.'
  }
}

onMounted(() => {
  fetchCategories()
})
</script>

<style scoped>
.cat-thumb-preview {
  width: 48px;
  height: 48px;
  padding: 3px;
}
.cat-modal-preview {
  width: 80px;
  height: 80px;
  padding: 4px;
}
</style>
