<template>
  <div class="container-fluid bg-light py-4 min-vh-100">
    <div class="container">
      <!-- Breadcrumb -->
      <nav aria-label="breadcrumb" class="mb-3">
        <ol class="breadcrumb small mb-0">
          <li class="breadcrumb-item">
            <router-link to="/" class="text-decoration-none text-muted">Trang chủ</router-link>
          </li>
          <li class="breadcrumb-item active fw-semibold text-danger" aria-current="page">
            Tìm kiếm sách bằng hình ảnh
          </li>
        </ol>
      </nav>

      <!-- Header Card -->
      <div class="bg-white rounded-4 shadow-sm p-4 mb-4">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
          <div>
            <h1 class="h4 fw-bold text-dark mb-1">
              <i class="bi bi-camera-fill text-danger me-2"></i>Tìm sách bằng ảnh bìa
            </h1>
            <p class="text-secondary small mb-0">
              Tải lên, kéo thả hoặc dán ảnh (Ctrl+V) bìa cuốn sách bạn muốn tìm. Hệ thống AI sẽ nhận diện hình ảnh và chữ trên bìa.
            </p>
          </div>
          <div class="d-flex align-items-center gap-2">
            <label for="ai-search-mode" class="small text-secondary fw-semibold text-nowrap mb-0">Chế độ:</label>
            <select
              id="ai-search-mode"
              v-model="mode"
              class="form-select form-select-sm"
              style="min-width: 190px;"
              :disabled="loading"
            >
              <option value="hybrid">Nhận diện thông minh (Khuyên dùng)</option>
              <option value="clip">Theo hình ảnh bìa</option>
              <option value="ocr">Theo chữ trên bìa</option>
            </select>
          </div>
        </div>

        <div class="row g-4 align-items-stretch">
          <!-- Khung tải ảnh -->
          <div class="col-lg-5">
            <div
              class="upload-zone rounded-4 p-4 text-center h-100 d-flex flex-column align-items-center justify-content-center"
              :class="{ 'is-dragging': isDragging }"
              @dragover.prevent="isDragging = true"
              @dragleave.prevent="isDragging = false"
              @drop.prevent="onDrop"
            >
              <input
                ref="fileInput"
                type="file"
                class="d-none"
                accept="image/jpeg,image/png,image/webp"
                @change="onFileChange"
              />

              <template v-if="!previewUrl">
                <div class="upload-icon-circle mb-3">
                  <i class="bi bi-cloud-arrow-up fs-2 text-danger"></i>
                </div>
                <p class="fw-semibold text-dark mb-1">Kéo thả ảnh bìa sách vào đây</p>
                <p class="text-secondary small mb-3">Hỗ trợ JPG, PNG, WEBP (tối đa 8MB) · Hoặc nhấn Ctrl+V để dán ảnh</p>
                <button
                  type="button"
                  class="btn btn-danger rounded-pill px-4 fw-semibold"
                  @click="triggerFilePicker"
                >
                  <i class="bi bi-image me-2"></i>Chọn ảnh từ thiết bị
                </button>
              </template>

              <template v-else>
                <div class="preview-box mb-3">
                  <img :src="previewUrl" alt="Ảnh bìa tải lên" class="preview-img rounded-3 shadow-sm" />
                </div>
                <div class="d-flex flex-wrap gap-2 justify-content-center">
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm rounded-pill px-3"
                    :disabled="loading"
                    @click="triggerFilePicker"
                  >
                    <i class="bi bi-arrow-repeat me-1"></i>Đổi ảnh khác
                  </button>
                  <button
                    type="button"
                    class="btn btn-danger btn-sm rounded-pill px-4 fw-semibold"
                    :disabled="loading"
                    @click="submitSearch"
                  >
                    <span v-if="loading" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>
                    <span>{{ loading ? 'Đang nhận diện...' : 'Tìm sách ngay' }}</span>
                  </button>
                </div>
              </template>
            </div>
          </div>

          <!-- Thông tin phân tích AI -->
          <div class="col-lg-7">
            <div class="bg-light rounded-4 p-4 h-100 d-flex flex-column justify-content-center">
              <div v-if="loading" class="text-center py-4">
                <div class="spinner-border text-danger mb-3" role="status">
                  <span class="visually-hidden">Đang phân tích ảnh...</span>
                </div>
                <h2 class="h6 fw-bold text-dark">Đang trích xuất đặc trưng hình ảnh &amp; nhận diện chữ trên bìa...</h2>
                <p class="small text-secondary mb-0">Quá trình này có thể mất 1–3 giây trên CPU.</p>
              </div>

              <div v-else-if="errorMsg" class="alert alert-danger mb-0 rounded-3" role="alert">
                <i class="bi bi-exclamation-triangle-fill me-2"></i>{{ errorMsg }}
              </div>

              <div v-else-if="!result" class="text-secondary small">
                <h2 class="h6 fw-bold text-dark mb-2">Mẹo chụp ảnh để tìm sách chính xác nhất:</h2>
                <ul class="mb-0 ps-3 d-flex flex-column gap-1">
                  <li>Chụp thẳng mặt trước bìa sách, đủ ánh sáng và tránh bị bóng lóa che mất tên sách.</li>
                  <li>Hệ thống tự động nhận diện cả <strong>hình ảnh bìa</strong> lẫn <strong>tên sách, tác giả hoặc mã ISBN</strong> in trên bìa.</li>
                  <li>Vẫn tìm đúng sách ngay cả khi chữ trên bìa được thiết kế cách điệu hoặc là ấn bản tái bản mới.</li>
                </ul>
              </div>

              <div v-else class="d-flex flex-column gap-3">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <span
                    class="badge rounded-pill px-3 py-2"
                    :class="result.accepted ? 'bg-success-subtle text-success-emphasis' : 'bg-warning-subtle text-warning-emphasis'"
                  >
                    <i class="bi me-1" :class="result.accepted ? 'bi-check-circle-fill' : 'bi-info-circle-fill'"></i>
                    {{ result.message }}
                  </span>
                </div>

                <div class="row g-2 small">
                  <div class="col-sm-6">
                    <div class="bg-white rounded-3 p-2 border">
                      <div class="text-secondary">Cách nhận diện</div>
                      <div class="fw-semibold text-dark">{{ fusionLabel(result.fusion_rule) }}</div>
                    </div>
                  </div>
                  <div class="col-sm-6">
                    <div class="bg-white rounded-3 p-2 border">
                      <div class="text-secondary">Nhận diện chữ trên bìa</div>
                      <div class="fw-semibold text-dark">
                        {{ result.ocr_reliability?.reliable ? 'Đọc rõ tên sách / tác giả' : 'Chữ mờ hoặc cách điệu (ưu tiên hình ảnh)' }}
                      </div>
                    </div>
                  </div>
                </div>

                <div v-if="result.ocr?.text" class="bg-white rounded-3 p-3 border small">
                  <div class="text-secondary fw-semibold mb-1">
                    <i class="bi bi-fonts me-1 text-danger"></i>Thông tin đọc được trên bìa:
                  </div>
                  <div class="text-dark text-break ocr-text-box">{{ result.ocr.text }}</div>
                  <div v-if="result.ocr.isbns?.length" class="mt-2">
                    <span class="badge text-bg-light border">Mã ISBN: {{ result.ocr.isbns.join(', ') }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Danh sách sách kết quả -->
      <section v-if="result && result.accepted && result.books?.length" class="bg-white rounded-4 shadow-sm p-4">
        <div class="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-4">
          <div>
            <h2 class="h5 fw-bold text-dark mb-1">Kết quả tìm kiếm</h2>
            <p class="text-secondary small mb-0">
              Tìm thấy {{ result.books.length }} sách có điểm tương đồng đạt ngưỡng
            </p>
          </div>
          <span class="result-count-pill">
            {{ result.books.length }} kết quả
          </span>
        </div>

        <div class="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-3">
          <div v-for="(book, idx) in result.books" :key="book.book_id" class="col">
            <div class="card h-100 border rounded-4 overflow-hidden book-result-card">
              <div class="bg-white text-center px-3 pt-4 pb-2" style="height: 215px;">
                <img
                  :src="formatImageUrl(primaryImage(book), book.title)"
                  :alt="book.title"
                  class="h-100 w-100 rounded-2"
                  style="object-fit: contain;"
                />
              </div>
              <div class="card-body d-flex flex-column pt-2">
                <div class="mb-2">
                  <span
                    class="match-rank-pill"
                    :class="idx === 0 ? 'is-best' : 'is-other'"
                  >
                    {{ idx === 0 ? 'Phù hợp nhất' : 'Gợi ý khác' }}
                  </span>
                </div>
                <h3 class="h6 fw-bold text-dark line-clamp-2 mb-1">{{ book.title }}</h3>
                <p v-if="authorNames(book)" class="small text-secondary mb-2 text-truncate">
                  {{ authorNames(book) }}
                </p>
                <div class="d-flex align-items-baseline flex-wrap gap-2 mb-2">
                  <span class="fw-bold text-danger fs-6">{{ currency.format(Number(book.final_price)) }}</span>
                  <del
                    v-if="Number(book.base_price) > Number(book.final_price)"
                    class="small text-muted"
                  >
                    {{ currency.format(Number(book.base_price)) }}
                  </del>
                  <span
                    v-if="Number(book.effective_discount_percent) > 0"
                    class="badge rounded-pill bg-danger-subtle text-danger-emphasis fw-semibold"
                  >
                    -{{ book.effective_discount_percent }}%
                  </span>
                </div>

                <div class="similarity-block mb-3">
                  <div class="small text-secondary mb-1">
                    Điểm tương đồng: <strong class="text-dark">{{ book.similarity?.percent ?? 0 }}%</strong>
                  </div>
                  <div class="similarity-track">
                    <div
                      class="similarity-fill"
                      :class="idx === 0 ? 'is-best' : 'is-other'"
                      :style="{ width: `${Math.min(100, Math.max(0, book.similarity?.percent ?? 0))}%` }"
                    ></div>
                  </div>
                </div>

                <div class="mt-auto d-grid">
                  <router-link
                    :to="{ name: 'book-detail', params: { id: book.book_id } }"
                    class="btn btn-outline-danger btn-sm rounded-pill fw-semibold"
                  >
                    Xem chi tiết
                  </router-link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Trường hợp từ chối nhận diện -->
      <section
        v-else-if="result && !result.accepted && !errorMsg"
        class="bg-white rounded-4 shadow-sm p-5 text-center"
      >
        <i class="bi bi-search text-secondary fs-1 d-block mb-3"></i>
        <h2 class="h5 fw-bold text-dark mb-2">Không tìm thấy cuốn sách phù hợp trong cửa hàng</h2>
        <p class="text-secondary small mb-3">
          Ảnh bạn tải lên có điểm tương đồng dưới ngưỡng chấp nhận ({{ Math.round((result.threshold_applied || 0) * 100) }}%).
          Cuốn sách này có thể chưa kinh doanh tại MiSa hoặc ảnh bị mờ/nghiêng quá mức.
        </p>
        <router-link to="/books" class="btn btn-outline-danger rounded-pill px-4 fw-semibold">
          Khám phá tất cả sách
        </router-link>
      </section>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import api from '@/services/api'
import { formatImageUrl } from '@/utils/imageHelper'

const fileInput = ref(null)
const selectedFile = ref(null)
const previewUrl = ref('')
const isDragging = ref(false)
const loading = ref(false)
const errorMsg = ref('')
const result = ref(null)
const mode = ref('hybrid')

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIZE_BYTES = 8 * 1024 * 1024

function triggerFilePicker() {
  fileInput.value?.click()
}

function setFile(file) {
  if (!file) return
  errorMsg.value = ''
  result.value = null

  if (!ALLOWED_TYPES.includes(file.type)) {
    errorMsg.value = 'Vui lòng chọn file ảnh định dạng JPG, PNG hoặc WEBP.'
    return
  }
  if (file.size > MAX_SIZE_BYTES) {
    errorMsg.value = 'Kích thước ảnh vượt quá giới hạn tối đa 8MB.'
    return
  }

  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  selectedFile.value = file
  previewUrl.value = URL.createObjectURL(file)
  submitSearch()
}

function onFileChange(event) {
  const file = event.target.files?.[0]
  if (file) setFile(file)
  event.target.value = ''
}

function onDrop(event) {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) setFile(file)
}

