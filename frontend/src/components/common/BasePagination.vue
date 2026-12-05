<template>
  <nav
    v-if="totalPages > 1"
    aria-label="Phân trang"
    class="d-flex flex-wrap align-items-center justify-content-between gap-2"
  >
    <div v-if="summaryText" class="small text-secondary">
      {{ summaryText }}
    </div>
    <div v-else class="small text-secondary">
      Hiển thị trang <strong>{{ page }}</strong> trên <strong>{{ totalPages }}</strong>
      <template v-if="total !== null && total !== undefined">
        (Tổng cộng <strong>{{ total }}</strong> {{ itemLabel }})
      </template>
    </div>

    <div class="d-flex align-items-center flex-wrap gap-1">
      <button
        type="button"
        class="btn btn-sm btn-outline-secondary px-3"
        :disabled="disabled || page <= 1"
        @click="goToPage(page - 1)"
      >
        <i class="bi bi-chevron-left me-1"></i>Trước
      </button>

      <template v-for="item in visiblePages" :key="item">
        <span
          v-if="typeof item === 'string'"
          class="px-2 text-secondary fw-semibold user-select-none"
          aria-hidden="true"
        >
          ...
        </span>
        <button
          v-else
          type="button"
          class="btn btn-sm px-3 fw-semibold"
          :class="page === item ? activeClass : 'btn-light border text-secondary'"
          :disabled="disabled"
          :aria-current="page === item ? 'page' : undefined"
          @click="goToPage(item)"
        >
          {{ item }}
        </button>
      </template>

      <button
        type="button"
        class="btn btn-sm btn-outline-secondary px-3"
        :disabled="disabled || page >= totalPages"
        @click="goToPage(page + 1)"
      >
        Sau<i class="bi bi-chevron-right ms-1"></i>
      </button>
    </div>
  </nav>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  page: {
    type: Number,
    required: true,
  },
  totalPages: {
    type: Number,
    required: true,
  },
  total: {
    type: Number,
    default: null,
  },
  itemLabel: {
    type: String,
    default: 'mục',
  },
  summaryText: {
    type: String,
    default: '',
  },
  maxVisible: {
    type: Number,
    default: 5,
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  activeClass: {
    type: String,
    default: 'btn-primary text-white',
  },
})

const emit = defineEmits(['change'])

const visiblePages = computed(() => {
  const total = Number(props.totalPages) || 1
  const current = Math.min(Math.max(1, Number(props.page) || 1), total)
  const maxVisible = Math.max(3, Number(props.maxVisible) || 5)

  if (total <= maxVisible) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const half = Math.floor(maxVisible / 2)
  const start = Math.max(1, Math.min(current - half, total - maxVisible + 1))
  const end = start + maxVisible - 1

  const pages = []
  if (start > 1) pages.push('ellipsis-left')
  for (let i = start; i <= end; i++) {
    pages.push(i)
  }
  if (end < total) pages.push('ellipsis-right')
  return pages
})

function goToPage(target) {
  if (props.disabled) return
  if (target < 1 || target > props.totalPages || target === props.page) return
  emit('change', target)
}
</script>
