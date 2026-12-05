<template>
  <div class="container py-5 d-flex justify-content-center align-items-center" style="min-height: 80vh;">
    <div class="card shadow-lg border-0 w-100 overflow-hidden" style="max-width: 900px;">
      <div class="row g-0">
        
        <!-- CỘT TRÁI: Hình ảnh và Quyền lợi -->
        <div class="col-md-5 d-none d-md-flex flex-column border-end">
          <div class="p-0 flex-grow-1 position-relative overflow-hidden">
            <img src="../../assets/images/banners/banner6.jpg" alt="Shopping" class="w-100 h-100 position-absolute top-0 start-0" style="object-fit: cover;">
          </div>
          <div class="p-4 bg-white z-1 shadow-sm">
            <h6 class="fw-bold mb-3 text-uppercase">Quyền lợi thành viên</h6>
            <ul class="list-unstyled text-muted small" style="line-height: 1.6;">
              <li class="mb-2 d-flex align-items-start">
                <i class="bi bi-check-circle-fill text-info me-2 mt-1"></i>
                <span>Mua hàng cực dễ dàng, nhanh chóng</span>
              </li>
              <li class="mb-2 d-flex align-items-start">
                <i class="bi bi-check-circle-fill text-info me-2 mt-1"></i>
                <span>Theo dõi chi tiết đơn hàng, địa chỉ thanh toán dễ dàng</span>
              </li>
              <li class="mb-2 d-flex align-items-start">
                <i class="bi bi-check-circle-fill text-info me-2 mt-1"></i>
                <span>Nhận nhiều chương trình ưu đãi hấp dẫn từ chúng tôi</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- CỘT PHẢI: Form Đăng nhập / Đăng ký / Quên mật khẩu -->
        <div class="col-md-7 d-flex flex-column bg-white">
          
          <!-- Nav Tabs Bootstrap -->
          <ul class="nav nav-tabs nav-justified border-bottom-0 shadow-sm" role="tablist">
            <li class="nav-item" role="presentation">
              <button 
                class="nav-link py-3 fw-bold rounded-0 border-0 border-bottom"
                :class="activeTab === 'login' && !forgotMode ? 'active text-info border-info border-3' : 'text-secondary border-transparent'"
                @click="switchTab('login')"
                type="button"
                style="transition: all 0.2s;"
              >
                Đăng nhập
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button 
                class="nav-link py-3 fw-bold rounded-0 border-0 border-bottom"
                :class="activeTab === 'register' && !forgotMode ? 'active text-info border-info border-3' : 'text-secondary border-transparent'"
                @click="switchTab('register')"
                type="button"
                style="transition: all 0.2s;"
              >
                Đăng ký
              </button>
            </li>
          </ul>

          <div class="p-4 p-md-5 flex-grow-1 d-flex flex-column justify-content-center">
            
            <div v-if="successMessage" class="alert alert-success p-2 mb-3 text-center small" role="status">
              <i class="bi bi-check-circle-fill me-1"></i> {{ successMessage }}
            </div>

            <div v-if="errorMessage" class="alert alert-danger p-2 mb-3 text-center small" role="alert">
              <i class="bi bi-exclamation-triangle-fill me-1"></i> {{ errorMessage }}
            </div>

            <!-- LUỒNG QUÊN MẬT KHẨU 3 BƯỚC -->
            <div v-if="forgotMode">
              <div class="d-flex align-items-center justify-content-between mb-3">
                <button
                  type="button"
                  class="btn btn-link p-0 text-decoration-none text-secondary small fw-semibold"
                  :disabled="isLoading"
                  @click="exitForgotPassword"
                >
                  ← Quay lại đăng nhập
                </button>
                <span class="badge rounded-pill bg-info-subtle text-info-emphasis">
                  Bước {{ forgotStep }} / 3
                </span>
              </div>

              <!-- Bước 1: Nhập Email nhận mã OTP -->
              <form v-if="forgotStep === 1" @submit.prevent="handleRequestOtp">
                <h5 class="fw-bold text-dark mb-1">Quên mật khẩu</h5>
                <p class="text-muted small mb-4">
                  Nhập địa chỉ email đã đăng ký tài khoản để nhận mã xác thực OTP gồm 6 chữ số.
                </p>

                <div class="mb-4">
                  <label for="forgot-email-input" class="form-label fw-bold text-uppercase text-secondary small">
                    Email <span class="text-danger">*</span>
                  </label>
                  <input
                    id="forgot-email-input"
                    v-model.trim="forgotEmail"
                    type="email"
                    class="form-control"
                    placeholder="Nhập Địa chỉ Email"
                    autocomplete="email"
                    required
                  />
                </div>

                <button
                  type="submit"
                  class="btn btn-info text-white w-100 fw-bold py-2 mb-2"
                  :disabled="isLoading || resendCountdown > 0"
                >
                  <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  <template v-if="isLoading">ĐANG GỬI MÃ...</template>
                  <template v-else-if="resendCountdown > 0">Gửi lại mã sau {{ resendCountdown }}s</template>
                  <template v-else>Gửi mã OTP</template>
                </button>

                <div v-if="resendCountdown > 0 && forgotEmail" class="text-center mt-2">
                  <button
                    type="button"
                    class="btn btn-link btn-sm p-0 text-info text-decoration-none"
                    @click="goToOtpStepWithExistingCode"
                  >
                    Đã nhận được mã trong email? Nhập mã OTP ngay
                  </button>
                </div>
              </form>

              <!-- Bước 2: Nhập 6 ô số OTP -->
              <form v-else-if="forgotStep === 2" @submit.prevent="handleVerifyOtp">
                <h5 class="fw-bold text-dark mb-1">Nhập mã xác thực OTP</h5>
                <p class="text-muted small mb-3">
                  Mã OTP 6 chữ số đã được gửi tới <strong class="text-dark">{{ forgotEmail }}</strong> (hiệu lực 5 phút).
                </p>

                <div class="d-flex justify-content-center gap-2 mb-3" role="group" aria-label="Nhập mã OTP 6 chữ số">
                  <input
                    v-for="(_, idx) in 6"
                    :key="idx"
                    :ref="(el) => setOtpInputRef(el, idx)"
                    :value="otpDigits[idx]"
                    type="text"
                    inputmode="numeric"
                    pattern="[0-9]*"
                    maxlength="1"
                    :autocomplete="idx === 0 ? 'one-time-code' : 'off'"
                    :aria-label="`Chữ số OTP thứ ${idx + 1}`"
                    class="form-control text-center fw-bold fs-4 otp-digit-input"
                    :disabled="isLoading || remainingAttempts <= 0"
                    @input="onOtpDigitInput($event, idx)"
                    @keydown="onOtpKeydown($event, idx)"
                    @paste="onOtpPaste($event)"
                    @focus="$event.target.select()"
                  />
                </div>

                <div class="d-flex align-items-center justify-content-between small mb-4">
                  <span :class="remainingAttempts <= 2 ? 'text-danger fw-semibold' : 'text-secondary'">
                    Số lần thử còn lại: {{ remainingAttempts }}/5
                  </span>

                  <span v-if="resendCountdown > 0" class="text-muted">
                    Gửi lại mã sau <strong>{{ resendCountdown }}s</strong>
                  </span>
                  <button
                    v-else
                    type="button"
                    class="btn btn-link btn-sm p-0 text-info fw-semibold text-decoration-none"
                    :disabled="isLoading"
                    @click="handleResendOtp"
                  >
                    Gửi lại mã OTP
                  </button>
                </div>

                <button
                  type="submit"
                  class="btn btn-info text-white w-100 fw-bold py-2 mb-2"
                  :disabled="isLoading || joinedOtp.length !== 6 || remainingAttempts <= 0"
                >
                  <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  {{ isLoading ? 'ĐANG KIỂM TRA...' : 'XÁC NHẬN MÃ OTP' }}
                </button>

                <div class="text-center mt-2">
                  <button
                    type="button"
                    class="btn btn-link btn-sm p-0 text-secondary text-decoration-none"
                    :disabled="isLoading"
                    @click="changeForgotEmail"
                  >
                    Đổi địa chỉ email khác
                  </button>
                </div>
              </form>

              <!-- Bước 3: Đặt mật khẩu mới -->
              <form v-else @submit.prevent="handleResetPassword">
                <h5 class="fw-bold text-dark mb-1">Đặt mật khẩu mới</h5>
                <p class="text-muted small mb-4">
                  Thiết lập mật khẩu mới cho tài khoản <strong class="text-dark">{{ forgotEmail }}</strong>.
                </p>

                <div class="mb-3">
                  <label for="reset-new-password" class="form-label fw-bold text-uppercase text-secondary small">
                    Mật khẩu mới <span class="text-danger">*</span>
                  </label>
                  <div class="input-group">
                    <input
                      id="reset-new-password"
                      v-model="resetForm.newPassword"
                      :type="showResetPassword.new ? 'text' : 'password'"
                      class="form-control border-end-0"
                      placeholder="Nhập mật khẩu mới (8–64 ký tự)"
                      minlength="8"
                      maxlength="64"
                      autocomplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      class="btn bg-white border border-start-0 text-secondary px-3"
                      :title="showResetPassword.new ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                      :aria-label="showResetPassword.new ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'"
                      :aria-pressed="showResetPassword.new"
                      @click="showResetPassword.new = !showResetPassword.new"
                    >
                      <i class="bi" :class="showResetPassword.new ? 'bi-eye-slash' : 'bi-eye'"></i>
                    </button>
                  </div>
                </div>

                <div class="mb-4">
                  <label for="reset-confirm-password" class="form-label fw-bold text-uppercase text-secondary small">
                    Nhập lại mật khẩu mới <span class="text-danger">*</span>
                  </label>
                  <div class="input-group">
                    <input
                      id="reset-confirm-password"
                      v-model="resetForm.confirmPassword"
                      :type="showResetPassword.confirm ? 'text' : 'password'"
                      class="form-control border-end-0"
                      placeholder="Nhập lại mật khẩu mới"
                      minlength="8"
                      maxlength="64"
                      autocomplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      class="btn bg-white border border-start-0 text-secondary px-3"
                      :title="showResetPassword.confirm ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                      :aria-label="showResetPassword.confirm ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'"
                      :aria-pressed="showResetPassword.confirm"
                      @click="showResetPassword.confirm = !showResetPassword.confirm"
                    >
                      <i class="bi" :class="showResetPassword.confirm ? 'bi-eye-slash' : 'bi-eye'"></i>
                    </button>
                  </div>
                </div>

                <button type="submit" class="btn btn-info text-white w-100 fw-bold py-2" :disabled="isLoading">
                  <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  {{ isLoading ? 'ĐANG CẬP NHẬT...' : 'ĐẶT LẠI MẬT KHẨU' }}
                </button>
              </form>
            </div>

            <!-- FORM ĐĂNG NHẬP -->
            <form v-else-if="activeTab === 'login'" @submit.prevent="handleLogin">
              <div class="mb-3">
                <label class="form-label fw-bold text-uppercase text-secondary small">Email <span class="text-danger">*</span></label>
                <input type="email" v-model="loginForm.email" class="form-control" placeholder="Nhập Địa chỉ Email" required />
              </div>
              <div class="mb-2">
                <label class="form-label fw-bold text-uppercase text-secondary small">Mật khẩu <span class="text-danger">*</span></label>
                <input type="password" v-model="loginForm.password" class="form-control" placeholder="Nhập Mật khẩu" required minlength="6" />
              </div>
              <div class="text-end mb-4">
                <button
                  type="button"
                  class="btn btn-link p-0 text-info text-decoration-none small"
                  @click="openForgotPassword"
                >
                  Quên mật khẩu?
                </button>
              </div>
              
              <button type="submit" class="btn btn-info text-white w-100 fw-bold py-2 mb-3" :disabled="isLoading">
                <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                {{ isLoading ? 'ĐANG XỬ LÝ...' : 'ĐĂNG NHẬP' }}
              </button>
              <p class="text-center text-muted small mx-auto" style="max-width: 90%;">
                BookStore cam kết bảo mật và sẽ không bao giờ đăng hay chia sẻ thông tin mà chưa có được sự đồng ý của bạn.
              </p>
            </form>

            <!-- FORM ĐĂNG KÝ -->
            <form v-else @submit.prevent="handleRegister">
              <div class="mb-3">
                <label class="form-label fw-bold text-uppercase text-secondary small">Họ và tên <span class="text-danger">*</span></label>
                <input type="text" v-model="registerForm.fullName" class="form-control" placeholder="Nhập Họ và tên" required />
              </div>
              <div class="mb-3">
                <label class="form-label fw-bold text-uppercase text-secondary small">Email <span class="text-danger">*</span></label>
                <input type="email" v-model="registerForm.email" class="form-control" placeholder="Nhập Địa chỉ Email" required />
              </div>
              <div class="mb-3">
                <label class="form-label fw-bold text-uppercase text-secondary small">Mật khẩu <span class="text-danger">*</span></label>
                <input type="password" v-model="registerForm.password" class="form-control" placeholder="Nhập Mật khẩu (8–64 ký tự)" required minlength="8" maxlength="64" />
              </div>
              <div class="mb-4">
                <label class="form-label fw-bold text-uppercase text-secondary small">Số điện thoại</label>
                <input type="text" v-model="registerForm.phone" class="form-control" placeholder="Nhập Số điện thoại (Tùy chọn)" />
              </div>
              
              <button type="submit" class="btn btn-info text-white w-100 fw-bold py-2 mb-3" :disabled="isLoading">
                <span v-if="isLoading" class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                {{ isLoading ? 'ĐANG XỬ LÝ...' : 'TẠO TÀI KHOẢN' }}
              </button>
            </form>

            <!-- ĐĂNG NHẬP BẰNG GOOGLE (Chỉ hiển thị ở Đăng nhập / Đăng ký) -->
            <template v-if="!forgotMode">
              <div class="position-relative text-center my-4">
                <hr class="text-muted">
                <span class="position-absolute top-50 start-50 translate-middle bg-white px-3 text-muted small border rounded-pill">
                  hoặc tiếp tục với
                </span>
              </div>

              <div class="d-flex flex-column align-items-center">
                <div v-if="googleClientId" ref="googleBtnRef" class="d-flex justify-content-center w-100"></div>
                <button
                  v-else
                  type="button"
                  class="btn btn-outline-secondary w-100 d-flex align-items-center justify-content-center"
                  disabled
                >
                  <i class="bi bi-google me-2"></i> Đăng nhập bằng Google (chưa cấu hình Client ID)
                </button>
                <small v-if="googleLoading" class="text-secondary mt-2">
                  <span class="spinner-border spinner-border-sm me-1" role="status"></span>Đang xác thực với Google…
                </small>
              </div>
            </template>

          </div>
        </div>

      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import authService from '@/services/authService'
