<template>
  <aside class="book-chat" aria-label="Tư vấn sách">
    <Transition name="chat-pop">
      <section v-show="open" id="book-chat-panel" class="chat-panel">
        <header class="chat-header">
          <div class="chat-header-top">
            <div class="header-brand">
              <div class="bot-avatar-wrap">
                <img :src="chatImage" alt="" class="bot-avatar" />
                <span class="status-dot" aria-hidden="true"></span>
              </div>
              <div class="header-info">
                <h2>Tư vấn sách</h2>
                <span class="header-subtitle">{{ headerSubtitle }}</span>
              </div>
            </div>
            <div class="header-actions">
              <button
                v-if="chatMode === 'ai' && turns.length"
                type="button"
                class="icon-btn"
                title="Làm mới cuộc trò chuyện"
                aria-label="Làm mới cuộc trò chuyện"
                :disabled="busy"
                @click="resetChat"
              >
                <i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>
              </button>
              <button
                type="button"
                class="icon-btn"
                title="Thu gọn"
                aria-label="Thu gọn khung tư vấn"
                @click="open = false"
              >
                <i class="bi bi-x-lg" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <div class="mode-switch" role="tablist" aria-label="Chọn chế độ tư vấn">
            <button
              type="button"
              role="tab"
              class="mode-btn border-0"
              :class="{ 'is-active': chatMode === 'ai' }"
              :aria-selected="chatMode === 'ai'"
              @click="switchMode('ai')"
            >
              <i class="bi bi-stars" aria-hidden="true"></i>
              <span>Trợ lý AI</span>
            </button>
            <button
              type="button"
              role="tab"
              class="mode-btn border-0"
              :class="{ 'is-active': chatMode === 'staff' }"
              :aria-selected="chatMode === 'staff'"
              @click="switchMode('staff')"
            >
              <i class="bi bi-headset" aria-hidden="true"></i>
              <span>Nhân viên tư vấn</span>
              <span v-if="liveUnreadCount > 0" class="mode-unread-badge">
                {{ liveUnreadCount > 9 ? '9+' : liveUnreadCount }}
              </span>
            </button>
          </div>
        </header>

        <!-- CHẾ ĐỘ 1: TRỢ LÝ AI -->
        <template v-if="chatMode === 'ai'">
        <div ref="transcript" class="transcript" role="log" aria-live="polite">
          <div class="bot-row">
            <img :src="chatImage" alt="" class="msg-avatar" />
            <div class="bot-group">
              <p class="bot-bubble welcome-text">
                Xin chào! Bạn đang tìm sách gì?
              </p>
              <div v-if="!turns.length" class="quick-prompts" aria-label="Gợi ý câu hỏi">
                <button
                  v-for="sample in suggestions"
                  :key="sample"
                  type="button"
                  class="prompt-chip"
                  :disabled="busy"
                  @click="askSuggestion(sample)"
                >
                  {{ sample }}
                </button>
              </div>
            </div>
          </div>

          <div v-for="(turn, index) in turns" :key="index" class="turn-block">
            <div class="user-row">
              <p class="question">{{ turn.message }}</p>
            </div>

            <div v-if="turn.reply || turn.books?.length || turn.vouchers?.length" class="bot-row">
              <img :src="chatImage" alt="" class="msg-avatar" />
              <div class="bot-group">
                <div v-if="turn.reply" class="bot-bubble">
                  <span v-if="turn.replySource === 'fallback'" class="fallback-tag">
                    {{ turn.intent === 'policy_question' ? 'Trích từ tài liệu chính sách' : 'Tra cứu danh mục tự động' }}
                  </span>
                  <div class="chat-reply-text" v-html="renderSafeMarkdown(turn.reply)"></div>
                </div>
                <ul v-if="turn.books?.length" class="book-list">
                  <li v-for="book in turn.books" :key="book.id" class="book-card">
                    <div class="book-card-main">
                      <img
                        :src="formatImageUrl(book.image, book.title)"
                        :alt="book.title"
                        class="book-cover"
                        loading="lazy"
                      />
                      <div class="book-card-body">
                        <div class="book-card-top">
                          <strong class="book-title">{{ book.title }}</strong>
                          <span v-if="book.discountPercent > 0" class="discount-badge">
                            -{{ book.discountPercent }}%
                          </span>
                        </div>
                        <div v-if="book.authors || book.stockStatus || book.rating" class="book-meta-row">
                          <span v-if="book.authors" class="book-author">{{ book.authors }}</span>
                          <span
                            v-if="book.stockStatus && book.stockStatus !== 'unknown'"
                            class="stock-badge"
                            :class="`is-${book.stockStatus}`"
                          >
                            {{ stockLabel(book.stockStatus) }}
                          </span>
                          <span v-if="book.rating?.average" class="rating-badge">
                            <i class="bi bi-star-fill" aria-hidden="true"></i>
                            {{ book.rating.average }}
                          </span>
                        </div>
                        <div class="book-price-row">
                          <span class="book-price">{{ currency.format(book.price) }}</span>
                          <del v-if="book.originalPrice && book.originalPrice > book.price" class="book-original-price">
                            {{ currency.format(book.originalPrice) }}
                          </del>
                        </div>
                        <div class="book-reason">{{ book.reason }}</div>
                        <RouterLink
                          class="book-link"
                          :to="{ name: 'book-detail', params: { id: book.id } }"
                          @click="open = false"
                        >
                          <span>Xem chi tiết</span>
                          <i class="bi bi-arrow-right-short" aria-hidden="true"></i>
                        </RouterLink>
                      </div>
                    </div>
                  </li>
                </ul>
                <ul v-if="turn.vouchers?.length" class="voucher-list" aria-label="Danh sách mã giảm giá">
                  <li v-for="voucher in turn.vouchers" :key="voucher.id || voucher.code" class="voucher-card">
                    <div class="voucher-card-top">
                      <span class="voucher-code">
                        <i class="bi bi-ticket-perforated-fill" aria-hidden="true"></i>
                        <strong>{{ voucher.code }}</strong>
                      </span>
                      <button
                        type="button"
                        class="voucher-copy-btn"
                        :class="{ 'is-copied': copiedVoucherCode === voucher.code }"
                        @click="copyVoucherCode(voucher.code)"
                      >
                        <i
                          class="bi"
                          :class="copiedVoucherCode === voucher.code ? 'bi-check2' : 'bi-clipboard'"
                          aria-hidden="true"
                        ></i>
                        <span>{{ copiedVoucherCode === voucher.code ? 'Đã chép' : 'Sao chép' }}</span>
                      </button>
                    </div>
                    <div class="voucher-discount">{{ formatVoucherDiscount(voucher) }}</div>
                    <div class="voucher-meta">
                      <span v-if="voucher.minOrderValue > 0">Đơn từ {{ currency.format(voucher.minOrderValue) }}</span>
                      <span v-else>Không yêu cầu đơn tối thiểu</span>
                      <span v-if="formatVoucherDate(voucher.endDate)">HSD: {{ formatVoucherDate(voucher.endDate) }}</span>
                      <span v-if="typeof voucher.userRemainingUses === 'number'">Còn {{ voucher.userRemainingUses }} lượt</span>
                      <span v-if="voucher.minTierName" class="voucher-tier-tag">{{ voucher.minTierName }}</span>
                    </div>
                  </li>
                </ul>
                <div
                  v-if="index === turns.length - 1 && turn.suggestions?.length"
                  class="quick-prompts"
                  aria-label="Gợi ý tiếp theo"
                >
                  <button
                    v-for="item in turn.suggestions"
                    :key="item.label"
                    type="button"
                    class="prompt-chip"
                    :disabled="busy"
                    @click="askSuggestion(item.message || item.label)"
                  >
                    {{ item.label }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="busy" class="bot-row">
            <img :src="chatImage" alt="" class="msg-avatar" />
            <p class="bot-bubble typing-bubble">
              <span class="typing-dots" aria-hidden="true">
                <span></span><span></span><span></span>
              </span>
              <span>Đang suy nghĩ…</span>
            </p>
          </div>

          <p v-if="error" class="error-banner">
            <i class="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
            <span>{{ error }}</span>
          </p>
        </div>

        <form class="chat-form" @submit.prevent="send">
          <div class="input-wrapper">
            <input
              v-model="draft"
              aria-label="Câu hỏi của bạn"
              maxlength="500"
              placeholder="Nhập câu hỏi..."
            />
          </div>
          <button type="submit" class="send-btn" :disabled="busy || !draft.trim()">
            <span>Gửi</span>
            <i class="bi bi-send-fill" aria-hidden="true"></i>
          </button>
        </form>
        </template>

        <!-- CHẾ ĐỘ 2: TƯ VẤN TRỰC TIẾP VỚI NHÂN VIÊN -->
        <template v-else>
          <div ref="liveTranscript" class="transcript" role="log" aria-live="polite">
            <div v-if="!authStore.isLoggedIn" class="auth-prompt-card">
              <div class="auth-prompt-icon">
                <i class="bi bi-person-lock" aria-hidden="true"></i>
              </div>
              <p class="auth-prompt-title">Đăng nhập để chat với nhân viên</p>
              <p class="auth-prompt-desc">
                Đăng nhập tài khoản khách hàng để trò chuyện trực tiếp với nhân viên nhà sách và lưu lịch sử hỗ trợ.
              </p>
              <RouterLink
                :to="{ name: 'login', query: { redirect: route.fullPath } }"
                class="login-cta-btn"
                @click="open = false"
              >
                <i class="bi bi-box-arrow-in-right" aria-hidden="true"></i>
                <span>Đăng nhập ngay</span>
              </RouterLink>
            </div>

            <div v-else-if="authStore.isInternal" class="auth-prompt-card">
              <div class="auth-prompt-icon">
                <i class="bi bi-shield-check" aria-hidden="true"></i>
              </div>
              <p class="auth-prompt-title">Tài khoản nội bộ</p>
              <p class="auth-prompt-desc">
                Bạn đang dùng tài khoản nhân sự. Hãy mở trang Quản trị để tiếp nhận và phản hồi khách hàng.
              </p>
              <RouterLink to="/admin/support-chat" class="login-cta-btn" @click="open = false">
                <span>Mở hộp thư hỗ trợ</span>
              </RouterLink>
            </div>

            <template v-else>
              <div v-if="liveLoading && !liveMessages.length" class="live-center-note">
                Đang tải cuộc trò chuyện…
              </div>

              <template v-else>
                <div class="bot-row">
                  <div class="staff-avatar-badge" aria-hidden="true">
                    <i class="bi bi-headset"></i>
                  </div>
                  <div class="bot-group">
                    <p class="bot-bubble welcome-text">
                      Xin chào {{ authStore.user?.full_name || 'bạn' }}! Bạn cần tư vấn sách hay hỗ trợ đơn hàng? Hãy để lại tin nhắn, nhân viên nhà sách sẽ phản hồi sớm nhất.
                    </p>
                  </div>
                </div>

                <template v-for="(msg, idx) in liveMessages" :key="msg.message_id">
                  <div v-if="shouldShowDateDivider(liveMessages, idx)" class="system-event-row">
                    <span>{{ formatDateDivider(msg.created_at) }}</span>
                  </div>

                  <div v-if="msg.sender_role === 'customer'" class="user-row user-row--live">
                    <div class="live-user-wrap">
                      <p class="question live-text-preserve">{{ msg.content }}</p>
                      <span class="msg-time msg-time--right">{{ formatChatTime(msg.created_at) }}</span>
                    </div>
                  </div>

                  <div v-else-if="msg.sender_role === 'staff'" class="bot-row">
                    <div class="staff-avatar-badge" aria-hidden="true">
                      <i class="bi bi-headset"></i>
                    </div>
                    <div class="bot-group">
                      <div class="bot-bubble">
                        <div class="staff-sender-label">
                          {{ msg.sender_name || 'Nhân viên tư vấn' }}
                        </div>
                        <div class="chat-reply-text live-text-preserve">{{ msg.content }}</div>
                      </div>
                      <span class="msg-time">{{ formatChatTime(msg.created_at) }}</span>
                    </div>
                  </div>
                </template>
              </template>

              <p v-if="liveError" class="error-banner">
                <i class="bi bi-exclamation-circle-fill" aria-hidden="true"></i>
                <span>{{ liveError }}</span>
              </p>
            </template>
          </div>

          <form
            v-if="authStore.isLoggedIn && !authStore.isInternal"
            class="chat-form"
            @submit.prevent="sendLiveMessage"
          >
            <div class="input-wrapper">
              <input
                v-model="liveDraft"
                aria-label="Tin nhắn gửi nhân viên"
                maxlength="1000"
                placeholder="Nhập tin nhắn gửi nhân viên..."
              />
            </div>
            <button type="submit" class="send-btn" :disabled="liveSending || !liveDraft.trim()">
              <span>{{ liveSending ? 'Đang gửi' : 'Gửi' }}</span>
              <i class="bi bi-send-fill" aria-hidden="true"></i>
            </button>
          </form>
        </template>
      </section>
    </Transition>

    <button
      class="chat-toggle"
      :class="{ 'is-open': open }"
      type="button"
      :aria-label="open ? 'Đóng tư vấn sách' : 'Mở tư vấn sách'"
      :aria-expanded="open"
      aria-controls="book-chat-panel"
      @click="toggle"
    >
      <img :src="chatImage" alt="" />
      <span v-if="!open && liveUnreadCount > 0" class="toggle-badge toggle-badge--unread">
        {{ liveUnreadCount > 9 ? '9+' : liveUnreadCount }}
      </span>
      <span v-else-if="!open" class="toggle-badge" aria-hidden="true">AI</span>
    </button>
  </aside>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import chatImage from '../../assets/images/logo/imgchat.jpg'
import { useBookChat } from './useBookChat'
import { formatImageUrl } from '../../utils/imageHelper'
import { renderSafeMarkdown } from '../../utils/safeMarkdown'
import { useAuthStore } from '../../stores/authStore'
import { supportChatService } from '../../services/supportChatService'
import { useRealtimeSync } from '../../composables/useRealtimeSync'

const authStore = useAuthStore()
const route = useRoute()

const open = ref(false)
const chatMode = ref('ai')
const transcript = ref(null)
const liveTranscript = ref(null)
const { draft, busy, error, turns, send, resetChat, askSuggestion } = useBookChat(scrollToLatest)
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })
const copiedVoucherCode = ref('')
let copyResetTimer = null

