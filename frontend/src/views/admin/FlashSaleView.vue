<template>
  <div class="container-fluid py-4">
    <div class="d-flex justify-content-between align-items-center mb-4 gap-3">
      <div>
        <h2 class="fw-bold mb-1">
          <i class="bi bi-lightning-charge text-primary me-2"></i>Flash Sale
        </h2>
        <p class="text-secondary mb-0">Quản lý chương trình, thời gian và giá ưu đãi của sách.</p>
      </div>
      <button v-if="!editing" class="btn btn-primary text-nowrap" @click="create">
        <i class="bi bi-plus-lg me-2"></i>Tạo chương trình
      </button>
    </div>
    <div v-if="error" class="alert alert-danger" role="alert">{{ error }}</div>
    <div v-if="message" class="alert alert-success" role="status">{{ message }}</div>
    <form v-if="editing" @submit.prevent="save">
      <fieldset :disabled="busy">
        <div class="card border-0 shadow-sm mb-4">
          <div class="card-header bg-white py-3">
            <h5 class="mb-0 text-primary">Thông tin chương trình</h5>
          </div>
          <div class="card-body">
            <div v-if="!editable" class="alert alert-info">
              Chương trình này chỉ được xem thông tin.
            </div>
            <div class="row g-3">
              <div class="col-12">
                <label for="saleName" class="form-label"
                  >Tên chương trình <span class="text-danger">*</span></label
                ><input
                  id="saleName"
                  v-model.trim="form.name"
                  class="form-control"
                  maxlength="150"
                  required
                  :readonly="!editable"
                />
              </div>
              <div class="col-md-6">
                <label for="saleStart" class="form-label"
                  >Bắt đầu (giờ Việt Nam) <span class="text-danger">*</span></label
                ><input
                  id="saleStart"
                  v-model="form.start_at"
                  type="datetime-local"
                  class="form-control"
                  required
                  :readonly="!editable"
                />
              </div>
              <div class="col-md-6">
                <label for="saleEnd" class="form-label"
                  >Kết thúc (giờ Việt Nam) <span class="text-danger">*</span></label
                ><input
                  id="saleEnd"
                  v-model="form.end_at"
                  type="datetime-local"
                  class="form-control"
                  required
                  :readonly="!editable"
                />
                <div class="form-text">Các chương trình đã bật không được trùng thời gian.</div>
              </div>
            </div>
          </div>
        </div>
        <div class="card border-0 shadow-sm rounded-4 mb-4">
          <div class="card-header bg-white border-bottom d-flex flex-wrap justify-content-between align-items-center gap-3 py-3 px-4 rounded-top-4">
            <div class="d-flex align-items-center gap-2">
              <h5 class="mb-0 fw-bold text-dark">Sách tham gia</h5>
              <span class="badge rounded-pill bg-primary-subtle text-primary fw-semibold px-2 py-1">
                {{ form.items.length }}
              </span>
            </div>
            <div v-if="editable" class="d-flex flex-wrap align-items-center gap-2">
              <div v-if="form.items.length" class="input-group input-group-sm bulk-percent-group">
                <span class="input-group-text bg-light text-secondary">Giảm chung</span>
                <input
                  v-model.number="bulkPercent"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  class="form-control text-center"
                  placeholder="30"
                  aria-label="Áp dụng nhanh phần trăm giảm theo giá bìa"
                  @keydown.enter.prevent="applyBulkPercent"
                />
                <span class="input-group-text bg-light">%</span>
                <button
                  type="button"
                  class="btn btn-outline-danger fw-semibold text-nowrap"
                  :disabled="!isValidBulkPercent"
                  @click="applyBulkPercent"
                >
                  Áp dụng tất cả
                </button>
              </div>
              <button
                type="button"
                class="btn btn-primary btn-sm fw-semibold text-nowrap px-3"
                @click="openPicker"
              >
                <i class="bi bi-plus-lg me-1"></i>Chọn sách
              </button>
            </div>
          </div>

          <div class="card-body p-3 p-md-4">
            <div v-if="!form.items.length" class="text-center py-5 text-secondary">
              <i class="bi bi-book fs-2 d-block mb-2 opacity-50"></i>
              <p class="mb-0">
                Chưa chọn sách. Thêm sách và nhập % giảm theo giá bìa trước khi bật chương trình.
              </p>
            </div>

            <div v-else class="d-flex flex-column gap-3">
              <div
                v-for="(item, index) in form.items"
                :key="item.book_id"
                class="flash-item-card border rounded-3 p-3 bg-white"
                :class="{ 'flash-item-card--invalid': invalidPrice(item) || invalidPercent(item) }"
              >
                <!-- Hàng trên: Thông tin sách + Giá gốc/Tồn kho + Thao tác -->
                <div class="d-flex align-items-start justify-content-between gap-3 pb-3 border-bottom">
                  <div class="d-flex align-items-start gap-3 min-w-0">
                    <img
                      :src="bookCover(item.book)"
                      :alt="item.book.title"
                      class="rounded-2 border shadow-sm book-thumb"
                    />
                    <div class="min-w-0">
                      <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <span class="badge bg-light text-secondary border">#{{ index + 1 }}</span>
                        <h6 class="mb-0 fw-bold text-dark">{{ item.book.title }}</h6>
                        <span v-if="!item.book.is_active" class="badge text-bg-warning">
                          Đã ngừng bán
                        </span>
                      </div>

                      <div class="d-flex flex-wrap align-items-center gap-2 small text-secondary">
                        <span>Mã sản phẩm: <strong class="text-dark fw-medium">{{ item.book.isbn || '—' }}</strong></span>
                        <span class="text-muted">·</span>
                        <span>Giá bìa: <strong class="text-dark">{{ money(item.book.price) }}</strong></span>
                        <span class="text-muted">·</span>
                        <span v-if="regular(item.book) < Number(item.book.price)">
                          Giá thường:
                          <strong class="text-dark">{{ money(regular(item.book)) }}</strong>
                          <span class="badge bg-secondary-subtle text-secondary-emphasis ms-1">
                            -{{ Number(item.book.discount_percent) }}%
                          </span>
                        </span>
                        <span v-else class="text-secondary">Không giảm giá thường</span>
                        <span class="text-muted">·</span>
                        <span
                          :class="
                            Number(item.book.inventory?.stock_quantity) > 0
                              ? 'text-secondary'
                              : 'text-warning-emphasis fw-semibold'
                          "
                        >
                          Tồn kho:
                          <strong>{{ item.book.inventory?.stock_quantity || 0 }}</strong>
                          <span v-if="!Number(item.book.inventory?.stock_quantity)"> (Hết hàng)</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div v-if="editable" class="btn-group btn-group-sm flex-shrink-0">
                    <button
                      type="button"
                      class="btn btn-outline-secondary"
                      :disabled="index === 0"
                      title="Đưa sách lên"
                      aria-label="Đưa sách lên"
                      @click="move(index, -1)"
                    >
                      <i class="bi bi-arrow-up"></i>
                    </button>
                    <button
                      type="button"
                      class="btn btn-outline-secondary"
                      :disabled="index === form.items.length - 1"
                      title="Đưa sách xuống"
                      aria-label="Đưa sách xuống"
                      @click="move(index, 1)"
                    >
                      <i class="bi bi-arrow-down"></i>
                    </button>
                    <button
                      type="button"
                      class="btn btn-outline-danger"
                      title="Bỏ sách"
                      aria-label="Bỏ sách"
                      @click="form.items.splice(index, 1)"
                    >
                      <i class="bi bi-trash"></i>
                    </button>
                  </div>
                </div>

                <!-- Hàng dưới: 4 ô cấu hình thẳng hàng đều nhau -->
                <div class="row g-3 pt-3 align-items-start">
                  <div class="col-6 col-md-3">
                    <label class="form-label small fw-semibold text-secondary mb-1">
                      % giảm (theo giá bìa)
                    </label>
                    <div class="input-group input-group-sm has-validation">
                      <input
                        v-model.number="item.discount_percent"
                        :aria-label="'Phần trăm giảm theo giá bìa: ' + item.book.title"
                        class="form-control fw-semibold"
                        :class="{ 'is-invalid': invalidPercent(item) }"
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        :readonly="!editable"
                        placeholder="30"
                        @input="onPercentInput(item)"
                      />
                      <span class="input-group-text bg-light">%</span>
                      <div class="invalid-feedback">
                        <template v-if="item.discount_percent < 0 || item.discount_percent > 100">
                          Nhập % trong khoảng 0 đến 100.
                        </template>
                        <template v-else-if="Number(item.book.discount_percent || 0) > 0">
                          Phải lớn hơn mức giảm thường ({{ Number(item.book.discount_percent) }}%) và nhỏ hơn 100%.
                        </template>
                        <template v-else>Nhập mức giảm từ 1% đến 99%.</template>
                      </div>
                    </div>
                  </div>

                  <div class="col-6 col-md-4">
                    <label class="form-label small fw-semibold text-secondary mb-1">
                      Giá Flash Sale
                    </label>
                    <div class="input-group input-group-sm has-validation">
                      <input
                        v-model.number="item.sale_price"
                        :aria-label="'Giá Flash Sale: ' + item.book.title"
                        class="form-control fw-bold text-danger"
                        :class="{ 'is-invalid': invalidPrice(item) }"
                        type="number"
                        min="1"
                        :max="regular(item.book) - 1"
                        step="1"
                        required
                        :readonly="!editable"
                        placeholder="0"
                        @input="onPriceInput(item)"
                      />
                      <span class="input-group-text bg-light">đ</span>
                      <div class="invalid-feedback">
                        Giá phải lớn hơn 0 và thấp hơn giá bán hiện tại ({{ money(regular(item.book)) }}).
                      </div>
                    </div>
                  </div>

                  <div class="col-6 col-md-3">
                    <label class="form-label small fw-semibold text-secondary mb-1">
                      SL Flash
                    </label>
                    <input
                      v-model.number="item.flash_quantity"
                      :aria-label="'Số lượng Flash Sale: ' + item.book.title"
                      class="form-control form-control-sm"
                      type="number"
                      min="1"
                      step="1"
                      :readonly="!editable"
                      placeholder="Không giới hạn"
                    />
                  </div>

                  <div class="col-6 col-md-2">
                    <label class="form-label small fw-semibold text-secondary mb-1">
                      Tối đa/đơn
                    </label>
                    <input
                      v-model.number="item.max_per_order"
                      :aria-label="'Tối đa mỗi đơn: ' + item.book.title"
                      class="form-control form-control-sm"
                      type="number"
                      min="1"
                      step="1"
                      :readonly="!editable"
                      placeholder="2"
                    />
                  </div>
                </div>

                <!-- Thanh tóm tắt mức giảm -->
                <div
                  v-if="!invalidPrice(item) && !invalidPercent(item)"
                  class="flash-summary-bar mt-3 px-3 py-2 rounded-2 d-flex flex-wrap align-items-center gap-2 small"
                >
                  <span class="fw-bold text-danger">{{ money(item.sale_price) }}</span>
                  <span class="text-success fw-medium">
                    <i class="bi bi-tag-fill me-1"></i>Tiết kiệm
                    {{ money(Number(item.book.price) - item.sale_price) }} so với giá bìa
                  </span>
                  <span class="text-muted">·</span>
                  <span class="text-secondary">
                    Rẻ hơn giá bán hiện tại
                    <strong class="text-dark">{{ money(regular(item.book) - item.sale_price) }}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="d-flex gap-2">
          <button v-if="editable" type="submit" class="btn btn-primary" :disabled="busy || hasInvalidItems">
            {{ busy ? 'Đang lưu...' : 'Lưu chương trình' }}</button
          ><button type="button" class="btn btn-outline-secondary" @click="editing = false">
            Về danh sách
          </button>
        </div>
      </fieldset>
    </form>
    <div v-else class="card border-0 shadow-sm">
      <div v-if="loading" class="card-body text-center py-5" role="status">
        Đang tải chương trình...
      </div>
      <div v-else class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th class="ps-3">Chương trình</th>
              <th>Bắt đầu</th>
              <th>Kết thúc</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sale in sales" :key="sale.flash_sale_id">
              <td class="ps-3 fw-semibold">{{ sale.name }}</td>
              <td>{{ date(sale.start_at) }}</td>
              <td>{{ date(sale.end_at) }}</td>
              <td>
                <span
                  class="badge"
                  :class="
                    sale.display_status === 'active'
                      ? 'text-bg-success'
                      : sale.display_status === 'upcoming'
                        ? 'text-bg-primary'
                        : 'text-bg-secondary'
                  "
                  >{{ labels[sale.display_status] }}</span
                >
              </td>
              <td>
                <div class="d-flex gap-2 flex-wrap">
                  <button
                    class="btn btn-sm btn-outline-primary"
                    :disabled="busy"
                    @click="edit(sale.flash_sale_id)"
                  >
                    {{ ['draft', 'upcoming'].includes(sale.display_status) ? 'Sửa' : 'Xem' }}
                  </button>
                  <button
                    v-if="sale.display_status === 'draft'"
                    class="btn btn-sm btn-success"
                    :disabled="busy"
                    @click="ask(sale, 'publish')"
                  >
                    Bật
                  </button>
                  <button
                    v-if="sale.display_status === 'upcoming'"
                    class="btn btn-sm btn-outline-danger"
                    :disabled="busy"
                    @click="ask(sale, 'cancel')"
                  >
                    Hủy
                  </button>
                  <button
                    v-if="sale.display_status === 'active'"
                    class="btn btn-sm btn-outline-danger"
                    :disabled="busy"
                    @click="ask(sale, 'end')"
                  >
                    Kết thúc sớm
                  </button>
                  <button
                    v-if="sale.display_status === 'draft'"
                    class="btn btn-sm btn-outline-danger"
                    :disabled="busy"
                    @click="ask(sale, 'delete')"
                  >
                    Xóa nháp
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!sales.length">
              <td colspan="5" class="text-center text-secondary py-5">
                Chưa có chương trình Flash Sale.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="pages > 1" class="card-footer bg-white py-3">
        <BasePagination
          :page="page"
          :total-pages="pages"
          :total="totalSales"
          item-label="chương trình"
          :disabled="loading"
          @change="load"
        />
      </div>
    </div>

    <div
      v-if="picker"
      class="modal d-block"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pickerTitle"
      @keydown.esc="picker = false"
    >
      <div class="modal-dialog modal-xl modal-dialog-scrollable">
        <div class="modal-content">
          <div class="modal-header">
            <h5 id="pickerTitle" class="modal-title">Chọn sách tham gia</h5>
            <button
              type="button"
              class="btn-close"
              aria-label="Đóng"
              @click="picker = false"
            ></button>
          </div>
          <div class="modal-body">
            <form class="input-group mb-3" @submit.prevent="searchBooks(1)">
              <input
                ref="searchInput"
                v-model="search"
                class="form-control"
                placeholder="Tên sách hoặc mã sản phẩm"
                aria-label="Tìm sách"
              /><button class="btn btn-primary" :disabled="searching">Tìm kiếm</button>
            </form>
            <div v-if="pickerError" class="alert alert-danger">{{ pickerError }}</div>
            <p v-if="searching" role="status">Đang tìm sách...</p>
            <div v-else class="table-responsive">
              <table class="table align-middle">
                <thead>
                  <tr>
                    <th style="width: 72px">Ảnh</th>
                    <th>Tên sách</th>
                    <th>Giá thường</th>
                    <th>Tồn kho</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="book in candidates" :key="book.book_id">
                    <td>
                      <img
                        :src="bookCover(book)"
                        :alt="book.title"
                        class="rounded shadow-sm border book-thumb"
                      />
                    </td>
                    <td>
                      <div class="fw-semibold">{{ book.title }}</div>
                      <div class="small text-secondary">{{ book.isbn }}</div>
                      <span v-if="!book.is_active" class="badge text-bg-warning">Ngừng bán</span>
                    </td>
                    <td>
                      <div class="fw-semibold">{{ money(regular(book)) }}</div>
                      <div
                        v-if="regular(book) < Number(book.price)"
                        class="small text-secondary"
                      >
                        <s>{{ money(book.price) }}</s>
                        <span class="badge text-bg-light border ms-1"
                          >-{{ Number(book.discount_percent) }}%</span
                        >
                      </div>
                    </td>
                    <td>{{ book.inventory?.stock_quantity || 0 }}</td>
                    <td>
                      <button
                        type="button"
                        class="btn btn-outline-primary btn-sm"
                        :disabled="
                          !book.is_active ||
                          form.items.some((i) => i.book_id === book.book_id) ||
                          form.items.length >= 200 ||
                          regular(book) <= 1
                        "
                        @click="add(book)"
                      >
                        {{
                          form.items.some((i) => i.book_id === book.book_id) ? 'Đã chọn' : 'Thêm'
                        }}
                      </button>
                    </td>
                  </tr>
                  <tr v-if="!candidates.length">
                    <td colspan="5" class="text-center text-secondary">Không tìm thấy sách.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="modal-footer">
            <button
              class="btn btn-outline-secondary btn-sm"
              :disabled="bookPage <= 1 || searching"
              @click="searchBooks(bookPage - 1)"
            >
              Trước</button
            ><span>{{ bookPage }}/{{ bookPages }}</span
            ><button
              class="btn btn-outline-secondary btn-sm"
              :disabled="bookPage >= bookPages || searching"
              @click="searchBooks(bookPage + 1)"
            >
              Sau</button
            ><button class="btn btn-primary" @click="picker = false">
              Xong ({{ form.items.length }} sách)
            </button>
          </div>
        </div>
      </div>
    </div>
    <div v-if="picker" class="modal-backdrop show"></div>
    <div
      v-if="confirmation"
      class="modal d-block"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmTitle"
      @keydown.esc="confirmation = null"
    >
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h5 id="confirmTitle" class="modal-title">{{ actionLabels[confirmation.action] }}</h5>
            <button
              class="btn-close"
              aria-label="Đóng"
              :disabled="busy"
              @click="confirmation = null"
            ></button>
          </div>
          <div class="modal-body">
            Bạn muốn {{ actionLabels[confirmation.action].toLowerCase() }} chương trình “{{
              confirmation.sale.name
            }}”?
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" :disabled="busy" @click="confirmation = null">
              Quay lại</button
            ><button class="btn btn-primary" :disabled="busy" @click="runAction">
              {{ busy ? 'Đang xử lý...' : 'Xác nhận' }}
            </button>
          </div>
        </div>
      </div>
    </div>
    <div v-if="confirmation" class="modal-backdrop show"></div>
  </div>
