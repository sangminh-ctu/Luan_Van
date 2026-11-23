<template>
  <div>
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <h2 class="fw-bold mb-1">Cấu hình danh mục trang chủ</h2>
        <p class="text-secondary mb-0">
          Chọn các danh mục hiển thị ở khối "Danh mục sản phẩm", sắp xếp thứ tự và cập nhật ảnh đại diện.
        </p>
      </div>
      <div class="d-flex gap-2">
        <router-link to="/admin/categories" class="btn btn-outline-secondary">
          <i class="bi bi-folder2-open me-1"></i> Quản lý thể loại
        </router-link>
        <button class="btn btn-primary" :disabled="saving || loading || loadFailed" @click="save">
          {{ saving ? 'Đang lưu…' : 'Lưu thay đổi' }}
        </button>
      </div>
    </div>

    <div
      v-if="message"
      class="alert alert-dismissible fade show"
      :class="messageError ? 'alert-danger' : 'alert-success'"
      role="status"
    >
      {{ message }}
      <button type="button" class="btn-close" @click="message = ''"></button>
    </div>

    <div v-if="loading" class="p-5 text-center" role="status">
      <span class="spinner-border spinner-border-sm text-primary me-2"></span>Đang tải danh mục…
    </div>
    <div v-else-if="loadFailed" class="alert alert-danger">
      Không thể tải danh sách danh mục.
      <button class="btn btn-outline-danger btn-sm ms-2" @click="load">Thử lại</button>
    </div>

    <template v-else>
      <!-- 1. Chọn danh mục hiển thị -->
      <div class="card border-0 shadow-sm rounded-4 p-4 mb-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h5 class="fw-bold mb-0">Chọn danh mục hiển thị ({{ selectedCategories.length }})</h5>
          <span class="small text-secondary">Bấm vào danh mục để bật/tắt hiển thị trên trang chủ</span>
        </div>
        <input
          v-model="searchQuery"
          type="text"
          class="form-control mb-3"
          placeholder="Tìm theo tên thể loại..."
        />
        <div class="d-flex gap-2 flex-wrap">
          <button
            v-for="cat in filteredCategories"
            :key="cat.category_id"
            type="button"
            class="btn btn-sm rounded-pill d-inline-flex align-items-center gap-1"
            :class="cat.show_on_home ? 'btn-primary' : 'btn-outline-secondary'"
            @click="toggleCategory(cat)"
          >
            <i class="bi" :class="cat.show_on_home ? 'bi-check-circle-fill' : 'bi-plus-circle'"></i>
            <span>{{ displayLabel(cat) }}</span>
          </button>
        </div>
      </div>

      <!-- 2. Sắp xếp & Cập nhật ảnh cho các danh mục đang chọn -->
      <div class="card border-0 shadow-sm rounded-4 p-4 mb-4">
        <h5 class="fw-bold mb-3">Thứ tự và ảnh danh mục hiển thị</h5>
        <p v-if="!selectedCategories.length" class="text-secondary mb-0">
          Chưa chọn danh mục nào. Khối "Danh mục sản phẩm" sẽ được ẩn trên trang chủ.
        </p>
        <div v-else class="table-responsive">
          <table class="table align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th style="width: 60px;">Thứ tự</th>
                <th style="width: 90px;">Ảnh</th>
                <th>Tên danh mục</th>
                <th>Cập nhật ảnh</th>
                <th class="text-end">Điều chỉnh</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(cat, index) in selectedCategories" :key="cat.category_id">
                <td class="fw-bold text-secondary">{{ index + 1 }}</td>
                <td>
                  <div class="cfg-thumb-box bg-light rounded-3 border d-flex align-items-center justify-content-center overflow-hidden">
                    <img
                      v-if="cat.image_url"
                      :src="formatImageUrl(cat.image_url)"
                      :alt="cat.category_name"
                      class="w-100 h-100 object-fit-contain"
                    />
                    <i v-else class="bi bi-book text-danger fs-4"></i>
                  </div>
                </td>
                <td>
                  <div class="fw-bold text-dark">{{ cat.category_name }}</div>
                  <div v-if="cat.parent_category_id" class="small text-secondary">
                    Thuộc: {{ parentName(cat.parent_category_id) }}
                  </div>
                </td>
                <td>
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <label class="btn btn-sm btn-outline-primary mb-0">
                      <span v-if="uploadingId === cat.category_id" class="spinner-border spinner-border-sm me-1"></span>
                      <i v-else class="bi bi-upload me-1"></i>
                      {{ cat.image_url ? 'Đổi ảnh' : 'Tải ảnh' }}
                      <input
                        type="file"
                        class="d-none"
                        accept="image/jpeg,image/png,image/webp"
                        :disabled="uploadingId === cat.category_id"
                        @change="uploadImageFor(cat, $event)"
                      />
                    </label>
                    <button
                      v-if="cat.image_url"
                      type="button"
                      class="btn btn-sm btn-outline-danger"
                      @click="cat.image_url = null"
                    >
                      Bỏ ảnh
                    </button>
                  </div>
                </td>
                <td>
                  <div class="d-flex justify-content-end gap-1">
                    <button
                      type="button"
                      class="btn btn-sm btn-light"
                      :disabled="index === 0"
                      aria-label="Đưa lên"
                      @click="moveSelected(index, -1)"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-light"
                      :disabled="index === selectedCategories.length - 1"
                      aria-label="Đưa xuống"
                      @click="moveSelected(index, 1)"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-outline-danger"
                      @click="toggleCategory(cat)"
                    >
                      Bỏ
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- 3. Xem trước trên trang chủ -->
      <div class="card border-0 shadow-sm rounded-4 p-4">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="fw-bold mb-0">Xem trước trên trang chủ</h5>
          <span class="small text-secondary">JPG, PNG, WebP tối đa 5 MB</span>
        </div>
        <div v-if="!selectedCategories.length" class="text-secondary small">
          Không có danh mục nào được chọn để hiển thị.
        </div>
        <div v-else class="bg-light rounded-4 p-3">
          <div class="bg-white rounded-4 shadow-sm p-3 p-md-4">
            <h5 class="fw-bold mb-3 text-dark text-uppercase d-flex align-items-center">
              <i class="bi bi-grid-fill text-danger me-2"></i>Danh mục sản phẩm
            </h5>
            <div class="row row-cols-3 row-cols-sm-4 row-cols-md-6 row-cols-lg-8 g-3 text-center">
              <div v-for="cat in selectedCategories" :key="cat.category_id" class="col">
                <div class="preview-thumb-box bg-light rounded-3 mx-auto mb-2 d-flex align-items-center justify-content-center overflow-hidden">
                  <img
                    v-if="cat.image_url"
                    :src="formatImageUrl(cat.image_url)"
                    :alt="cat.category_name"
                    class="w-100 h-100 object-fit-contain"
                  />
                  <i v-else class="bi bi-book text-danger fs-2"></i>
                </div>
                <div class="small fw-semibold text-truncate-2">{{ cat.category_name }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { categoryService } from '@/services/adminService'
import { formatImageUrl } from '@/utils/imageHelper'

const categories = ref([])
const loading = ref(true)
const loadFailed = ref(false)
const saving = ref(false)
const uploadingId = ref(null)
const searchQuery = ref('')
const message = ref('')
const messageError = ref(false)

const parentName = (parentId) => {
  return categories.value.find(c => c.category_id === parentId)?.category_name || ''
}

const displayLabel = (cat) => {
  if (!cat.parent_category_id) return cat.category_name
  const pName = parentName(cat.parent_category_id)
  return pName ? `${pName} › ${cat.category_name}` : cat.category_name
}

const filteredCategories = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = categories.value.slice().sort((a, b) => a.category_name.localeCompare(b.category_name, 'vi'))
  if (!q) return list
  return list.filter(c => displayLabel(c).toLowerCase().includes(q))
})