function formatVoucherDiscount(voucher) {
  if (voucher.discountType === 'percent') {
    const cap = voucher.maxDiscountAmount ? ` (tối đa ${currency.format(voucher.maxDiscountAmount)})` : ''
    return `Giảm ${voucher.discountValue}%${cap}`
  }
  return `Giảm ${currency.format(voucher.discountValue)}`
}

function formatVoucherDate(iso) {
  if (!iso || typeof iso !== 'string') return ''
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : ''
}

async function copyVoucherCode(code) {
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = code
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }
  copiedVoucherCode.value = code
  if (copyResetTimer) clearTimeout(copyResetTimer)
  copyResetTimer = setTimeout(() => {
    copiedVoucherCode.value = ''
    copyResetTimer = null
  }, 2000)
}

// State cho chế độ Tư vấn nhân viên
const liveConversation = ref(null)
const liveMessages = ref([])
const liveDraft = ref('')
const liveLoading = ref(false)
const liveSending = ref(false)
const liveError = ref('')
let liveFetchController = null

const liveUnreadCount = computed(() => Number(liveConversation.value?.customer_unread_count || 0))

const headerSubtitle = computed(() => {
  if (chatMode.value === 'ai') {
    return 'Trợ lý nhà sách • Trực tuyến'
  }
  if (!authStore.isLoggedIn || authStore.isInternal) {
    return 'Hỗ trợ trực tiếp từ nhân viên'
  }
  if (liveConversation.value?.status === 'assigned' && liveConversation.value.assigned_staff_name) {
    return `${liveConversation.value.assigned_staff_name} • Đang hỗ trợ`
  }
  if (liveConversation.value?.status === 'open') {
    return 'Đang chờ nhân viên tiếp nhận…'
  }
  return 'Tư vấn viên nhà sách • Trực tuyến'
})

