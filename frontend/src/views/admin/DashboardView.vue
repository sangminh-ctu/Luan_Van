<template>
  <div class="container-fluid py-2">
    <!-- Header & Bộ lọc thời gian -->
    <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <h1 class="h3 fw-bold text-dark mb-1">Tổng quan kinh doanh</h1>
        <p class="text-secondary small mb-0">
          <i class="bi bi-calendar3 me-1" aria-hidden="true"></i>
          <strong class="text-dark fw-semibold">{{ periodSubtitle }}</strong>
          <span class="mx-1">·</span>
          <span>{{ currentDate }}</span>
        </p>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm shadow-sm" role="group" aria-label="Chọn khoảng thời gian nhanh">
          <button
            v-for="item in rangeOptions"
            :key="item.value"
            type="button"
            class="btn fw-semibold"
            :class="isQuickRangeActive(item.value) ? 'btn-primary' : 'btn-white bg-white border text-secondary'"
            :aria-pressed="isQuickRangeActive(item.value)"
            :disabled="loading"
            @click="selectQuickRange(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <button
          type="button"
          class="btn btn-sm fw-semibold shadow-sm"
          :class="isCustomRangeActive || showCustomRange ? 'btn-primary' : 'btn-white bg-white border text-secondary'"
          :aria-expanded="showCustomRange"
          aria-controls="dashboard-custom-range-panel"
          :disabled="loading"
          @click="toggleCustomRangePanel"
        >
          <i class="bi bi-calendar-range me-1" aria-hidden="true"></i>Tùy chọn
        </button>

        <button
          type="button"
          class="btn btn-sm btn-outline-secondary shadow-sm"
          aria-label="Làm mới dữ liệu tổng quan"
          :disabled="loading"
          @click="loadDashboard()"
        >
          <i class="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>Làm mới
        </button>
      </div>
    </header>

    <!-- Panel chọn khoảng ngày Từ–Đến -->
    <section
      v-if="showCustomRange"
      id="dashboard-custom-range-panel"
      aria-label="Chọn khoảng ngày tùy chọn"
      class="card border-0 shadow-sm rounded-4 mb-4"
    >
      <div class="card-body py-3 px-3 px-lg-4">
        <form class="row g-2 align-items-end" novalidate @submit.prevent="applyCustomRange">
          <div class="col-12 col-sm-auto">
            <label for="dashboard-date-from" class="form-label small fw-semibold text-secondary mb-1">
              Từ ngày
            </label>
            <input
              id="dashboard-date-from"
              v-model="customRangeForm.from"
              type="date"
              class="form-control form-control-sm"
              :class="{ 'is-invalid': !!customRangeError }"
              :max="customRangeForm.to || undefined"
              @input="validateCustomRangeInput"
            />
          </div>
          <div class="col-12 col-sm-auto">
            <label for="dashboard-date-to" class="form-label small fw-semibold text-secondary mb-1">
              Đến ngày
            </label>
            <input
              id="dashboard-date-to"
              v-model="customRangeForm.to"
              type="date"
              class="form-control form-control-sm"
              :class="{ 'is-invalid': !!customRangeError }"
              :min="customRangeForm.from || undefined"
              @input="validateCustomRangeInput"
            />
          </div>
          <div class="col-12 col-sm-auto d-flex align-items-center gap-2">
            <button
              type="submit"
              class="btn btn-sm btn-primary fw-semibold px-3"
              :disabled="loading || !!customRangeError"
            >
              Áp dụng
            </button>
            <button
              type="button"
              class="btn btn-sm btn-light border text-secondary"
              @click="showCustomRange = false"
            >
              Đóng
            </button>
          </div>
        </form>
        <div v-if="customRangeError" class="text-danger small mt-2" role="alert">
          <i class="bi bi-exclamation-circle me-1" aria-hidden="true"></i>{{ customRangeError }}
        </div>
      </div>
    </section>

    <div v-if="loading && !data" class="text-center text-secondary py-5" role="status">
      <div class="spinner-border text-primary mb-2" role="status"></div>
      <div>Đang tổng hợp dữ liệu kinh doanh…</div>
    </div>

    <div
      v-else-if="error"
      class="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2"
      role="alert"
    >
      <span>{{ error }}</span>
      <button type="button" class="btn btn-sm btn-outline-danger" @click="loadDashboard">Thử lại</button>
    </div>

    <template v-else-if="data">
      <!-- Hàng 1: 3 thẻ KPI Tài chính (Thu - Chi - Dòng tiền) -->
      <div class="row g-3 mb-3">
        <div class="col-12 col-md-4">
          <StatCard
            title="Doanh thu trong kỳ"
            :value="formatCurrency(data.kpis.revenue)"
            icon="bi-cash-stack"
            tone="success"
            :trend="data.kpis.revenue_growth_percent"
            show-comparison
            :subtitle="data.kpis.revenue_growth_percent === null ? '' : 'So với kỳ trước'"
          />
        </div>
        <div class="col-12 col-md-4">
          <StatCard
            title="Chi nhập kho trong kỳ"
            :value="formatCurrency(data.kpis.import_cost)"
            icon="bi-truck"
            tone="danger"
            :trend="data.kpis.import_cost_growth_percent"
            show-comparison
            :subtitle="`${data.kpis.completed_imports_count} phiếu nhập đã hoàn tất`"
            to="/admin/stock-receipts"
            link-label="Phiếu kho"
          />
        </div>
        <div class="col-12 col-md-4">
          <StatCard
            title="Chênh lệch Thu – Chi"
            :value="formatSignedCurrency(data.kpis.net_cashflow)"
            icon="bi-wallet2"
            :tone="data.kpis.net_cashflow >= 0 ? 'primary' : 'warning'"
            subtitle="Doanh thu thực thu trừ chi nhập kho"
          />
        </div>
      </div>

      <!-- Hàng 2: 3 thẻ KPI Vận hành -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-md-4">
          <StatCard
            title="Đơn hàng trong kỳ"
            :value="formatNumber(data.kpis.orders_count)"
            icon="bi-bag-check"
            tone="primary"
            :trend="data.kpis.orders_growth_percent"
            show-comparison
            :subtitle="`${data.kpis.pending_orders_count} đơn chờ xác nhận`"
            to="/admin/orders"
            link-label="Xử lý"
          />
        </div>
        <div class="col-12 col-md-4">
          <StatCard
            title="Cảnh báo tồn kho"
            :value="`${lowAndOutCount} đầu sách`"
            icon="bi-exclamation-triangle"
            :tone="lowAndOutCount > 0 ? 'warning' : 'success'"
            :subtitle="`${data.kpis.pending_receipts_count} phiếu nhập chờ duyệt`"
            to="/admin/stock-receipts"
            link-label="Duyệt"
          />
        </div>
        <div class="col-12 col-md-4">
          <StatCard
            title="Khách hàng mới"
            :value="formatNumber(data.kpis.new_customers_count)"
            icon="bi-people"
            tone="info"
            :subtitle="customerSubtitle"
            to="/admin/users/customers"
          />
        </div>
      </div>

      <!-- Hàng 3: Biểu đồ Doanh thu, Chi nhập kho & Cơ cấu trạng thái đơn hàng -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-xl-8">
          <section class="card border-0 shadow-sm rounded-4 h-100">
            <div class="card-body p-3 p-lg-4">
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <h2 class="h6 fw-bold text-dark mb-0">
                    {{ chartMode === 'finance' ? 'Biểu đồ doanh thu & chi nhập kho' : 'Biểu đồ xu hướng số đơn hàng' }}
                  </h2>
                  <small class="text-secondary">
                    <template v-if="chartMode === 'finance'">
                      Doanh thu theo ngày giao, chi nhập kho theo ngày duyệt phiếu ({{ currentRangeLabel }})
                    </template>
                    <template v-else>
                      Tổng số đơn khách đặt theo ngày đặt ({{ currentRangeLabel }})
                    </template>
                  </small>
                </div>

                <div class="d-flex align-items-center gap-2">
                  <span v-if="loading" class="spinner-border spinner-border-sm text-primary" role="status"></span>
                  <div class="btn-group btn-group-sm" role="group" aria-label="Chuyển loại biểu đồ">
                    <button
                      type="button"
                      class="btn fw-semibold"
                      :class="chartMode === 'finance' ? 'btn-primary' : 'btn-outline-secondary'"
                      @click="switchChartMode('finance')"
                    >
                      <i class="bi bi-bar-chart-fill me-1" aria-hidden="true"></i>Thu – Chi
                    </button>
                    <button
                      type="button"
                      class="btn fw-semibold"
                      :class="chartMode === 'orders' ? 'btn-success' : 'btn-outline-secondary'"
                      @click="switchChartMode('orders')"
                    >
                      <i class="bi bi-graph-up me-1" aria-hidden="true"></i>Số đơn hàng
                    </button>
                  </div>
                </div>
              </div>
              <div
                v-if="!hasMainChartData"
                class="d-flex flex-column align-items-center justify-content-center text-secondary small"
                style="height: 310px;"
              >
                <i class="bi bi-bar-chart fs-2 mb-2 opacity-50" aria-hidden="true"></i>
                <span>Chưa có dữ liệu trong khoảng này</span>
              </div>
              <div v-else style="height: 310px; position: relative;">
                <canvas ref="revenueCanvas"></canvas>
              </div>
            </div>
          </section>
        </div>

        <div class="col-12 col-xl-4">
          <section class="card border-0 shadow-sm rounded-4 h-100">
            <div class="card-body p-3 p-lg-4 d-flex flex-column">
              <h2 class="h6 fw-bold text-dark mb-1">Trạng thái đơn hàng</h2>
              <small class="text-secondary mb-3">Phân bổ đơn hàng ({{ currentRangeLabel }})</small>

              <div v-if="totalStatusOrders === 0" class="text-center text-secondary my-auto py-4 small">
                Chưa có dữ liệu trong khoảng này
              </div>
              <template v-else>
                <div style="height: 210px; position: relative;" class="mb-3">
                  <canvas ref="statusCanvas"></canvas>
                </div>
                <div class="d-flex flex-column gap-2 small mt-auto">
                  <div
                    v-for="item in statusLegendItems"
                    :key="item.key"
                    class="d-flex justify-content-between align-items-center"
                  >
                    <span class="d-flex align-items-center gap-2 text-secondary">
                      <span
                        class="rounded-circle d-inline-block"
                        :style="{ width: '10px', height: '10px', backgroundColor: item.color }"
                      ></span>
                      {{ item.label }}
                    </span>
                    <span class="fw-semibold text-dark">{{ item.count }}</span>
                  </div>
                </div>
              </template>
            </div>
          </section>
        </div>
      </div>

      <!-- Hàng 3: Đơn hàng gần đây & Top sách / Cảnh báo tồn kho -->
      <div class="row g-3">
        <div class="col-12 col-xl-7">
          <section class="card border-0 shadow-sm rounded-4 h-100">
            <div class="card-body p-3 p-lg-4">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h2 class="h6 fw-bold text-dark mb-0">Đơn hàng gần đây</h2>
                <RouterLink to="/admin/orders" class="small fw-semibold text-decoration-none">
                  Xem tất cả <i class="bi bi-arrow-right-short" aria-hidden="true"></i>
                </RouterLink>
              </div>

              <div v-if="!data.recent_orders.length" class="text-center text-secondary py-4 small">
                Chưa có đơn hàng nào.
              </div>
              <div v-else class="table-responsive">
                <table class="table table-hover align-middle mb-0 small">
                  <thead class="table-light">
                    <tr>
                      <th scope="col">Mã đơn</th>
                      <th scope="col">Khách hàng</th>
                      <th scope="col" class="text-end">Tổng tiền</th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col" class="text-nowrap">Ngày đặt</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="order in data.recent_orders" :key="order.order_id">
                      <td class="fw-semibold text-nowrap">
                        <RouterLink
                          :to="`/admin/orders/${order.order_id}`"
                          class="text-decoration-none font-monospace"
                        >
                          {{ order.order_code }}
                        </RouterLink>
                      </td>
                      <td>{{ order.customer_name || 'Khách hàng' }}</td>
                      <td class="text-end fw-semibold text-nowrap">{{ formatCurrency(order.total_amount) }}</td>
                      <td class="text-nowrap">
                        <span class="badge rounded-pill" :class="orderStatusBadge(order.order_status)">
                          {{ orderStatusLabel(order.order_status) }}
                        </span>
                      </td>
                      <td class="text-secondary text-nowrap">{{ formatUserDate(order.order_date) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>

        <div class="col-12 col-xl-5">
          <section class="card border-0 shadow-sm rounded-4 h-100">
            <div class="card-header bg-white border-bottom px-3 px-lg-4 pt-3 pb-0 rounded-top-4">
              <ul class="nav nav-tabs card-header-tabs small" role="tablist">
                <li class="nav-item" role="presentation">
                  <button
                    type="button"
                    class="nav-link fw-semibold"
                    :class="{ active: sideTab === 'top_books' }"
                    @click="sideTab = 'top_books'"
                  >
                    <i class="bi bi-trophy me-1 text-warning"></i>Top sách bán chạy
                  </button>
                </li>
                <li class="nav-item" role="presentation">
                  <button
                    type="button"
                    class="nav-link fw-semibold"
                    :class="{ active: sideTab === 'low_stock' }"
                    @click="sideTab = 'low_stock'"
                  >
                    <i class="bi bi-box-seam me-1 text-danger"></i>Sắp hết hàng
                    <span v-if="lowAndOutCount > 0" class="badge bg-danger rounded-pill ms-1">
                      {{ lowAndOutCount }}
                    </span>
                  </button>
                </li>
                <li class="nav-item" role="presentation">
                  <button
                    type="button"
                    class="nav-link fw-semibold"
                    :class="{ active: sideTab === 'imports' }"
                    @click="sideTab = 'imports'"
                  >
                    <i class="bi bi-receipt me-1 text-primary"></i>Chi nhập kho
                  </button>
                </li>
              </ul>
            </div>

            <div class="card-body p-3 p-lg-4">
              <!-- Tab Top sách bán chạy -->
              <template v-if="sideTab === 'top_books'">
                <div v-if="!data.top_books.length" class="text-center text-secondary py-4 small">
                  Chưa có dữ liệu trong khoảng này
                </div>
                <div v-else class="list-group list-group-flush">
                  <div
                    v-for="(book, idx) in data.top_books"
                    :key="book.book_id"
                    class="list-group-item px-0 py-2 d-flex justify-content-between align-items-start gap-2"
                  >
                    <div class="d-flex align-items-start gap-2 overflow-hidden">
                      <span
                        class="badge rounded-pill mt-1 flex-shrink-0"
                        :class="idx === 0 ? 'bg-warning text-dark' : 'bg-light text-secondary border'"
                      >
                        #{{ idx + 1 }}
                      </span>
                      <div class="overflow-hidden">
                        <div class="fw-semibold text-dark text-truncate" :title="book.title">
                          {{ book.title }}
                        </div>
                        <div class="small text-secondary">
                          Đã bán <strong>{{ book.units_sold }}</strong> cuốn · Tồn: {{ book.stock_quantity }}
                        </div>
                      </div>
                    </div>
                    <span class="fw-semibold text-success small text-nowrap">
                      {{ formatCurrency(book.revenue) }}
                    </span>
                  </div>
                </div>
              </template>

              <!-- Tab Sách sắp hết hàng -->
              <template v-else-if="sideTab === 'low_stock'">
                <div v-if="!data.low_stock_books.length" class="text-center text-success py-4 small">
                  <i class="bi bi-check-circle-fill me-1"></i>Tất cả đầu sách đang có tồn kho ổn định.
                </div>
                <template v-else>
                  <div class="list-group list-group-flush mb-3">
                    <div
                      v-for="book in data.low_stock_books"
                      :key="book.book_id"
                      class="list-group-item px-0 py-2 d-flex justify-content-between align-items-center gap-2"
                    >
                      <div class="overflow-hidden">
                        <div class="fw-semibold text-dark text-truncate" :title="book.title">
                          {{ book.title }}
                        </div>
                        <div class="small text-secondary">{{ formatCurrency(book.price) }}</div>
                      </div>
                      <span
                        class="badge rounded-pill text-nowrap"
                        :class="book.stock_quantity === 0 ? 'text-bg-danger' : 'text-bg-warning'"
                      >
                        {{ book.stock_quantity === 0 ? 'Hết hàng' : `Còn ${book.stock_quantity}` }}
                      </span>
                    </div>
                  </div>
                  <div class="text-end">
                    <RouterLink to="/admin/inventory" class="btn btn-sm btn-outline-primary">
                      Kiểm tra tồn kho <i class="bi bi-arrow-right-short"></i>
                    </RouterLink>
                  </div>
                </template>
              </template>

              <!-- Tab Phiếu nhập kho đã chi -->
              <template v-else>
                <div v-if="!data.recent_imports?.length" class="text-center text-secondary py-4 small">
                  Chưa có dữ liệu trong khoảng này
                </div>
                <template v-else>
                  <div class="list-group list-group-flush mb-3">
                    <div
                      v-for="receipt in data.recent_imports"
                      :key="receipt.receipt_id"
                      class="list-group-item px-0 py-2 d-flex justify-content-between align-items-start gap-2"
                    >
                      <div class="overflow-hidden">
                        <div class="fw-semibold text-dark font-monospace small">{{ receipt.receipt_code }}</div>
                        <div class="small text-secondary text-truncate" :title="receipt.supplier_name">
                          {{ receipt.supplier_name }} · {{ formatUserDate(receipt.completed_at) }}
                        </div>
                      </div>
                      <span class="fw-semibold text-danger small text-nowrap">
                        -{{ formatCurrency(receipt.total_cost) }}
                      </span>
                    </div>
                  </div>
                  <div class="text-end">
                    <RouterLink to="/admin/stock-receipts" class="btn btn-sm btn-outline-primary">
                      Xem tất cả phiếu kho <i class="bi bi-arrow-right-short"></i>
                    </RouterLink>
                  </div>
                </template>
              </template>
            </div>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import StatCard from '@/components/admin/StatCard.vue'
import { dashboardService } from '@/services/adminService'
import { formatUserDate } from '@/utils/adminUsers'
import { useRealtimeSync } from '@/composables/useRealtimeSync'

Chart.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip
)

const rangeOptions = [
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'year', label: 'Năm nay' },
]

