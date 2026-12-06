<template>
  <main class="container py-5" style="max-width: 720px">
    <div class="card border-0 shadow-sm p-4 p-md-5" aria-live="polite">
      <div v-if="!error" class="text-center text-success mb-4">
        <div
          class="d-inline-flex align-items-center justify-content-center rounded-circle bg-success-subtle p-3 mb-3"
          aria-hidden="true"
        >
          <i class="bi bi-check-lg fs-1 lh-1"></i>
        </div>
        <h1 class="h4 fw-bold mb-0">Đặt hàng thành công!</h1>
      </div>
      <h1 v-else class="h4 fw-bold">Không tìm thấy thông tin đơn hàng</h1>

      <p v-if="!error" class="text-secondary">
        Đơn hàng của bạn đã được tiếp nhận và đang chờ xác nhận. Vui lòng thanh toán khi nhận hàng
        và theo dõi tiến trình trong Đơn hàng của tôi.
      </p>

      <div v-if="error" class="alert alert-warning" role="alert">{{ error }}</div>

      <div v-if="loading && !order" class="spinner-border text-danger my-2" role="status">
        <span class="visually-hidden">Đang tải thông tin đơn hàng</span>
      </div>

      <dl v-if="order" class="row small">
        <dt class="col-5">Đơn hàng</dt>
        <dd class="col-7">{{ order.order_code }}</dd>
        <dt class="col-5">Số tiền</dt>
        <dd class="col-7 fw-bold">{{ Number(order.total_amount).toLocaleString('vi-VN') }}đ</dd>
        <dt class="col-5">Phương thức</dt>
        <dd class="col-7">Thanh toán khi nhận hàng (COD)</dd>
        <dt class="col-5">Thời gian đặt</dt>
        <dd class="col-7">
          {{
            order.order_date
              ? new Date(order.order_date).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
              : '—'
          }}
        </dd>
      </dl>

      <div class="row g-3 mt-2">
        <div class="col-12 col-sm-6">
          <RouterLink
            to="/books"
            class="btn btn-outline-primary w-100 d-flex align-items-center justify-content-center gap-2 py-2 rounded-3 fw-semibold"
          >
            <i class="bi bi-cart3" aria-hidden="true"></i>
            Tiếp tục mua sắm
          </RouterLink>
        </div>
        <div class="col-12 col-sm-6">
          <RouterLink
            :to="order ? { path: '/orders', query: { placed: order.order_code } } : '/orders'"
            class="btn btn-primary w-100 d-flex align-items-center justify-content-center gap-2 py-2 rounded-3 fw-semibold"
          >
            <i class="bi bi-receipt" aria-hidden="true"></i>
            Đơn hàng của tôi
          </RouterLink>
        </div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { orderService } from '@/services/orderService'

const route = useRoute()
const order = ref(null)
const loading = ref(false)
const error = ref('')

async function loadOrder() {
  const code = String(route.query.code || '').trim()
  if (!code) {
    error.value = 'Không tìm thấy mã đơn hàng. Vui lòng mở Đơn hàng của tôi để kiểm tra.'
    return
  }
  loading.value = true
  try {
    const res = await orderService.getMyOrderDetail(code)
    order.value = res.order || null
    if (!order.value) {
      error.value = 'Không tìm thấy thông tin đơn hàng.'
    }
  } catch (err) {
    error.value =
      err.response?.data?.message ||
      'Không tải được thông tin đơn hàng. Vui lòng mở Đơn hàng của tôi để kiểm tra.'
  } finally {
    loading.value = false
  }
}

onMounted(loadOrder)
</script>