const suggestions = [
  'Sách trinh thám dưới 150.000đ',
  'Sách kỹ năng sống hay',
  'Gợi ý sách dưới 100.000đ',
]

async function scrollToLatest() {
  await nextTick()
  if (chatMode.value === 'staff') {
    if (liveTranscript.value) liveTranscript.value.scrollTop = liveTranscript.value.scrollHeight
  } else if (transcript.value) {
    transcript.value.scrollTop = transcript.value.scrollHeight
  }
}

async function markLiveAsReadIfVisible() {
  if (
    !open.value ||
    chatMode.value !== 'staff' ||
    !authStore.isLoggedIn ||
    authStore.isInternal ||
    liveUnreadCount.value <= 0
  ) {
    return
  }
  liveConversation.value = { ...liveConversation.value, customer_unread_count: 0 }
  try {
    await supportChatService.markRead()
  } catch {
    // ignore transient read sync error
  }
}

async function refreshLiveChat({ silent = false } = {}) {
  if (!authStore.isLoggedIn || authStore.isInternal) {
    liveConversation.value = null
    liveMessages.value = []
    return
  }
  liveFetchController?.abort()
  const controller = new AbortController()
  liveFetchController = controller
  if (!silent) {
    liveLoading.value = true
    liveError.value = ''
  }
  try {
    const prevCount = liveMessages.value.length
    const res = await supportChatService.getCurrent(controller.signal)
    if (controller.signal.aborted) return
    liveConversation.value = res.conversation || null
    liveMessages.value = Array.isArray(res.messages) ? res.messages : []
    if (!silent || liveMessages.value.length !== prevCount) {
      await scrollToLatest()
    }
    await markLiveAsReadIfVisible()
  } catch (err) {
    if (!controller.signal.aborted && !silent) {
      liveError.value = err.response?.data?.message || 'Không thể tải tin nhắn hỗ trợ.'
    }
  } finally {
    if (!controller.signal.aborted) {
      liveLoading.value = false
    }
  }
}