import { useAuthStore } from '@/stores/authStore'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const activeTab = ref('login')

const isLoading = ref(false)
const googleLoading = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const googleBtnRef = ref(null)
const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
let gsiTimer = null

const loginForm = ref({ email: '', password: '' })
const registerForm = ref({ fullName: '', email: '', password: '', phone: '' })

// State luồng Quên mật khẩu (chỉ giữ trong bộ nhớ RAM, không lưu localStorage / sessionStorage)
const forgotMode = ref(false)
const forgotStep = ref(1)
const forgotEmail = ref('')
const otpDigits = ref(['', '', '', '', '', ''])
const otpInputRefs = []
const remainingAttempts = ref(5)
const resendCountdown = ref(0)
let countdownTimer = null

const resetForm = reactive({
  newPassword: '',
  confirmPassword: '',
})
const showResetPassword = reactive({
  new: false,
  confirm: false,
})

const joinedOtp = computed(() => otpDigits.value.join(''))

function setOtpInputRef(el, idx) {
  if (el) otpInputRefs[idx] = el
}

function focusOtpBox(idx) {
  nextTick(() => {
    otpInputRefs[idx]?.focus()
    otpInputRefs[idx]?.select?.()
  })
}

function clearCountdownTimer() {
  if (countdownTimer) {
    window.clearInterval(countdownTimer)
    countdownTimer = null
  }
}

