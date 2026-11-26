<template>
  <article class="card h-100 bg-white border rounded-4 shadow-sm overflow-hidden book-card">
    <RouterLink
      :to="'/books/' + book.book_id"
      class="text-decoration-none text-dark d-flex flex-column h-100"
    >
      <!-- Khu vực ảnh bìa, nhãn giảm giá và nút yêu thích -->
      <div class="position-relative p-3 pb-2 text-center">
        <div class="position-absolute top-0 start-0 m-2 z-2 d-flex flex-column align-items-start gap-1">
          <span
            v-if="discountPercent > 0"
            class="badge bg-danger rounded-2 px-2 py-1 fw-semibold shadow-sm"
          >
            -{{ Math.round(discountPercent) }}%
          </span>
          <span
            v-else-if="primaryTag"
            class="badge rounded-2 px-2 py-1 fw-semibold shadow-sm"
            :style="{ backgroundColor: primaryTag.color }"
          >
            {{ primaryTag.tag_name }}
          </span>
        </div>

        <button
          type="button"
          class="btn btn-light btn-sm rounded-circle border shadow-sm position-absolute top-0 end-0 m-2 z-2 d-inline-flex align-items-center justify-content-center heart-btn"
          :title="isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'"
          :aria-label="isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'"
          :aria-pressed="isFavorite"
          @click.prevent.stop="toggleFavorite"
        >
          <i class="bi" :class="isFavorite ? 'bi-heart-fill text-danger' : 'bi-heart text-secondary'"></i>
        </button>

        <img
          v-if="book.images?.length && !imageFailed"
          :src="coverUrl"
          :alt="book.title"
          loading="lazy"
          class="img-fluid rounded-2 book-cover"
          @error="imageFailed = true"
        />
        <div
          v-else
          class="book-cover bg-light rounded-2 d-flex flex-column align-items-center justify-content-center text-secondary p-2"
        >
          <i class="bi bi-book fs-1 mb-1" aria-hidden="true"></i>
          <span class="small text-truncate w-100">{{ book.title }}</span>
        </div>
      </div>

      <!-- Nội dung thông tin sách -->
      <div class="card-body p-3 pt-2 d-flex flex-column">
        <!-- Tên sách -->
        <h6 class="card-title fw-bold text-dark mb-2 book-title" :title="book.title">
          {{ book.title }}
        </h6>

        <!-- Trạng thái tồn kho -->
        <div class="small fw-medium mb-1">
          <span v-if="isOutOfStock" class="text-danger">
            <i class="bi bi-x-circle-fill me-1"></i>Hết hàng
          </span>
          <span v-else-if="isLowStock" class="stock-low">
            <i class="bi bi-exclamation-circle me-1"></i>Chỉ còn {{ stockQuantity }} cuốn
          </span>
          <span v-else class="text-success">
            <i class="bi bi-check-circle-fill me-1"></i>Còn hàng
          </span>
        </div>

        <!-- Đánh giá sao -->
        <div class="d-flex align-items-center gap-1 small mb-2">
          <div class="d-inline-flex align-items-center gap-1 star-row" :aria-label="`Đánh giá ${ratingAverage} trên 5`">
            <i
              v-for="star in 5"
              :key="star"
              class="bi"
              :class="getStarClass(star)"
            ></i>
          </div>
          <span class="text-muted">({{ reviewCount }})</span>
        </div>

        <!-- Giá bán -->
        <div class="mt-auto mb-3">
          <div class="text-danger fw-bold fs-5 lh-sm">
            {{ formatCurrency(book.final_price ?? book.current_price ?? book.price) }}
          </div>
          <div class="text-muted text-decoration-line-through small original-price">
            <span v-if="discountPercent > 0">{{ formatCurrency(book.price) }}</span>
          </div>
        </div>

        <!-- Nút thêm vào giỏ -->
        <button
          type="button"
          class="btn btn-sm w-100 rounded-3 fw-semibold py-2 d-flex align-items-center justify-content-center gap-2 cart-action-btn"
          :class="isOutOfStock ? 'btn-light text-secondary border-0' : 'btn-outline-danger'"
          :disabled="isOutOfStock"
          @click.prevent.stop="$emit('add-to-cart', book)"
        >
          <i class="bi bi-cart3"></i>
          <span>{{ isOutOfStock ? 'Hết hàng' : 'Thêm vào giỏ' }}</span>
        </button>
      </div>
    </RouterLink>
  </article>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { getBookCoverUrl } from '@/utils/imageHelper';

const FAVORITES_KEY = 'bookstore_favorite_ids';

const props = defineProps({
  book: {
    type: Object,
    required: true
  }
});

defineEmits(['add-to-cart']);

const imageFailed = ref(false);
const isFavorite = ref(false);

function readFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(Number) : [];
  } catch {
    return [];
  }
}

function syncFavoriteState() {
  const id = Number(props.book?.book_id);
  isFavorite.value = readFavorites().includes(id);
}

function toggleFavorite() {
  const id = Number(props.book?.book_id);
  if (!id) return;
  const list = readFavorites();
  const idx = list.indexOf(id);
  if (idx >= 0) {
    list.splice(idx, 1);
    isFavorite.value = false;
  } else {
    list.push(id);
    isFavorite.value = true;
  }
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

watch(
  () => props.book?.book_id,
  () => {
    imageFailed.value = false;
    syncFavoriteState();
  },
  { immediate: true }
);

const stockQuantity = computed(() => Number(props.book.inventory?.stock_quantity ?? 0));
const isOutOfStock = computed(() => stockQuantity.value <= 0);
const isLowStock = computed(() => stockQuantity.value > 0 && stockQuantity.value <= 10);

const discountPercent = computed(() => {
  return Number(props.book.effective_discount_percent ?? props.book.discount_percent ?? 0);
});

const primaryTag = computed(() => props.book.tags?.[0] || null);

const coverUrl = computed(() => getBookCoverUrl(props.book.images, props.book.title));

const ratingAverage = computed(() => Number(props.book.rating_average ?? 0));
const reviewCount = computed(() => Number(props.book.review_count ?? 0));

function getStarClass(star) {
  if (ratingAverage.value >= star) return 'bi-star-fill text-warning';
  if (ratingAverage.value >= star - 0.5) return 'bi-star-half text-warning';
  return 'bi-star text-muted opacity-50';
}

function formatCurrency(val) {
  if (!val && val !== 0) return '0 đ';
  return Number(val).toLocaleString('vi-VN') + ' đ';
}
</script>

<style scoped>
.book-card {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.book-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 0.5rem 1.25rem rgba(0, 0, 0, 0.1) !important;
}
.book-cover {
  width: 100%;
  height: 195px;
  object-fit: contain;
}
.heart-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  background-color: #ffffff;
}
.book-title {
  font-size: 15px;
  line-height: 1.4;
  height: 42px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.stock-low {
  color: #d97706;
}
.star-row {
  font-size: 13px;
}
.original-price {
  min-height: 18px;
}
.cart-action-btn:disabled {
  background-color: #e9ecef;
  color: #9ca3af;
  opacity: 1;
}
@media (max-width: 575.98px) {
  .book-cover {
    height: 160px;
  }
}
</style>