async function sendLiveMessage() {
  const content = liveDraft.value.trim()
  if (!content || liveSending.value) return
  liveSending.value = true
  liveError.value = ''
  try {
    const res = await supportChatService.sendMessage(content)
    liveDraft.value = ''
    liveConversation.value = res.conversation || null
    liveMessages.value = Array.isArray(res.messages) ? res.messages : []
    await scrollToLatest()
  } catch (err) {
    liveError.value = err.response?.data?.message || 'Không thể gửi tin nhắn. Vui lòng thử lại.'
  } finally {
    liveSending.value = false
  }
}

function switchMode(mode) {
  if (chatMode.value === mode) return
  chatMode.value = mode
  if (mode === 'staff' && authStore.isLoggedIn && !authStore.isInternal) {
    refreshLiveChat({ silent: liveMessages.value.length > 0 })
  } else {
    scrollToLatest()
  }
}

function toggle() {
  open.value = !open.value
  if (open.value) {
    if (liveUnreadCount.value > 0 && chatMode.value !== 'staff') {
      chatMode.value = 'staff'
    }
    if (chatMode.value === 'staff') {
      refreshLiveChat({ silent: liveMessages.value.length > 0 })
    }
    scrollToLatest()
    markLiveAsReadIfVisible()
  }
}