function startResendCountdown(seconds) {
  clearCountdownTimer()
  const sec = Math.max(0, Math.ceil(Number(seconds) || 0))
  resendCountdown.value = sec
  if (sec <= 0) return
  countdownTimer = window.setInterval(() => {
    if (resendCountdown.value <= 1) {
      resendCountdown.value = 0
      clearCountdownTimer()
    } else {
      resendCountdown.value -= 1
    }
  }, 1000)
}

function resetForgotSensitiveState() {
  otpDigits.value = ['', '', '', '', '', '']
  resetForm.newPassword = ''
  resetForm.confirmPassword = ''
  showResetPassword.new = false
  showResetPassword.confirm = false
  remainingAttempts.value = 5
}

function openForgotPassword() {
  errorMessage.value = ''
  successMessage.value = ''
  resetForgotSensitiveState()
  forgotEmail.value = loginForm.value.email.trim()
  forgotStep.value = 1
  forgotMode.value = true
}

function exitForgotPassword() {
  clearCountdownTimer()
  resendCountdown.value = 0
  resetForgotSensitiveState()
  forgotMode.value = false
  forgotStep.value = 1
  errorMessage.value = ''
  nextTick(initGoogleButton)
}

function changeForgotEmail() {
  clearCountdownTimer()
  resendCountdown.value = 0
  resetForgotSensitiveState()
  errorMessage.value = ''
  successMessage.value = ''
  forgotStep.value = 1
}