</template>
<script setup>
import { ref, computed, onMounted, nextTick, onBeforeUnmount } from 'vue'
import { flashSaleService } from '@/services/flashSaleService'
import { bookService } from '@/services/adminService'
import BasePagination from '@/components/common/BasePagination.vue'
const sales = ref([]),
  page = ref(1),
  pages = ref(1),
  totalSales = ref(0),
  loading = ref(false),
  busy = ref(false),
  error = ref(''),
  message = ref('')
const editing = ref(false),
  form = ref({ items: [] }),
  picker = ref(false),
  search = ref(''),
  candidates = ref([]),
  searching = ref(false),
  pickerError = ref('')
const bookPage = ref(1),
  bookPages = ref(1),
  searchInput = ref(null),
  confirmation = ref(null),
  bulkPercent = ref(null)
const labels = {
  draft: 'Bản nháp',
  upcoming: 'Sắp diễn ra',
  active: 'Đang diễn ra',
  ended: 'Đã kết thúc',
  cancelled: 'Đã hủy',
}
const actionLabels = { publish: 'Bật', cancel: 'Hủy', end: 'Kết thúc sớm', delete: 'Xóa nháp' }
const editable = computed(
  () => !form.value.flash_sale_id || ['draft', 'upcoming'].includes(form.value.display_status),
)
const isValidBulkPercent = computed(
  () =>
    typeof bulkPercent.value === 'number' &&
    Number.isFinite(bulkPercent.value) &&
    bulkPercent.value >= 0 &&
    bulkPercent.value <= 100,
)
const regular = (b) => Math.round(Number(b.price) * (1 - Number(b.discount_percent || 0) / 100))
// Phần trăm giảm của giá Flash Sale so với giá bìa, làm tròn số nguyên khớp badge phía khách.
const discountPercent = (salePrice, basePrice) => {
  const base = Number(basePrice)
  const sale = Number(salePrice)
  if (!(base > 0) || !Number.isFinite(sale)) return 0
  return Math.round((1 - sale / base) * 100)
}
const priceFromCoverPercent = (basePrice, percent) =>
  Math.round(Number(basePrice) * (1 - Number(percent) / 100))
