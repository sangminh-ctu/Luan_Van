<template>
  <section
    v-if="loading || error || (spotlight && tabs.length)"
    class="spotlight bg-white rounded-4 shadow-sm overflow-hidden mb-4"
    :aria-label="spotlight?.title || 'Sách tuyển chọn'"
    :aria-busy="loading"
  >
    <div v-if="loading" class="p-5 text-center text-secondary" role="status">
      Đang tải sách tuyển chọn…
    </div>
    <div v-else-if="error" class="p-4 text-center" role="alert">
      <p>{{ error }}</p>
      <button class="btn btn-outline-danger btn-sm" @click="load">Thử lại</button>
    </div>
    <template v-else>
      <img
        v-if="spotlight.banner_url && !bannerFailed"
        :src="formatImageUrl(spotlight.banner_url)"
        :alt="spotlight.banner_alt || spotlight.title"
        class="spotlight-banner"
        @error="bannerFailed = true"
      />
      <div class="p-3 p-md-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <h4 class="fw-bold mb-0 text-danger">{{ spotlight.title }}</h4>
          <div
            v-if="tabs.length > 1"
            class="spotlight-tabs d-flex gap-2"
            role="group"
            aria-label="Chọn nhóm sách"
          >
            <button
              v-for="tab in tabs"
              :key="tab.key"
              type="button"
              class="btn btn-sm rounded-pill text-nowrap"
              :class="selectedKey === tab.key ? 'btn-danger' : 'btn-outline-secondary'"
              :aria-pressed="selectedKey === tab.key"
              @click="selectedKey = tab.key"
            >
              {{ tab.label }}
            </button>
          </div>
        </div>

        <div class="spotlight-grid">
          <ProductCard
            v-for="book in currentTab?.books || []"
            :key="book.book_id"
            :book="book"
            @add-to-cart="$emit('add-to-cart', $event)"
          />
        </div>

        <div v-if="currentTab?.category_id" class="text-end mt-3">
          <RouterLink
            :to="{ path: '/books', query: { category_id: currentTab.category_id } }"
            class="text-danger fw-semibold text-decoration-none"
          >
            Xem tất cả <i class="bi bi-chevron-right" aria-hidden="true"></i>
          </RouterLink>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { siteConfigService } from '@/services/siteConfigService'
import { formatImageUrl } from '@/utils/imageHelper'
import ProductCard from '@/components/customer/ProductCard.vue'
import { useRealtimeSync } from '@/composables/useRealtimeSync'

const props = defineProps({ config: { type: Object, default: undefined } })
defineEmits(['add-to-cart'])

const loaded = ref(null)
const loading = ref(false)
const error = ref('')
const bannerFailed = ref(false)
const selectedKey = ref('')

const spotlight = computed(() => (props.config === undefined ? loaded.value : props.config))

const tabs = computed(() => {
  const data = spotlight.value
  if (!data) return []
  const result = data.manual_books?.length
    ? [{ key: 'manual', label: data.manual_tab_label, books: data.manual_books }]
    : []
  for (const category of data.categories || []) {
    if (category.books?.length)
      result.push({
        key: String(category.category_id),
        label: category.category_name,
        category_id: category.category_id,
        books: category.books,
      })
  }
  return result
})

const currentTab = computed(
  () => tabs.value.find((tab) => tab.key === selectedKey.value) || tabs.value[0],
)

watch(spotlight, () => {
  bannerFailed.value = false
})

watch(
  tabs,
  (value) => {
    if (!value.some((tab) => tab.key === selectedKey.value)) selectedKey.value = value[0]?.key || ''
  },
  { immediate: true },
)

async function load({ silent = false } = {}) {
  if (!silent) {
    loading.value = true
    error.value = ''
  }
  try {
    loaded.value = await siteConfigService.getSpotlight()
    error.value = ''
  } catch {
    if (!silent) error.value = 'Không thể tải sách tuyển chọn. Vui lòng thử lại.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (props.config === undefined) load()
})

useRealtimeSync(['catalog.updated', 'flash_sale.updated'], () => {
  if (props.config === undefined) load({ silent: true })
})
</script>

<style scoped>
.spotlight-banner {
  display: block;
  width: 100%;
  height: auto;
}
.spotlight-tabs {
  max-width: 100%;
  overflow-x: auto;
  padding-bottom: 4px;
}
.spotlight-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 991px) {
  .spotlight-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 575px) {
  .spotlight-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
}
</style>