function onPaste(event) {
  const items = event.clipboardData?.items || []
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) {
        setFile(file)
        break
      }
    }
  }
}

async function submitSearch() {
  if (!selectedFile.value || loading.value) return
  loading.value = true
  errorMsg.value = ''
  try {
    const form = new FormData()
    form.append('file', selectedFile.value)
    const { data } = await api.post(`/books/search-by-image?mode=${encodeURIComponent(mode.value)}&top_k=8`, form, {
      timeout: 30000,
    })
    result.value = data
  } catch (err) {
    errorMsg.value = err.response?.data?.message
      || 'Dịch vụ AI nhận diện ảnh hiện chưa sẵn sàng. Bạn vui lòng thử lại sau.'
  } finally {
    loading.value = false
  }
}

function primaryImage(book) {
  const imgs = Array.isArray(book?.images) ? book.images : []
  return (imgs.find(i => i.is_primary) || imgs[0])?.image_url || ''
}

function authorNames(book) {
  return Array.isArray(book?.authors)
    ? book.authors.map(a => a.author_name).filter(Boolean).join(', ')
    : ''
}

function fusionLabel(rule) {
  if (rule === 'hybrid_weighted') return 'Kết hợp hình ảnh & chữ trên bìa'
  if (rule === 'clip_fallback_unreliable_ocr') return 'Nhận diện theo hình ảnh bìa'
  if (rule === 'clip_only') return 'Theo hình ảnh bìa'
  if (rule === 'ocr_only') return 'Theo chữ trên bìa'
  return rule || 'Tự động'
}

