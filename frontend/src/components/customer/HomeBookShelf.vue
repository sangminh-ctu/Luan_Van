<template>
  <section
    class="home-shelf rounded-4 shadow-sm overflow-hidden mb-4"
    :class="variant === 'limited' ? 'shelf-limited' : variant === 'ocean' ? 'shelf-ocean' : 'bg-white'"
    :aria-label="title"
    :aria-busy="loading"
  >
    <div class="shelf-heading d-flex justify-content-between align-items-center gap-3 p-3">
      <div class="d-flex align-items-center gap-3">
        <img v-if="iconImage" :src="iconImage" alt="" class="shelf-icon-img flex-shrink-0" />
        <div>
          <div class="d-flex align-items-center flex-wrap gap-2">
            <h5 class="fw-bold mb-0" :class="variant === 'limited' ? 'text-dark fs-4' : variant === 'ocean' ? 'text-white fs-5' : ''">
              <i v-if="!iconImage" :class="['bi', icon, variant === 'ocean' ? 'ocean-icon' : 'text-danger', 'me-2']" aria-hidden="true"></i>{{ title }}
            </h5>
            <span v-if="badgeText" class="shelf-badge">{{ badgeText }}</span>
          </div>
          <p v-if="description" class="small mt-1 mb-0" :class="variant === 'ocean' ? 'ocean-desc' : 'text-secondary'">{{ description }}</p>
        </div>
      </div>
      <RouterLink
        :to="{ path: '/books', query }"
        class="small text-decoration-none fw-semibold text-nowrap"
        :class="variant === 'limited' ? 'limited-more-link' : variant === 'ocean' ? 'ocean-more-link' : 'text-danger'"
      >{{ variant === 'limited' ? 'Xem thêm' : 'Xem tất cả' }} <i class="bi bi-chevron-right" aria-hidden="true"></i></RouterLink>
    </div>

    <div class="p-3">
      <div v-if="loading" class="shelf-grid" role="status">
        <span class="visually-hidden">Đang tải sách</span>
        <div v-for="n in 10" :key="n" class="shelf-placeholder rounded-4 placeholder-glow" aria-hidden="true">
          <span class="placeholder w-100 h-100"></span>
        </div>
      </div>
      <div v-else-if="error" class="text-center py-4" role="alert">
        <p class="text-secondary">{{ error }}</p>
        <button type="button" class="btn btn-outline-danger btn-sm" @click="loadBooks">Thử lại</button>
      </div>
      <div v-else-if="!books.length" class="text-center text-secondary py-4">
        <i class="bi bi-journal-bookmark fs-2 d-block mb-2" aria-hidden="true"></i>{{ emptyMessage }}
      </div>

      <!-- Kệ Ấn bản giới hạn (giao diện sưu tầm riêng) -->
      <div v-else-if="variant === 'limited'" class="shelf-grid">
        <article
          v-for="book in books"
          :key="book.book_id"
          class="card h-100 bg-white border rounded-4 shadow-sm overflow-hidden limited-card"
        >
          <RouterLink :to="'/books/' + book.book_id" class="text-decoration-none text-dark d-flex flex-column h-100">
            <div class="position-relative p-3 pb-2 text-center">
              <img
                v-if="book.images?.length && !failedImages[book.book_id]"
                :src="getBookCoverUrl(book.images, book.title)"
                :alt="book.title"
                loading="lazy"
                class="img-fluid rounded-2 limited-cover"
                @error="failedImages[book.book_id] = true"
              />
              <div v-else class="limited-cover bg-light rounded-2 d-flex flex-column align-items-center justify-content-center text-secondary p-2">
                <i class="bi bi-book fs-1 mb-1" aria-hidden="true"></i>
                <span class="small text-truncate w-100">{{ book.title }}</span>
              </div>
              <div v-if="book.tags?.length" class="position-absolute top-0 start-0 m-2 z-2 d-flex flex-wrap gap-1">
                <span
                  v-for="tag in book.tags.slice(0, 2)"
                  :key="tag.tag_id"
                  class="badge shadow-sm"
                  :style="{ backgroundColor: tag.color }"
                >{{ tag.tag_name }}</span>
              </div>
            </div>
            <div class="card-body p-3 pt-2 d-flex flex-column">
              <h6 class="card-title fw-bold text-dark mb-2 limited-title" :title="book.title">{{ book.title }}</h6>
              <div class="small mt-1">
                <div class="limited-edition-line">
                  <i class="bi bi-gem me-1"></i>Phát hành giới hạn
                  <template v-if="Number(book.inventory?.stock_quantity) > 0">· Còn {{ book.inventory.stock_quantity }} bản</template>
                </div>
                <div v-if="Number(book.inventory?.stock_quantity) > 0" class="text-secondary mt-1">
                  <i class="bi bi-lightning-fill text-warning me-1"></i>Sẵn sàng giao ngay
                </div>
                <div v-else class="text-danger mt-1">Tạm hết hàng</div>
              </div>
              <div class="d-flex align-items-end justify-content-between gap-2 mt-auto pt-3">
                <div class="min-w-0">
                  <div class="d-flex align-items-center flex-wrap gap-1">
                    <span class="limited-price">{{ formatCurrency(book.final_price ?? book.current_price ?? book.price) }}</span>
                    <span
                      v-if="Number(book.effective_discount_percent ?? book.discount_percent) > 0"
                      class="badge bg-danger small"
                    >-{{ Math.round(book.effective_discount_percent ?? book.discount_percent) }}%</span>
                  </div>
                  <div
                    v-if="Number(book.effective_discount_percent ?? book.discount_percent) > 0"
                    class="small text-secondary"
                  >
                    <del>{{ formatCurrency(book.price) }}</del>
                  </div>
                </div>
                <button
                  type="button"
                  class="btn btn-dark btn-sm rounded-3 d-inline-flex align-items-center justify-content-center flex-shrink-0 limited-cart-btn"
                  :disabled="!Number(book.inventory?.stock_quantity)"
                  title="Thêm vào giỏ hàng"
                  aria-label="Thêm vào giỏ hàng"
                  @click.prevent.stop="$emit('add-to-cart', book)"
                >
                  <i class="bi bi-cart3 text-warning"></i>
                </button>
              </div>
            </div>
          </RouterLink>
        </article>
      </div>

      <!-- Kệ sách mặc định (dùng chung ProductCard với trang Tất cả sách) -->
      <div v-else class="shelf-grid">
        <ProductCard
          v-for="book in books"
          :key="book.book_id"
          :book="book"
          @add-to-cart="$emit('add-to-cart', $event)"
        />
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, watch, onBeforeUnmount } from 'vue';
import { publicBookService } from '@/services/bookService';
import { getBookCoverUrl } from '@/utils/imageHelper';
import ProductCard from '@/components/customer/ProductCard.vue';
import { useRealtimeSync } from '@/composables/useRealtimeSync';

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  icon: { type: String, default: 'bi-book' },
  iconImage: { type: String, default: '' },
  badgeText: { type: String, default: '' },
  variant: { type: String, default: 'default' },
  query: { type: Object, required: true },
  emptyMessage: { type: String, default: 'Sách trong mục này đang được cập nhật.' },
});