const STATUS_META = [
  { key: 'processing', label: 'Chờ xác nhận', color: '#f59e0b', badge: 'text-bg-warning' },
  { key: 'confirmed', label: 'Đã xác nhận', color: '#0ea5e9', badge: 'text-bg-info' },
  { key: 'shipping', label: 'Đang giao', color: '#6366f1', badge: 'text-bg-primary' },
  { key: 'delivered', label: 'Đã giao', color: '#10b981', badge: 'text-bg-success' },
  { key: 'cancelled', label: 'Đã hủy', color: '#ef4444', badge: 'text-bg-danger' },
]

const filter = reactive({
  range: '7d',
  year: null,
  from: null,
  to: null,
})
const showCustomRange = ref(false)
const customRangeForm = reactive({
  from: '',
  to: '',
})
const customRangeError = ref('')
const chartMode = ref('finance')
const sideTab = ref('top_books')
const loading = ref(true)
const error = ref('')
const data = ref(null)

const revenueCanvas = ref(null)
const statusCanvas = ref(null)
let revenueChart = null
let statusChart = null
let activeController = null
let latestRequestId = 0

function isQuickRangeActive(rangeValue) {
  return filter.year === null && !filter.from && !filter.to && filter.range === rangeValue
}

const isCustomRangeActive = computed(() => Boolean(filter.from && filter.to))