function goToOtpStepWithExistingCode() {
  errorMessage.value = ''
  resetForgotSensitiveState()
  forgotStep.value = 2
  focusOtpBox(0)
}

function onOtpDigitInput(event, idx) {
  const raw = String(event.target.value || '')
  const digit = raw.replace(/\D/g, '').slice(-1)
  otpDigits.value[idx] = digit
  event.target.value = digit
  errorMessage.value = ''
  if (digit && idx < 5) {
    focusOtpBox(idx + 1)
  }
}

function onOtpKeydown(event, idx) {
  if (event.key === 'Backspace') {
    if (otpDigits.value[idx]) {
      otpDigits.value[idx] = ''
    } else if (idx > 0) {
      event.preventDefault()
      otpDigits.value[idx - 1] = ''
      focusOtpBox(idx - 1)
    }
  } else if (event.key === 'ArrowLeft' && idx > 0) {
    event.preventDefault()
    focusOtpBox(idx - 1)
  } else if (event.key === 'ArrowRight' && idx < 5) {
    event.preventDefault()
    focusOtpBox(idx + 1)
  }
}

function onOtpPaste(event) {
  const pasted = event.clipboardData?.getData('text') || ''
  const digits = pasted.replace(/\D/g, '').slice(0, 6)
  if (!digits) return
  event.preventDefault()
  errorMessage.value = ''
  const next = ['', '', '', '', '', '']
  for (let i = 0; i < digits.length; i++) {
    next[i] = digits[i]
  }
  otpDigits.value = next
  focusOtpBox(Math.min(digits.length, 5))
}