function onPercentInput(item) {
  const raw = item.discount_percent
  if (raw === '' || raw === null || raw === undefined) {
    item.sale_price = null
    return
  }
  const pct = Number(raw)
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    item.sale_price = null
    return
  }
  item.sale_price = priceFromCoverPercent(item.book.price, pct)
}
function onPriceInput(item) {
  const sale = Number(item.sale_price)
  if (Number.isFinite(sale) && sale > 0) {
    item.discount_percent = discountPercent(sale, item.book.price)
  } else {
    item.discount_percent = null
  }
}
function applyBulkPercent() {
  if (!isValidBulkPercent.value) return
  const pct = Math.round(Number(bulkPercent.value))
  bulkPercent.value = pct
  for (const item of form.value.items) {
    item.discount_percent = pct
    item.sale_price = priceFromCoverPercent(item.book.price, pct)
  }
}
const invalidPrice = (i) =>
  !Number.isSafeInteger(i.sale_price) || i.sale_price <= 0 || i.sale_price >= regular(i.book)
const invalidPercent = (i) =>
  typeof i.discount_percent !== 'number' ||
  !Number.isFinite(i.discount_percent) ||
  i.discount_percent < 0 ||
  i.discount_percent > 100 ||
  invalidPrice(i)
const hasInvalidItems = computed(() => form.value.items.some((i) => invalidPrice(i) || invalidPercent(i)))
const money = (n) => Number(n || 0).toLocaleString('vi-VN') + ' đ'
const bookCover = (book) => {
  const images = book?.images
  if (!images || !images.length) return 'https://via.placeholder.com/150x200?text=No+Cover'
  const primary = images.find((img) => img.is_primary)
  const url = primary ? primary.image_url : images[0].image_url
  return url.startsWith('/uploads') ? `http://localhost:5000${url}` : url
}
const date = (v) => new Date(v).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
function localDate(value) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
  return parts.replace(' ', 'T')
}
async function load(p = page.value) {
  loading.value = true
  error.value = ''
  try {
    const r = await flashSaleService.list({ page: p, limit: 15 })
    sales.value = r.sales
    page.value = r.pagination.page
    pages.value = r.pagination.totalPages
    totalSales.value = r.pagination.total ?? r.sales.length
  } catch (e) {
    error.value = e.response?.data?.message || 'Không thể tải chương trình.'
  } finally {
    loading.value = false
  }
}
function create() {
  error.value = ''
  message.value = ''
  bulkPercent.value = null
  form.value = { name: '', start_at: '', end_at: '', items: [] }
  editing.value = true
}
async function edit(id) {
  busy.value = true
  error.value = ''
  bulkPercent.value = null
  try {
    const r = await flashSaleService.detail(id)
    form.value = {
      ...r,
      start_at: localDate(r.start_at),
      end_at: localDate(r.end_at),
      items: r.items.map((i) => {
        const salePrice = Number(i.sale_price)
        return {
          ...i,
          sale_price: salePrice,
          discount_percent: discountPercent(salePrice, i.book?.price),
          flash_quantity: i.flash_quantity ?? '',
          max_per_order: i.max_per_order ?? 2,
        }
      }),
    }
    editing.value = true
  } catch (e) {
    error.value = e.response?.data?.message || 'Không thể tải chương trình.'
  } finally {
    busy.value = false
  }
}
async function save() {
  error.value = ''
  message.value = ''
  if (form.value.end_at <= form.value.start_at) {
    error.value = 'Thời gian kết thúc phải sau thời gian bắt đầu.'
    return
  }
  if (hasInvalidItems.value) {
    error.value = 'Kiểm tra lại giá Flash Sale của các sách.'
    return
  }
  busy.value = true
  try {
    await flashSaleService.save(form.value.flash_sale_id, {
      name: form.value.name,
      start_at: new Date(form.value.start_at + ':00+07:00').toISOString(),
      end_at: new Date(form.value.end_at + ':00+07:00').toISOString(),
      items: form.value.items.map((i) => ({ book_id: i.book_id, sale_price: i.sale_price })),
    })
    editing.value = false
    message.value = 'Đã lưu chương trình.'
    await load(1)
  } catch (e) {
    error.value = e.response?.data?.message || 'Không thể lưu chương trình.'
  } finally {
    busy.value = false
  }
}
function ask(sale, action) {
  error.value = ''
  confirmation.value = { sale, action }
}
async function runAction() {
  busy.value = true
  const c = confirmation.value
  try {
    if (c.action === 'delete') await flashSaleService.delete(c.sale.flash_sale_id)
    else await flashSaleService.action(c.sale.flash_sale_id, c.action)
    message.value = 'Đã cập nhật chương trình.'
    await load(1)
  } catch (e) {
    error.value = e.response?.data?.message || 'Không thể thực hiện thao tác.'
  } finally {
    busy.value = false
    confirmation.value = null
  }
}
let searchId = 0
async function searchBooks(p = 1) {
  const id = ++searchId
  searching.value = true
  pickerError.value = ''
  try {
    const r = await bookService.getAll({ search: search.value, page: p, limit: 10 })
    if (id !== searchId) return
    candidates.value = r.books || r.data || []
    bookPage.value = p
    bookPages.value = r.pagination?.totalPages || 1
  } catch (e) {
    if (id === searchId) pickerError.value = e.response?.data?.message || 'Không thể tìm sách.'
  } finally {
    if (id === searchId) searching.value = false
  }
}
async function openPicker() {
  picker.value = true
  await nextTick()
  searchInput.value?.focus()
  searchBooks(1)
}
function add(book) {
  if (form.value.items.some((i) => i.book_id === book.book_id)) return
  const basePrice = Number(book.price)
  const regularPrice = regular(book)
  const regularPct = Number(book.discount_percent || 0)
  let pct = Math.min(99, Math.max(Math.ceil(regularPct) + 10, 20))
  let salePrice = priceFromCoverPercent(basePrice, pct)
  if (salePrice >= regularPrice) {
    salePrice = Math.max(1, regularPrice - 1)
    pct = discountPercent(salePrice, basePrice)
  }
  form.value.items.push({
    book_id: book.book_id,
    book,
    discount_percent: pct,
    sale_price: salePrice,
    flash_quantity: Number(book.inventory?.stock_quantity) > 0 ? Number(book.inventory.stock_quantity) : '',
    max_per_order: 2,
  })
}
function move(i, delta) {
  const j = i + delta
  ;[form.value.items[i], form.value.items[j]] = [form.value.items[j], form.value.items[i]]
}
onMounted(() => load(1))
onBeforeUnmount(() => {
  searchId++
})
</script>

<style scoped>
.bulk-percent-group {
  width: 280px;
}
.flash-item-card {
  border-color: #e9ecef !important;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.flash-item-card:hover {
  border-color: #dee2e6 !important;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.05);
}
.flash-item-card--invalid {
  border-color: rgba(220, 53, 69, 0.55) !important;
  background-color: #fffafb !important;
}
.flash-summary-bar {
  background-color: #f8f9fa;
  border: 1px solid #eef0f3;
}
.book-thumb {
  width: 44px;
  height: 60px;
  object-fit: cover;
  flex-shrink: 0;
}
</style>