function getDateKey(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

function shouldShowDateDivider(list, idx) {
  const cur = getDateKey(list[idx]?.created_at)
  if (!cur) return false
  if (idx === 0) return true
  return cur !== getDateKey(list[idx - 1]?.created_at)
}

function formatDateDivider(value) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  if (getDateKey(d) === getDateKey(new Date())) return 'Hôm nay'
  return d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
}

function formatChatTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

function stockLabel(status) {
  if (status === 'out') return 'Hết hàng'
  if (status === 'low') return 'Sắp hết'
  return 'Còn hàng'
}

watch(
  () => authStore.token,
  () => {
    liveDraft.value = ''
    liveError.value = ''
    if (authStore.isLoggedIn && !authStore.isInternal) {
      refreshLiveChat({ silent: true })
    } else {
      liveConversation.value = null
      liveMessages.value = []
    }
  }
)

useRealtimeSync(
  ['support_chat.updated'],
  () => {
    if (authStore.isLoggedIn && !authStore.isInternal) {
      refreshLiveChat({ silent: true })
    }
  },
  { debounceMs: 80, jitterMaxMs: 50, pollIntervalMs: 15000 }
)

onMounted(() => {
  if (authStore.isLoggedIn && !authStore.isInternal) {
    refreshLiveChat({ silent: true })
  }
})

onBeforeUnmount(() => {
  liveFetchController?.abort()
  if (copyResetTimer) clearTimeout(copyResetTimer)
})
</script>

<style scoped>
.book-chat {
  position: fixed;
  bottom: 1.25rem;
  right: 1.25rem;
  z-index: 1040;
  display: grid;
  justify-items: end;
  gap: 0.75rem;
  font-family: inherit;
}