async function handleRequestOtp() {
  const email = forgotEmail.value.trim().toLowerCase()
  if (!email) return
  forgotEmail.value = email
  isLoading.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const res = await authService.requestPasswordOtp(email)
    resetForgotSensitiveState()
    startResendCountdown(res.retry_after ?? 60)
    forgotStep.value = 2
    focusOtpBox(0)
  } catch (error) {
    const retryAfter = error.response?.data?.retry_after
    if (retryAfter) {
      startResendCountdown(retryAfter)
    }
    errorMessage.value = error.response?.data?.message || 'Không thể gửi mã OTP, vui lòng thử lại.'
  } finally {
    isLoading.value = false
  }
}

async function handleResendOtp() {
  if (resendCountdown.value > 0 || isLoading.value) return
  isLoading.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const res = await authService.requestPasswordOtp(forgotEmail.value)
    resetForgotSensitiveState()
    startResendCountdown(res.retry_after ?? 60)
    successMessage.value = res.message || 'Đã gửi mã OTP mới đến email của bạn.'
    focusOtpBox(0)
  } catch (error) {
    const retryAfter = error.response?.data?.retry_after
    if (retryAfter) {
      startResendCountdown(retryAfter)
    }
    errorMessage.value = error.response?.data?.message || 'Không thể gửi lại mã OTP.'
  } finally {
    isLoading.value = false
  }
}