defineEmits(['add-to-cart']);

const books = ref([]);
const loading = ref(true);
const error = ref('');
const failedImages = ref({});
let requestId = 0;

async function loadBooks({ silent = false } = {}) {
  const id = ++requestId;
  if (!silent) {
    loading.value = true;
    error.value = '';
  }
  try {
    const result = await publicBookService.getBooks({ ...props.query, limit: 10 });
    if (id === requestId) {
      books.value = (result.books || []).slice(0, 10);
      failedImages.value = {};
      error.value = '';
    }
  } catch {
    if (id === requestId && !silent) error.value = 'Không thể tải sách. Vui lòng thử lại.';
  } finally {
    if (id === requestId) loading.value = false;
  }
}

const formatCurrency = value => Number(value || 0).toLocaleString('vi-VN') + ' đ';

watch(() => props.query, () => loadBooks(), { immediate: true, deep: true });
useRealtimeSync(['catalog.updated', 'flash_sale.updated'], () => loadBooks({ silent: true }));
onBeforeUnmount(() => { requestId++; });
</script>

<style scoped>
.shelf-heading {
  background: #fce4ec;
  border-bottom: 1px solid #f5d9df;
}
.shelf-limited {
  background: linear-gradient(180deg, #fdf6e4 0%, #ffffff 48%);
  border: 1px solid #f3e3bd;
}
.shelf-limited .shelf-heading {
  background: transparent;
  border-bottom: none;
  padding-bottom: 4px !important;
}
.shelf-ocean {
  background: linear-gradient(180deg, #e3f0fc 0%, #f4f9fe 100%);
  border: 1px solid #cfe3f7;
}
.shelf-ocean .shelf-heading {
  background: #1565c0;
  border-bottom: none;
  padding: 14px 18px !important;
}
.ocean-icon {
  color: #ffffff;
}
.ocean-desc {
  color: rgba(255, 255, 255, 0.85);
}
.ocean-more-link {
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.7);
  border-radius: 999px;
  padding: 5px 14px;
  transition: background 0.2s ease;
}
.ocean-more-link:hover {
  background: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}
.shelf-icon-img {
  width: 52px;
  height: 52px;
  object-fit: contain;
}
.shelf-badge {
  background: linear-gradient(90deg, #f3d08a 0%, #e4b363 100%);
  color: #4a2c00;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.4px;
  padding: 4px 10px;
  border-radius: 6px;
  text-transform: uppercase;
}
.limited-more-link {
  color: #b4690e;
}
.limited-more-link:hover {
  color: #8a4f08;
}
.shelf-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
.limited-card {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.limited-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 0.5rem 1.25rem rgba(0, 0, 0, 0.1) !important;
}
.limited-cover {
  width: 100%;
  height: 195px;
  object-fit: contain;
}
.limited-title {
  font-size: 15px;
  line-height: 1.4;
  height: 42px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.limited-edition-line {
  color: #b4690e;
  font-weight: 600;
}
.limited-price {
  color: #111827;
  font-weight: 800;
  font-size: 18px;
}
.limited-cart-btn {
  width: 36px;
  height: 36px;
  padding: 0;
}
.min-w-0 {
  min-width: 0;
}
.shelf-placeholder {
  height: 370px;
  background: #f4f4f4;
  overflow: hidden;
  color: #eee;
}
@media (max-width: 991.98px) {
  .shelf-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 575.98px) {
  .shelf-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .limited-cover {
    height: 160px;
  }
}
</style>