.chat-panel {
  width: min(24.5rem, calc(100vw - 1.5rem));
  background: #ffffff;
  border: 1px solid rgba(0, 0, 0, 0.08);
  border-radius: 1.15rem;
  box-shadow:
    0 20px 45px -12px rgba(15, 23, 42, 0.22),
    0 4px 16px -2px rgba(15, 23, 42, 0.08);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Header */
.chat-header {
  background: linear-gradient(135deg, #c92127 0%, #9f151a 100%);
  color: #ffffff;
  padding: 0.85rem 0.95rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  box-shadow: 0 2px 12px rgba(201, 33, 39, 0.22);
}

.chat-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.header-brand {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  min-width: 0;
}

.bot-avatar-wrap {
  position: relative;
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
}

.bot-avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  background: #ffffff;
  border: 2px solid rgba(255, 255, 255, 0.85);
}

.status-dot {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 0.65rem;
  height: 0.65rem;
  background: #22c55e;
  border: 2px solid #ffffff;
  border-radius: 50%;
}

.header-info {
  min-width: 0;
}

.header-info h2 {
  font-size: 1.02rem;
  font-weight: 700;
  margin: 0;
  line-height: 1.25;
  color: #ffffff;
}

.header-subtitle {
  display: block;
  font-size: 0.75rem;
  color: rgba(255, 255, 255, 0.88);
  margin-top: 0.1rem;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.icon-btn {
  width: 2rem;
  height: 2rem;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.15s ease;
  padding: 0;
  font-size: 0.9rem;
}

.icon-btn:hover {
  background: rgba(255, 255, 255, 0.28);
}

.icon-btn:active {
  transform: scale(0.94);
}

/* Transcript */
.transcript {
  height: min(24rem, 56dvh);
  overflow-y: auto;
  overflow-wrap: anywhere;
  padding: 1rem;
  background: #f8f9fb;
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  scroll-behavior: smooth;
}

.transcript::-webkit-scrollbar {
  width: 5px;
}

.transcript::-webkit-scrollbar-track {
  background: transparent;
}

.transcript::-webkit-scrollbar-thumb {
  background: #d1d5db;
  border-radius: 999px;
}

.turn-block {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

/* Bot message */
.bot-row {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
}

.msg-avatar {
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 50%;
  object-fit: cover;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  flex-shrink: 0;
  margin-top: 0.1rem;
}

.bot-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-width: calc(100% - 2.5rem);
}

.bot-bubble {
  margin: 0;
  background: #ffffff;
  color: #1f2937;
  padding: 0.65rem 0.85rem;
  border-radius: 0.9rem;
  border-top-left-radius: 0.25rem;
  font-size: 0.9rem;
  line-height: 1.45;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  border: 1px solid #eef0f4;
}

/* Quick suggestion chips */
.quick-prompts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.prompt-chip {
  background: #ffffff;
  color: #c92127;
  border: 1px solid rgba(201, 33, 39, 0.28);
  border-radius: 999px;
  padding: 0.32rem 0.7rem;
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.prompt-chip:hover:not(:disabled) {
  background: #c92127;
  color: #ffffff;
  border-color: #c92127;
}

/* User message */
.user-row {
  display: flex;
  justify-content: flex-end;
}

.question {
  margin: 0;
  max-width: 82%;
  background: linear-gradient(135deg, #c92127 0%, #b01b20 100%);
  color: #ffffff;
  padding: 0.6rem 0.9rem;
  border-radius: 0.95rem;
  border-bottom-right-radius: 0.25rem;
  font-size: 0.9rem;
  line-height: 1.45;
  box-shadow: 0 2px 6px rgba(201, 33, 39, 0.2);
}

/* Book Cards */
.fallback-tag {
  display: inline-block;
  font-size: 0.7rem;
  font-weight: 600;
  color: #6b7280;
  background: #f3f4f6;
  border: 1px solid #e5e7eb;
  border-radius: 999px;
  padding: 0.1rem 0.5rem;
  margin-bottom: 0.35rem;
}

.chat-reply-text {
  white-space: normal;
  word-break: break-word;
}

.chat-reply-text :deep(p) {
  margin: 0 0 0.45rem;
}

.chat-reply-text :deep(p:last-child) {
  margin-bottom: 0;
}

.chat-reply-text :deep(.chat-md-list) {
  margin: 0.25rem 0 0.45rem;
  padding-left: 1.15rem;
}

.chat-reply-text :deep(.chat-md-list:last-child) {
  margin-bottom: 0;
}

.chat-reply-text :deep(.chat-md-list li) {
  margin-bottom: 0.22rem;
}

.chat-reply-text :deep(.chat-md-list li:last-child) {
  margin-bottom: 0;
}

.chat-reply-text :deep(strong) {
  font-weight: 600;
  color: #111827;
}

.bot-bubble .fallback-tag + .chat-reply-text {
  display: block;
}

.book-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.book-card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-left: 3px solid #c92127;
  border-radius: 0.75rem;
  padding: 0.65rem 0.75rem;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.book-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.08);
  border-color: #f3c4c6;
  border-left-color: #c92127;
}

.book-card-main {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
}

.book-cover {
  width: 3.4rem;
  height: 4.75rem;
  object-fit: cover;
  border-radius: 0.4rem;
  border: 1px solid #f1f5f9;
  background: #f8fafc;
  flex-shrink: 0;
}

.book-card-body {
  flex: 1;
  min-width: 0;
}

.book-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.4rem;
}

.book-title {
  font-size: 0.88rem;
  font-weight: 700;
  color: #111827;
  line-height: 1.35;
}

.discount-badge {
  font-size: 0.72rem;
  font-weight: 700;
  color: #ffffff;
  background: #c92127;
  padding: 0.12rem 0.42rem;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}

.book-price-row {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.2rem;
}

.book-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.2rem;
  font-size: 0.74rem;
}

.book-author {
  color: #4b5563;
  font-weight: 500;
}

.stock-badge {
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  font-weight: 600;
  font-size: 0.68rem;
}

.stock-badge.is-in_stock {
  background: #dcfce7;
  color: #15803d;
}

.stock-badge.is-low {
  background: #fef3c7;
  color: #b45309;
}