function buildQueryParams() {
  if (filter.from && filter.to) {
    return { from: filter.from, to: filter.to }
  }
  if (filter.year !== null) {
    return { range: 'year', year: filter.year }
  }
  return { range: filter.range || '7d' }
}

const currentDate = computed(() =>
  new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
)

function formatIsoToDisplay(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return ''
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

const periodSubtitle = computed(() => {
  if (filter.from && filter.to) {
    return `Dữ liệu từ ${formatIsoToDisplay(filter.from)} đến ${formatIsoToDisplay(filter.to)}`
  }
  if (filter.year !== null) {
    return `Dữ liệu năm ${filter.year}`
  }
  if (filter.range === '7d') return 'Dữ liệu 7 ngày gần nhất'
  if (filter.range === '30d') return 'Dữ liệu 30 ngày gần nhất'
  if (filter.range === 'month') return 'Dữ liệu tháng này'
  if (filter.range === 'year') return 'Dữ liệu năm nay'
  return 'Dữ liệu 7 ngày gần nhất'
})

const currentRangeLabel = computed(() => {
  if (filter.from && filter.to) {
    return `từ ${formatIsoToDisplay(filter.from)} đến ${formatIsoToDisplay(filter.to)}`
  }
  if (filter.year !== null) {
    return `năm ${filter.year}`
  }
  return rangeOptions.find((item) => item.value === filter.range)?.label || '7 ngày'
})

const hasMainChartData = computed(() => {
  const series = data.value?.revenue_series || []
  if (!series.length) return false
  if (chartMode.value === 'finance') {
    return series.some((item) => Number(item.revenue || 0) > 0 || Number(item.import_cost || 0) > 0)
  }
  return series.some((item) => Number(item.order_count || 0) > 0)
})

const lowAndOutCount = computed(
  () => (data.value?.kpis?.low_stock_count || 0) + (data.value?.kpis?.out_of_stock_count || 0)
)

const customerSubtitle = computed(() => {
  const total = formatNumber(data.value?.kpis?.total_customers_count || 0)
  const staff = data.value?.kpis?.active_staff_count
  return staff !== null && staff !== undefined
    ? `Tổng ${total} KH · ${staff} nhân sự`
    : `Tổng ${total} khách hàng`
})

const statusLegendItems = computed(() => {
  const breakdown = data.value?.order_status_breakdown || {}
  return STATUS_META.map((item) => ({
    ...item,
    count: breakdown[item.key] || 0,
  }))
})

const totalStatusOrders = computed(() =>
  statusLegendItems.value.reduce((sum, item) => sum + item.count, 0)
)

const currencyFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
})