onMounted(() => {
  window.addEventListener('paste', onPaste)
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})
</script>

<style scoped>
.upload-zone {
  border: 2px dashed #dc3545;
  background: #fff9f9;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

.upload-zone.is-dragging {
  background: #fdecec;
  border-color: #a71d2a;
}

.upload-icon-circle {
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: #fee2e2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.preview-box {
  max-height: 240px;
  display: flex;
  justify-content: center;
}

.preview-img {
  max-height: 230px;
  max-width: 100%;
  object-fit: contain;
}

.ocr-text-box {
  white-space: pre-line;
  max-height: 90px;
  overflow-y: auto;
}

.book-result-card {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
  border-color: #e5e7eb !important;
}

.book-result-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 10px 22px rgba(15, 23, 42, 0.08) !important;
}

.result-count-pill {
  background: #dcfce7;
  color: #166534;
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.3rem 0.85rem;
  border-radius: 999px;
}

.match-rank-pill {
  display: inline-block;
  font-size: 0.76rem;
  font-weight: 600;
  padding: 0.22rem 0.7rem;
  border-radius: 999px;
}

.match-rank-pill.is-best {
  background: #dcfce7;
  color: #166534;
}

.match-rank-pill.is-other {
  background: #f3f4f6;
  color: #374151;
}

.similarity-track {
  width: 100%;
  height: 6px;
  background: #e5e7eb;
  border-radius: 999px;
  overflow: hidden;
}

.similarity-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}

.similarity-fill.is-best {
  background: #22c55e;
}

.similarity-fill.is-other {
  background: #9ca3af;
}

.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