async function handleVerifyOtp() {
  if (joinedOtp.value.length !== 6 || isLoading.value) return
  isLoading.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const res = await authService.verifyPasswordOtp({
      email: forgotEmail.value,
      otp: joinedOtp.value,
    })
    if (res.remaining_attempts !== undefined) {
      remainingAttempts.value = res.remaining_attempts
    }
    forgotStep.value = 3
  } catch (error) {
    const rem = error.response?.data?.remaining_attempts
    if (rem !== undefined) {
      remainingAttempts.value = Number(rem)
    }
    errorMessage.value = error.response?.data?.message || 'Mã OTP không chính xác hoặc đã hết hạn.'
  } finally {
    isLoading.value = false
  }
}

async function handleResetPassword() {
  errorMessage.value = ''
  successMessage.value = ''
  if (resetForm.newPassword.length < 8 || resetForm.newPassword.length > 64) {
    errorMessage.value = 'Mật khẩu phải từ 8 đến 64 ký tự'
    return
  }
  if (resetForm.newPassword !== resetForm.confirmPassword) {
    errorMessage.value = 'Mật khẩu nhập lại không khớp'
    return
  }

  isLoading.value = true
  try {
    await authService.resetPasswordWithOtp({
      email: forgotEmail.value,
      otp: joinedOtp.value,
      new_password: resetForm.newPassword,
    })

    const completedEmail = forgotEmail.value
    clearCountdownTimer()
    resendCountdown.value = 0
    resetForgotSensitiveState()
    forgotMode.value = false
    forgotStep.value = 1
    activeTab.value = 'login'
    loginForm.value.email = completedEmail
    loginForm.value.password = ''
    successMessage.value = 'Đặt lại mật khẩu thành công, vui lòng đăng nhập'
    if (route.path !== '/login') {
      router.replace('/login')
    }
    nextTick(initGoogleButton)
  } catch (error) {
    const rem = error.response?.data?.remaining_attempts
    if (rem !== undefined) {
      remainingAttempts.value = Number(rem)
      forgotStep.value = 2
    }
    errorMessage.value = error.response?.data?.message || 'Không thể đặt lại mật khẩu, vui lòng thử lại.'
  } finally {
    isLoading.value = false
  }
}

