<template>
  <div class="container-fluid py-4">
    <h2 class="fw-bold">Hạng thành viên</h2>
    <p class="text-muted">
      Xét theo tiền hàng thực trả của các đơn đã giao và đã thanh toán, tích lũy toàn bộ lịch sử.
    </p>
    <div v-if="error" class="alert alert-danger" role="alert">
      {{ error }}
      <button class="btn btn-sm btn-outline-danger ms-2" :disabled="loading" @click="load">
        Tải lại
      </button>
    </div>
    <div v-if="notice" class="alert alert-success" role="status">{{ notice }}</div>
    <div v-if="loading" class="py-5 text-center">Đang tải cấu hình hạng…</div>
    <form v-else-if="tiers.length" novalidate @submit.prevent="review">
      <div class="row g-3">
        <div v-for="tier in tiers" :key="tier.tier_id" class="col-md-4">
          <div class="card tier-card shadow-sm h-100 overflow-hidden" :class="tierTheme(tier).cardClass">
            <div class="tier-header px-4 py-3 d-flex align-items-center justify-content-between">
              <div class="d-flex align-items-center gap-3">
                <span class="tier-icon-wrap d-inline-flex align-items-center justify-content-center rounded-circle">
                  <i :class="['bi', tierTheme(tier).icon, 'fs-4']" aria-hidden="true"></i>
                </span>
                <div>
                  <h5 class="fw-bold mb-0">{{ tier.tier_name }}</h5>
                  <span class="small opacity-75">Cấp {{ tier.level }}</span>
                </div>
              </div>
              <span class="tier-level-badge badge rounded-pill px-3 py-2 fw-semibold">
                {{ tierTheme(tier).tag }}
              </span>
            </div>

            <div class="card-body p-4 d-flex flex-column justify-content-between">
              <div>
                <label :for="`tier-${tier.tier_code}`" class="form-label small fw-semibold text-secondary">
                  Chi tiêu từ (đ)
                </label>
                <div class="input-group">
                  <input
                    :id="`tier-${tier.tier_code}`"
                    v-model="tier.min_spend"
                    type="number"
                    min="0"
                    max="999999999999"
                    step="1"
                    required
                    class="form-control fw-semibold"
                    :class="{ 'is-invalid': errors[tier.tier_code] }"
                    :disabled="saving || tier.level === 1"
                    :aria-invalid="!!errors[tier.tier_code]"
                    :aria-describedby="`tier-${tier.tier_code}-error`"
                    @input="clearError(tier.tier_code)"
                  />
                  <span class="input-group-text bg-white text-secondary small fw-semibold">đ</span>
                  <div :id="`tier-${tier.tier_code}-error`" class="invalid-feedback">
                    {{ errors[tier.tier_code] }}
                  </div>
                </div>
                <div v-if="tier.level === 1" class="form-text mt-2">
                  Hạng mặc định cho mọi tài khoản, luôn bắt đầu từ 0đ.
                </div>
                <div v-else-if="!errors[tier.tier_code]" class="form-text mt-2">
                  Tương đương: <strong>{{ formatVnd(tier.min_spend) }}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="alert alert-info mt-4 d-flex align-items-center gap-2">
        <i class="bi bi-info-circle-fill flex-shrink-0" aria-hidden="true"></i>
        <span>
          Thay đổi ngưỡng sẽ tính lại hạng của khách hàng, có thể làm tăng hoặc giảm hạng. Giá và ưu
          đãi của các đơn đã đặt được giữ nguyên.
        </span>
      </div>

      <button class="btn btn-primary px-4 py-2 fw-semibold" :disabled="saving">
        <span v-if="saving" class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        {{ saving ? 'Đang lưu…' : 'Lưu ngưỡng hạng' }}
      </button>
    </form>

    <div v-if="confirming" class="modal-backdrop show" style="opacity: 0.5"></div>
    <div
      v-if="confirming"
      class="modal d-block"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tier-confirm-title"
      tabindex="-1"
      @keydown.esc="closeConfirm"
    >
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h5 id="tier-confirm-title" class="modal-title">Xác nhận thay đổi hạng</h5>
            <button
              class="btn-close"
              aria-label="Đóng"
              :disabled="saving"
              @click="closeConfirm"
            ></button>
          </div>
          <div class="modal-body">
            Ngưỡng mới:
            <div v-for="tier in tiers" :key="tier.tier_id">
              {{ tier.tier_name }}: từ {{ Number(tier.min_spend).toLocaleString('vi-VN') }}đ
            </div>
            <p class="mt-3 mb-0">Hạng khách hàng sẽ được tính lại theo các ngưỡng này.</p>
          </div>
          <div class="modal-footer">
            <button class="btn btn-light" :disabled="saving" @click="closeConfirm">Hủy</button>
            <button class="btn btn-primary" :disabled="saving" @click="save">
              {{ saving ? 'Đang lưu…' : 'Xác nhận lưu' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, nextTick } from 'vue'
import { membershipService } from '@/services/membershipService'

const tiers = ref([]),
  loading = ref(true),
  saving = ref(false),
  error = ref(''),
  notice = ref(''),
  confirming = ref(false)
const errors = reactive({})

function tierTheme(tier) {
  const code = String(tier?.tier_code || '').toLowerCase()
  const name = String(tier?.tier_name || '').toLowerCase()
  if (code === 'diamond' || name.includes('kim cương') || Number(tier?.level) >= 3) {
    return { cardClass: 'tier-diamond', icon: 'bi-gem', tag: 'Cao cấp' }
  }
  if (code === 'gold' || name.includes('vàng') || Number(tier?.level) === 2) {
    return { cardClass: 'tier-gold', icon: 'bi-trophy-fill', tag: 'Thân thiết' }
  }
  return { cardClass: 'tier-silver', icon: 'bi-award-fill', tag: 'Mặc định' }
}

function formatVnd(val) {
  const num = Number(val)
  return Number.isFinite(num) && num >= 0 ? `${num.toLocaleString('vi-VN')} đ` : '—'
}

function clearError(code) {
  delete errors[code]
  notice.value = ''
}
function closeConfirm() {
  if (!saving.value) confirming.value = false
}
async function load() {
  loading.value = true
  error.value = ''
  try {
    tiers.value = (await membershipService.list()).tiers
  } catch (e) {
    error.value = e.response?.data?.message || 'Không tải được cấu hình. Vui lòng thử lại.'
  } finally {
    loading.value = false
  }
}
async function review() {
  error.value = ''
  notice.value = ''
  Object.keys(errors).forEach((key) => delete errors[key])
  tiers.value.forEach((tier, index) => {
    if (!/^\d+$/.test(String(tier.min_spend)) || Number(tier.min_spend) > 999999999999)
      errors[tier.tier_code] = 'Nhập số nguyên từ 0 đến 999.999.999.999đ.'
    else if (index && Number(tier.min_spend) <= Number(tiers.value[index - 1].min_spend))
      errors[tier.tier_code] = 'Ngưỡng phải lớn hơn hạng liền trước.'
  })
  if (Object.keys(errors).length) {
    await nextTick()
    document.querySelector('.is-invalid')?.focus()
    return
  }
  confirming.value = true
}
async function save() {
  saving.value = true
  try {
    const result = await membershipService.save(
      tiers.value.map((t) => ({ tier_id: t.tier_id, min_spend: t.min_spend })),
    )
    tiers.value = result.tiers
    notice.value = result.message
  } catch (e) {
    Object.assign(errors, e.response?.data?.fieldErrors || {})
    error.value = e.response?.data?.message || 'Không lưu được cấu hình. Vui lòng thử lại.'
  } finally {
    saving.value = false
    confirming.value = false
  }
}
onMounted(load)
</script>

<style scoped>
.tier-card {
  border-radius: 16px;
  border: 1px solid transparent;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.tier-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08) !important;
}

.tier-icon-wrap {
  width: 46px;
  height: 46px;
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
  flex-shrink: 0;
}

.tier-level-badge {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
  font-size: 11px;
}

/* Hạng Bạc */
.tier-silver {
  border-color: #cbd5e1;
  background: linear-gradient(180deg, #f8fafc 0%, #ffffff 55%);
}
.tier-silver .tier-header {
  background: linear-gradient(135deg, #475569 0%, #64748b 55%, #94a3b8 100%);
  color: #ffffff;
}

/* Hạng Vàng */
.tier-gold {
  border-color: #fde68a;
  background: linear-gradient(180deg, #fffbeb 0%, #ffffff 55%);
}
.tier-gold .tier-header {
  background: linear-gradient(135deg, #b45309 0%, #d97706 55%, #f59e0b 100%);
  color: #ffffff;
}

/* Hạng Kim Cương */
.tier-diamond {
  border-color: #bae6fd;
  background: linear-gradient(180deg, #f0f9ff 0%, #ffffff 55%);
}
.tier-diamond .tier-header {
  background: linear-gradient(135deg, #0369a1 0%, #0284c7 55%, #38bdf8 100%);
  color: #ffffff;
}
</style>