const selectedCategories = computed(() => {
  return categories.value
    .filter(c => c.show_on_home)
    .slice()
    .sort((a, b) => (a.home_sort_order - b.home_sort_order) || (a.category_id - b.category_id))
})

const normalizeSortOrders = () => {
  const selected = selectedCategories.value
  selected.forEach((cat, idx) => {
    cat.home_sort_order = idx + 1
  })
}

const toggleCategory = (cat) => {
  if (cat.show_on_home) {
    cat.show_on_home = false
    cat.home_sort_order = 0
  } else {
    const maxOrder = selectedCategories.value.reduce((max, c) => Math.max(max, Number(c.home_sort_order) || 0), 0)
    cat.show_on_home = true
    cat.home_sort_order = maxOrder + 1
  }
  normalizeSortOrders()
}

const moveSelected = (index, delta) => {
  const list = selectedCategories.value
  const target = index + delta
  if (target < 0 || target >= list.length) return
  const currentCat = list[index]
  const targetCat = list[target]
  const tmpOrder = currentCat.home_sort_order
  currentCat.home_sort_order = targetCat.home_sort_order
  targetCat.home_sort_order = tmpOrder
}

const uploadImageFor = async (cat, event) => {
  const file = event.target?.files?.[0]
  if (!file) return
  try {
    uploadingId.value = cat.category_id
    message.value = ''
    const res = await categoryService.uploadImage(file)
    cat.image_url = res.image_url
  } catch (error) {
    messageError.value = true
    message.value = 'Lỗi tải ảnh: ' + (error.response?.data?.message || error.message)
  } finally {
    uploadingId.value = null
    if (event.target) event.target.value = ''
  }
}

const load = async () => {
  try {
    loading.value = true
    loadFailed.value = false
    const data = await categoryService.getAll()
    categories.value = (Array.isArray(data) ? data : []).map(c => ({
      ...c,
      show_on_home: Boolean(c.show_on_home),
      home_sort_order: Number(c.home_sort_order) || 0,
      image_url: c.image_url || null
    }))
    normalizeSortOrders()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

const save = async () => {
  try {
    saving.value = true
    message.value = ''
    messageError.value = false
    normalizeSortOrders()
    const payload = categories.value.map(c => ({
      category_id: c.category_id,
      show_on_home: Boolean(c.show_on_home),
      home_sort_order: c.show_on_home ? Number(c.home_sort_order) || 0 : 0,
      image_url: c.image_url || null
    }))
    const updated = await categoryService.updateHomeDisplay(payload)
    categories.value = (Array.isArray(updated) ? updated : []).map(c => ({
      ...c,
      show_on_home: Boolean(c.show_on_home),
      home_sort_order: Number(c.home_sort_order) || 0,
      image_url: c.image_url || null
    }))
    message.value = 'Đã lưu cấu hình danh mục trang chủ!'
  } catch (error) {
    messageError.value = true
    message.value = 'Lỗi lưu cấu hình: ' + (error.response?.data?.message || error.message)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.cfg-thumb-box {
  width: 56px;
  height: 56px;
  padding: 4px;
}
.preview-thumb-box {
  width: 88px;
  height: 88px;
  padding: 6px;
}
.text-truncate-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