// Xử lý phản hồi Google Identity Services
const handleGoogleCredential = async (response) => {
  if (!response?.credential || googleLoading.value) return
  try {
    googleLoading.value = true
    errorMessage.value = ''
    successMessage.value = ''
    const data = await authService.googleLogin(response.credential)
    authStore.setAuth(data.token, data.user)
    router.push(route.query.redirect || '/')
  } catch (error) {
    errorMessage.value = error.response?.data?.message || 'Đăng nhập bằng Google thất bại, vui lòng thử lại'
  } finally {
    googleLoading.value = false
  }
}

const initGoogleButton = () => {
  if (!googleClientId || !googleBtnRef.value) return
  if (window.google?.accounts?.id) {
    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: handleGoogleCredential,
    })
    googleBtnRef.value.innerHTML = ''
    window.google.accounts.id.renderButton(googleBtnRef.value, {
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width: 320,
      locale: 'vi',
    })
    return
  }

  let attempts = 0
  gsiTimer = window.setInterval(() => {
    attempts += 1
    if (window.google?.accounts?.id && googleBtnRef.value) {
      window.clearInterval(gsiTimer)
      gsiTimer = null
      initGoogleButton()
    } else if (attempts >= 25) {
      window.clearInterval(gsiTimer)
      gsiTimer = null
    }
  }, 200)
}

// Chuyển tab Đăng nhập / Đăng ký
const switchTab = (tab) => {
  if (forgotMode.value) {
    exitForgotPassword()
  }
  errorMessage.value = ''
  successMessage.value = ''
  if (tab === 'login') {
    activeTab.value = 'login'
    router.push('/login')
  } else {
    activeTab.value = 'register'
    router.push('/register')
  }
}

// Lắng nghe thay đổi route để cập nhật tab tương ứng
watch(() => route.path, (newPath) => {
  if (newPath.includes('/register')) {
    if (forgotMode.value) exitForgotPassword()
    activeTab.value = 'register'
  } else {
    activeTab.value = 'login'
  }
})

onMounted(() => {
  if (route.path.includes('/register')) activeTab.value = 'register'
  else activeTab.value = 'login'
  initGoogleButton()
})

onBeforeUnmount(() => {
  clearCountdownTimer()
  resetForgotSensitiveState()
  if (gsiTimer) {
    window.clearInterval(gsiTimer)
    gsiTimer = null
  }
})

// Xử lý Đăng nhập
const handleLogin = async () => {
  try {
    isLoading.value = true
    errorMessage.value = ''
    successMessage.value = ''
    const data = await authService.login(loginForm.value)
    authStore.setAuth(data.token, data.user)
    router.push(route.query.redirect || '/')
  } catch (error) {
    errorMessage.value = error.response?.data?.message || 'Lỗi đăng nhập, vui lòng kiểm tra lại thông tin'
  } finally {
    isLoading.value = false
  }
}

// Xử lý Đăng ký
const handleRegister = async () => {
  try {
    isLoading.value = true
    errorMessage.value = ''
    successMessage.value = ''
    const data = await authService.register({
      full_name: registerForm.value.fullName,
      email: registerForm.value.email,
      password: registerForm.value.password,
      phone: registerForm.value.phone
    })
    authStore.setAuth(data.token, data.user)
    router.push('/')
  } catch (error) {
    errorMessage.value = error.response?.data?.message || 'Lỗi đăng ký, vui lòng kiểm tra lại thông tin'
  } finally {
    isLoading.value = false
  }
}
</script>

<style scoped>
.otp-digit-input {
  width: 46px;
  height: 52px;
  padding: 0;
  border-radius: 10px;
}

.otp-digit-input:focus {
  border-color: #0dcaf0;
  box-shadow: 0 0 0 0.2rem rgba(13, 202, 240, 0.2);
}

@media (max-width: 400px) {
  .otp-digit-input {
    width: 40px;
    height: 46px;
    font-size: 1.15rem !important;
  }
}
</style>