const numberFormatter = new Intl.NumberFormat('vi-VN')

function formatCurrency(val) {
  return currencyFormatter.format(Number(val || 0))
}

function formatSignedCurrency(val) {
  const num = Number(val || 0)
  if (num > 0) return `+${currencyFormatter.format(num)}`
  return currencyFormatter.format(num)
}

function formatNumber(val) {
  return numberFormatter.format(Number(val || 0))
}

function orderStatusLabel(status) {
  return STATUS_META.find((s) => s.key === status)?.label || status
}

function orderStatusBadge(status) {
  return STATUS_META.find((s) => s.key === status)?.badge || 'text-bg-secondary'
}

function destroyCharts() {
  if (revenueChart) {
    revenueChart.destroy()
    revenueChart = null
  }
  if (statusChart) {
    statusChart.destroy()
    statusChart = null
  }
}

function formatAxisLabel(item, granularity) {
  if (item?.date_key && typeof item.date_key === 'string') {
    const [y, m, d] = item.date_key.split('-')
    if (y && m && d) {
      if (granularity === 'month') return `${m}/${y}`
      return `${d}/${m}`
    }
  }
  return item?.label || ''
}

function renderMainChart() {
  if (revenueChart) {
    revenueChart.destroy()
    revenueChart = null
  }
  if (!data.value || !hasMainChartData.value || !revenueCanvas.value) return

  const series = data.value.revenue_series || []
  const granularity = data.value.granularity || 'day'
  const labels = series.map((item) => formatAxisLabel(item, granularity))

  if (chartMode.value === 'finance') {
    revenueChart = new Chart(revenueCanvas.value, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Doanh thu (VNĐ)',
            data: series.map((item) => item.revenue),
            backgroundColor: 'rgba(37, 99, 235, 0.85)',
            hoverBackgroundColor: '#1d4ed8',
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 28,
          },
          {
            label: 'Chi nhập kho (VNĐ)',
            data: series.map((item) => item.import_cost),
            backgroundColor: 'rgba(249, 115, 22, 0.82)',
            hoverBackgroundColor: '#ea580c',
            borderRadius: 6,
            borderSkipped: false,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { usePointStyle: true, pointStyle: 'rectRounded', padding: 16 },
          },
          tooltip: {
            callbacks: {
              label(ctx) {
                return ` ${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`
              },
              footer(items) {
                const rev = items.find((i) => i.datasetIndex === 0)?.parsed.y || 0
                const imp = items.find((i) => i.datasetIndex === 1)?.parsed.y || 0
                return `Chênh lệch Thu – Chi: ${formatSignedCurrency(rev - imp)}`
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: 'rgba(148, 163, 184, 0.22)' },
            ticks: {
              callback(val) {
                if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}tr`
                if (val >= 1_000) return `${Math.round(val / 1_000)}k`
                return val
              },
            },
          },
        },
      },
    })
    return
  }

  revenueChart = new Chart(revenueCanvas.value, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Số đơn hàng',
          data: series.map((item) => item.order_count),
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.14)',
          fill: true,
          cubicInterpolationMode: 'monotone',
          tension: 0.25,
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointHoverRadius: 6,
          pointBackgroundColor: '#ffffff',
          pointBorderColor: '#10b981',
          pointBorderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 16 },
        },
        tooltip: {
          callbacks: {
            label(ctx) {
              return ` ${ctx.dataset.label}: ${ctx.parsed.y} đơn`
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
        },
        y: {
          beginAtZero: true,
          suggestedMax: 5,
          border: { display: false },
          grid: { color: 'rgba(148, 163, 184, 0.22)' },
          ticks: { precision: 0 },
        },
      },
    },
  })
}

function renderCharts() {
  destroyCharts()
  if (!data.value) return

  renderMainChart()

  if (statusCanvas.value && totalStatusOrders.value > 0) {
    statusChart = new Chart(statusCanvas.value, {
      type: 'doughnut',
      data: {
        labels: statusLegendItems.value.map((item) => item.label),
        datasets: [
          {
            data: statusLegendItems.value.map((item) => item.count),
            backgroundColor: statusLegendItems.value.map((item) => item.color),
            borderWidth: 2,
            borderColor: '#ffffff',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: { display: false },
        },
      },
    })
  }
}

async function loadDashboard({ silent = false } = {}) {
  const reqId = ++latestRequestId
  activeController?.abort()
  const controller = new AbortController()
  activeController = controller

  if (!silent) {
    loading.value = true
    error.value = ''
  }
  try {
    const result = await dashboardService.getOverview(buildQueryParams(), controller.signal)
    if (reqId !== latestRequestId || controller.signal.aborted) return
    data.value = result
    error.value = ''
    await nextTick()
    if (reqId !== latestRequestId) return
    renderCharts()
  } catch (cause) {
    if (reqId === latestRequestId && !controller.signal.aborted && !silent) {
      error.value = cause.response?.data?.message || 'Không thể tải dữ liệu tổng quan.'
    }
  } finally {
    if (reqId === latestRequestId && !controller.signal.aborted) {
      loading.value = false
    }
  }
}

useRealtimeSync(['admin.orders.updated', 'admin.inventory.updated'], () => loadDashboard({ silent: true }))

function selectQuickRange(range) {
  showCustomRange.value = false
  customRangeError.value = ''
  if (isQuickRangeActive(range)) return
  filter.range = range
  filter.year = null
  filter.from = null
  filter.to = null
  loadDashboard()
}

function toggleCustomRangePanel() {
  showCustomRange.value = !showCustomRange.value
  customRangeError.value = ''
  if (showCustomRange.value) {
    customRangeForm.from = filter.from || data.value?.period?.from || ''
    customRangeForm.to = filter.to || data.value?.period?.to || ''
  }
}

function validateCustomRangeInput() {
  customRangeError.value = ''
  const from = customRangeForm.from?.trim()
  const to = customRangeForm.to?.trim()
  if (!from || !to) return true
  if (from > to) {
    customRangeError.value = 'Ngày bắt đầu không được lớn hơn ngày kết thúc.'
    return false
  }
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const maxAllowed = Date.UTC(fy + 5, fm - 1, fd)
  const toUtc = Date.UTC(ty, tm - 1, td)
  if (toUtc > maxAllowed) {
    customRangeError.value = 'Khoảng thời gian lọc tối đa là 5 năm.'
    return false
  }
  return true
}

function applyCustomRange() {
  const from = customRangeForm.from?.trim()
  const to = customRangeForm.to?.trim()
  if (!from || !to) {
    customRangeError.value = 'Vui lòng chọn đầy đủ cả Từ ngày và Đến ngày.'
    return
  }
  if (!validateCustomRangeInput()) return
  selectCustomRange(from, to)
}

function selectCustomRange(from, to) {
  if (!from || !to) return
  filter.range = null
  filter.year = null
  filter.from = from
  filter.to = to
  loadDashboard()
}

function switchChartMode(mode) {
  if (chartMode.value === mode) return
  chartMode.value = mode
  nextTick(renderMainChart)
}

onMounted(() => {
  loadDashboard()
})
onBeforeUnmount(() => {
  activeController?.abort()
  destroyCharts()
})
</script>