.stock-badge.is-out {
  background: #fee2e2;
  color: #b91c1c;
}

.rating-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  color: #d97706;
  font-weight: 600;
}

.book-price {
  font-size: 0.84rem;
  font-weight: 700;
  color: #c92127;
  white-space: nowrap;
}

.book-original-price {
  font-size: 0.76rem;
  color: #9ca3af;
  white-space: nowrap;
}

.book-reason {
  font-size: 0.8rem;
  color: #6b7280;
  margin-top: 0.3rem;
  line-height: 1.35;
}

.book-link {
  display: inline-flex;
  align-items: center;
  gap: 0.15rem;
  margin-top: 0.45rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: #c92127;
  text-decoration: none;
}

.book-link:hover {
  text-decoration: underline;
  color: #9f181d;
}

/* Typing state */
.typing-bubble {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  color: #4b5563;
  font-size: 0.85rem;
}

.typing-dots {
  display: inline-flex;
  align-items: center;
  gap: 0.22rem;
}

.typing-dots span {
  width: 0.38rem;
  height: 0.38rem;
  border-radius: 50%;
  background: #c92127;
  animation: chat-bounce 1.2s infinite ease-in-out;
}

.typing-dots span:nth-child(2) {
  animation-delay: 0.15s;
}

.typing-dots span:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes chat-bounce {
  0%, 80%, 100% {
    transform: scale(0.65);
    opacity: 0.45;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

/* Error */
.error-banner {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
  padding: 0.55rem 0.75rem;
  border-radius: 0.65rem;
  font-size: 0.82rem;
}

/* Input form */
.chat-form {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 0.85rem;
  background: #ffffff;
  border-top: 1px solid #eef0f4;
}

.input-wrapper {
  flex: 1;
  min-width: 0;
  display: flex;
}

.chat-form input {
  width: 100%;
  min-width: 0;
  padding: 0.58rem 0.9rem;
  border: 1px solid #d1d5db;
  border-radius: 999px;
  font-size: 0.88rem;
  color: #111827;
  background: #f9fafb;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.chat-form input:focus {
  outline: none;
  background: #ffffff;
  border-color: #c92127;
  box-shadow: 0 0 0 3px rgba(201, 33, 39, 0.12);
}

.send-btn {
  background: linear-gradient(135deg, #c92127 0%, #a8181d 100%);
  color: #ffffff;
  border: 0;
  border-radius: 999px;
  padding: 0.58rem 1rem;
  font-size: 0.86rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  cursor: pointer;
  transition: transform 0.15s ease, box-shadow 0.2s ease, opacity 0.2s ease;
  box-shadow: 0 3px 10px rgba(201, 33, 39, 0.25);
}

.send-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 5px 14px rgba(201, 33, 39, 0.35);
}

.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  box-shadow: none;
}

/* Floating toggle button */
.chat-toggle {
  position: relative;
  width: 4.5rem;
  height: 4.5rem;
  padding: 0;
  border: 3px solid #ffffff;
  border-radius: 50%;
  overflow: visible;
  background: #ffffff;
  box-shadow:
    0 10px 25px rgba(201, 33, 39, 0.28),
    0 4px 10px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
}

.chat-toggle:hover {
  transform: translateY(-3px) scale(1.03);
  box-shadow:
    0 14px 30px rgba(201, 33, 39, 0.36),
    0 6px 14px rgba(0, 0, 0, 0.12);
}

.chat-toggle img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
}

.toggle-badge {
  position: absolute;
  top: -0.2rem;
  right: -0.2rem;
  background: #c92127;
  color: #ffffff;
  font-size: 0.65rem;
  font-weight: 800;
  padding: 0.15rem 0.38rem;
  border-radius: 999px;
  border: 2px solid #ffffff;
  line-height: 1;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);
}

/* Mode switcher & Live Staff Chat */
.mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.25rem;
  padding: 0.22rem;
  background: rgba(0, 0, 0, 0.22);
  border-radius: 999px;
}

.mode-btn {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  border: 0;
  outline: none;
  border-radius: 999px;
  padding: 0.4rem 0.65rem;
  font-size: 0.79rem;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.88);
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease;
}

.mode-btn:hover:not(.is-active) {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.14);
}

.mode-btn.is-active {
  background: #ffffff;
  color: #c92127;
  font-weight: 700;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
}

.mode-unread-badge {
  background: #fde047;
  color: #991b1b;
  font-size: 0.68rem;
  font-weight: 800;
  padding: 0.08rem 0.38rem;
  border-radius: 999px;
  line-height: 1.1;
}

