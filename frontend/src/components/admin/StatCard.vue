<template>
  <div class="card border-0 shadow-sm rounded-4 h-100">
    <div class="card-body p-3 p-xl-4 d-flex flex-column justify-content-between">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-3">
        <div>
          <p class="text-secondary small fw-semibold mb-1">{{ title }}</p>
          <h2 class="h4 fw-bold text-dark mb-0">{{ value }}</h2>
        </div>
        <div
          class="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
          :class="iconBoxClass"
          style="width: 44px; height: 44px;"
        >
          <i class="bi fs-5" :class="icon" aria-hidden="true"></i>
        </div>
      </div>

      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 small">
        <div class="d-flex align-items-center flex-wrap gap-2">
          <span
            v-if="trend !== null && trend !== undefined"
            class="badge rounded-pill fw-semibold"
            :class="trendBadgeClass"
          >
            <i class="bi me-1" :class="trendIcon" aria-hidden="true"></i>{{ formattedTrend }}
          </span>
          <span
            v-else-if="showComparison"
            class="badge rounded-pill bg-light text-secondary border fw-medium"
          >
            Không có dữ liệu so sánh
          </span>
          <span v-if="subtitle" class="text-secondary">{{ subtitle }}</span>
        </div>

        <RouterLink
          v-if="to"
          :to="to"
          class="text-decoration-none fw-semibold text-primary text-nowrap"
        >
          {{ linkLabel }} <i class="bi bi-arrow-right-short" aria-hidden="true"></i>
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  value: { type: [String, Number], required: true },
  icon: { type: String, default: 'bi-bar-chart' },
  tone: { type: String, default: 'primary' },
  trend: { type: Number, default: null },
  showComparison: { type: Boolean, default: false },
  subtitle: { type: String, default: '' },
  to: { type: [String, Object], default: null },
  linkLabel: { type: String, default: 'Xem' },
})

const toneMap = {
  primary: 'bg-primary-subtle text-primary',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning-emphasis',
  danger: 'bg-danger-subtle text-danger',
  info: 'bg-info-subtle text-info-emphasis',
}

const iconBoxClass = computed(() => toneMap[props.tone] || toneMap.primary)

const trendBadgeClass = computed(() => {
  if (props.trend > 0) return 'bg-success-subtle text-success'
  if (props.trend < 0) return 'bg-danger-subtle text-danger'
  return 'bg-light text-secondary border'
})

const trendIcon = computed(() => {
  if (props.trend > 0) return 'bi-arrow-up-right'
  if (props.trend < 0) return 'bi-arrow-down-right'
  return 'bi-dash'
})

const formattedTrend = computed(() => {
  if (props.trend === null || props.trend === undefined) return ''
  const prefix = props.trend > 0 ? '+' : ''
  return `${prefix}${props.trend}%`
})
</script>