.mode-btn.is-active .mode-unread-badge {
  background: #c92127;
  color: #ffffff;
}

.toggle-badge--unread {
  background: #ef4444;
  min-width: 1.35rem;
  text-align: center;
}

.auth-prompt-card {
  margin: auto 0;
  padding: 1.5rem 1.1rem;
  background: #ffffff;
  border: 1px solid #f3d5d7;
  border-radius: 1rem;
  text-align: center;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.04);
}

.auth-prompt-icon {
  width: 3rem;
  height: 3rem;
  margin: 0 auto 0.65rem;
  border-radius: 50%;
  background: #fef2f2;
  color: #c92127;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.35rem;
}

.auth-prompt-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: #111827;
  margin: 0 0 0.35rem;
}

.auth-prompt-desc {
  font-size: 0.82rem;
  color: #6b7280;
  line-height: 1.45;
  margin: 0 0 1rem;
}

.login-cta-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  background: linear-gradient(135deg, #c92127 0%, #a8181d 100%);
  color: #ffffff;
  text-decoration: none;
  font-size: 0.84rem;
  font-weight: 600;
  padding: 0.55rem 1.15rem;
  border-radius: 999px;
  box-shadow: 0 4px 12px rgba(201, 33, 39, 0.25);
}

.login-cta-btn:hover {
  color: #ffffff;
  opacity: 0.94;
}

.staff-avatar-badge {
  width: 1.95rem;
  height: 1.95rem;
  border-radius: 50%;
  background: linear-gradient(135deg, #c92127 0%, #a5161b 100%);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.95rem;
  flex-shrink: 0;
}

.staff-sender-label {
  font-size: 0.72rem;
  font-weight: 700;
  color: #c92127;
  margin-bottom: 0.18rem;
}

.live-user-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  max-width: 82%;
}

.user-row--live .question {
  max-width: 100%;
}

.live-text-preserve {
  white-space: pre-wrap;
  word-break: break-word;
}

.msg-time {
  font-size: 0.68rem;
  color: #9ca3af;
  margin-top: 0.15rem;
  padding: 0 0.25rem;
}

.msg-time--right {
  text-align: right;
}

.system-event-row {
  text-align: center;
  margin: 0.25rem 0;
}

.system-event-row span {
  display: inline-block;
  font-size: 0.72rem;
  color: #6b7280;
  background: #f3f4f6;
  border-radius: 999px;
  padding: 0.2rem 0.7rem;
}

.closed-banner {
  font-size: 0.76rem;
  color: #6b7280;
  background: #f9fafb;
  border: 1px dashed #d1d5db;
  border-radius: 0.75rem;
  padding: 0.55rem 0.75rem;
  text-align: center;
}

.live-center-note {
  text-align: center;
  color: #6b7280;
  font-size: 0.84rem;
  padding: 2rem 0.5rem;
}

/* Voucher cards */
.voucher-list {
  list-style: none;
  margin: 0.45rem 0 0;
  padding: 0;
  display: grid;
  gap: 0.45rem;
}

.voucher-card {
  background: #ffffff;
  border: 1px solid #f3d0d2;
  border-left: 3px solid #c92127;
  border-radius: 0.7rem;
  padding: 0.6rem 0.72rem;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
}

.voucher-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.voucher-code {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  color: #b91c1c;
  font-size: 0.84rem;
  letter-spacing: 0.02em;
}

.voucher-copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border: 1px solid #e5b7b9;
  background: #fff5f5;
  color: #b91c1c;
  border-radius: 999px;
  padding: 0.18rem 0.58rem;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.voucher-copy-btn:hover {
  background: #c92127;
  border-color: #c92127;
  color: #ffffff;
}

.voucher-copy-btn.is-copied {
  background: #dcfce7;
  border-color: #86efac;
  color: #15803d;
}

.voucher-discount {
  margin-top: 0.26rem;
  font-size: 0.82rem;
  font-weight: 600;
  color: #111827;
}

.voucher-meta {
  margin-top: 0.24rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.55rem;
  font-size: 0.72rem;
  color: #6b7280;
}

.voucher-tier-tag {
  background: #fef3c7;
  color: #92400e;
  border-radius: 999px;
  padding: 0.02rem 0.42rem;
  font-weight: 600;
}

/* Panel transition */
.chat-pop-enter-active,
.chat-pop-leave-active {
  transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: bottom right;
}

.chat-pop-enter-from,
.chat-pop-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.96);
}

@media (max-width: 480px) {
  .book-chat { right: .75rem; bottom: .75rem; }
  .chat-panel { max-height: calc(100dvh - 6.75rem); }
  .chat-form input { font-size: 1rem; }
}
</style>
