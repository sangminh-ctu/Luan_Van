<template>
  <div class="container-fluid py-2">
    <!-- Header -->
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h4 class="fw-bold text-dark mb-1">Hỗ trợ trực tuyến</h4>
        <p class="text-secondary small mb-0">
          Tiếp nhận và phản hồi tin nhắn tư vấn của khách hàng theo thời gian thực
        </p>
      </div>
      <button
        type="button"
        class="btn btn-sm btn-outline-secondary shadow-sm"
        :disabled="listLoading"
        @click="refreshAll"
      >
        <i class="bi bi-arrow-clockwise me-1" aria-hidden="true"></i>Làm mới
      </button>
    </div>

    <div v-if="alertMsg" class="alert alert-danger alert-dismissible fade show py-2 small" role="alert">
      <i class="bi bi-exclamation-circle me-1"></i>{{ alertMsg }}
      <button type="button" class="btn-close py-2" @click="alertMsg = ''"></button>
    </div>

    <div class="row g-3">
      <!-- CỘT TRÁI: DANH SÁCH HỘI THOẠI -->
      <div class="col-12 col-lg-4">
        <div class="card border-0 shadow-sm rounded-4 overflow-hidden support-list-card">
          <div class="card-header bg-white border-bottom p-3">
            <!-- Ô tìm kiếm khách hàng -->
            <form class="input-group input-group-sm mb-2" @submit.prevent="handleSearch">
              <span class="input-group-text bg-light border-end-0 text-secondary">
                <i class="bi bi-search" aria-hidden="true"></i>
              </span>
              <input
                v-model.trim="filters.search"
                type="search"
                class="form-control bg-light border-start-0"
                placeholder="Tìm tên, email hoặc SĐT khách..."
                aria-label="Tìm kiếm khách hàng"
              />
              <button type="submit" class="btn btn-primary">Tìm</button>
            </form>

            <!-- Bộ lọc trạng thái -->
            <div class="d-flex flex-wrap gap-1" role="tablist" aria-label="Lọc trạng thái hội thoại">
              <button
                v-for="tab in statusTabs"
                :key="tab.value"
                type="button"
                role="tab"
                class="btn btn-sm rounded-pill px-2 py-1 filter-pill"
                :class="filters.status === tab.value ? 'btn-primary fw-semibold' : 'btn-light text-secondary border'"
                :aria-selected="filters.status === tab.value"
                @click="changeStatusFilter(tab.value)"
              >
                <span>{{ tab.label }}</span>
                <span
                  class="badge rounded-pill ms-1"
                  :class="filters.status === tab.value ? 'bg-white text-primary' : 'bg-secondary-subtle text-secondary'"
                >
                  {{ stats[tab.value] ?? 0 }}
                </span>
              </button>
            </div>
          </div>

          <!-- Danh sách hội thoại -->
          <div class="conversation-list flex-grow-1 overflow-auto">
            <div v-if="listLoading && !conversations.length" class="text-center text-secondary py-5 small">
              <div class="spinner-border spinner-border-sm text-primary mb-2" role="status"></div>
              <div>Đang tải danh sách hội thoại…</div>
            </div>

            <div v-else-if="!conversations.length" class="text-center text-secondary py-5 px-3 small">
              <i class="bi bi-inbox fs-2 d-block mb-2 opacity-50" aria-hidden="true"></i>
              <span>Chưa có cuộc trò chuyện nào trong mục này.</span>
            </div>

            <div v-else class="list-group list-group-flush">
              <button
                v-for="conv in conversations"
                :key="conv.conversation_id"
                type="button"
                class="list-group-item list-group-item-action p-3 text-start border-bottom conv-item"
                :class="{
                  'conv-item--active': selectedId === conv.conversation_id,
                  'conv-item--unread': conv.staff_unread_count > 0 && selectedId !== conv.conversation_id,
                }"
                @click="openConversation(conv.conversation_id)"
              >
                <div class="d-flex align-items-start gap-2">
                  <div class="customer-avatar flex-shrink-0" aria-hidden="true">
                    {{ getInitials(conv.customer_name) }}
                  </div>
                  <div class="flex-grow-1 min-w-0">
                    <div class="d-flex justify-content-between align-items-center gap-1 mb-1">
                      <span class="fw-bold text-dark text-truncate small">
                        {{ conv.customer_name || 'Khách hàng' }}
                      </span>
                      <span class="text-muted flex-shrink-0" style="font-size: 11px;">
                        {{ formatRelativeTime(conv.last_message_at) }}
                      </span>
                    </div>

                    <div class="d-flex justify-content-between align-items-center gap-2 mb-1">
                      <span class="text-secondary small text-truncate d-block">
                        {{ conv.last_message_preview || 'Chưa có tin nhắn' }}
                      </span>
                      <span
                        v-if="conv.staff_unread_count > 0"
                        class="badge rounded-pill bg-danger flex-shrink-0"
                      >
                        {{ conv.staff_unread_count > 99 ? '99+' : conv.staff_unread_count }}
                      </span>
                    </div>

                    <div class="d-flex flex-wrap align-items-center gap-1" style="font-size: 11px;">
                      <span class="badge rounded-pill" :class="statusBadgeClass(conv.status)">
                        {{ statusLabel(conv.status) }}
                      </span>
                      <span v-if="conv.assigned_staff_name" class="text-muted text-truncate">
                        · {{ conv.assigned_staff_name }}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            </div>
          </div>

          <!-- Phân trang 15 mục / trang -->
          <div v-if="pagination.totalPages > 1" class="card-footer bg-white border-top p-2 px-3">
            <BasePagination
              :page="pagination.page"
              :total-pages="pagination.totalPages"
              :total="pagination.total"
              item-label="hội thoại"
              :disabled="listLoading"
              @change="changePage"
            />
          </div>
        </div>
      </div>

      <!-- CỘT PHẢI: KHUNG CHAT CHI TIẾT -->
      <div class="col-12 col-lg-8">
        <div class="card border-0 shadow-sm rounded-4 overflow-hidden support-chat-card">
          <div
            v-if="!selectedId"
            class="h-100 d-flex flex-column align-items-center justify-content-center text-secondary p-4 text-center"
          >
            <i class="bi bi-chat-dots display-5 mb-3 opacity-50" aria-hidden="true"></i>
            <h6 class="fw-bold text-dark mb-1">Chưa chọn cuộc trò chuyện</h6>
            <p class="small mb-0">
              Chọn một khách hàng ở danh sách bên trái để xem lịch sử tin nhắn và gửi phản hồi.
            </p>
          </div>

          <div
            v-else-if="detailLoading && !activeConversation"
            class="h-100 d-flex flex-column align-items-center justify-content-center text-secondary p-4"
          >
            <div class="spinner-border text-primary mb-2" role="status"></div>
            <span class="small">Đang tải nội dung cuộc trò chuyện…</span>
          </div>

          <template v-else-if="activeConversation">
            <!-- Header khách hàng & hành động -->
            <div class="card-header bg-white border-bottom p-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div class="d-flex align-items-center gap-3 min-w-0">
                <div class="customer-avatar customer-avatar--lg flex-shrink-0" aria-hidden="true">
                  {{ getInitials(activeConversation.customer_name) }}
                </div>
                <div class="min-w-0">
                  <div class="d-flex flex-wrap align-items-center gap-2">
                    <h6 class="fw-bold text-dark mb-0 text-truncate">
                      {{ activeConversation.customer_name || 'Khách hàng' }}
                    </h6>
                    <span class="badge rounded-pill" :class="statusBadgeClass(activeConversation.status)">
                      {{ statusLabel(activeConversation.status) }}
                    </span>
                  </div>
                  <div class="text-secondary small text-truncate">
                    <span>{{ activeConversation.customer_email }}</span>
                    <template v-if="activeConversation.customer_phone">
                      · <span>{{ activeConversation.customer_phone }}</span>
                    </template>
                    <template v-if="activeConversation.assigned_staff_name">
                      · <span class="text-primary fw-medium">Phụ trách: {{ activeConversation.assigned_staff_name }}</span>
                    </template>
                  </div>
                </div>
              </div>

              <div class="d-flex flex-wrap align-items-center gap-2">
                <RouterLink
                  v-if="canViewCustomers"
                  :to="`/admin/users/customers/${activeConversation.customer_id}`"
                  class="btn btn-sm btn-light border text-secondary"
                  title="Xem hồ sơ khách hàng"
                >
                  <i class="bi bi-person-vcard me-1"></i>Hồ sơ KH
                </RouterLink>

                <button
                  v-if="activeConversation.status !== 'closed' && canClaimConversation"
                  type="button"
                  class="btn btn-sm btn-outline-primary fw-semibold"
                  :disabled="actionBusy"
                  @click="handleAssign"
                >
                  <i class="bi bi-hand-index-thumb me-1"></i>Tiếp nhận
                </button>

                <button
                  v-if="activeConversation.status !== 'closed'"
                  type="button"
                  class="btn btn-sm btn-outline-success"
                  title="Đánh dấu đã hỗ trợ xong"
                  :disabled="actionBusy"
                  @click="handleClose"
                >
                  <i class="bi bi-check2-circle me-1"></i>Đã xử lý
                </button>
              </div>
            </div>

            <!-- Danh sách tin nhắn -->
            <div ref="messagesContainer" class="chat-messages flex-grow-1 overflow-auto p-3 bg-light">
              <div v-if="!messages.length" class="text-center text-secondary py-5 small">
                Chưa có tin nhắn nào trong cuộc trò chuyện này.
              </div>

              <template v-for="(msg, idx) in messages" :key="msg.message_id">
                <div v-if="shouldShowDateDivider(messages, idx)" class="text-center my-3">
                  <span class="badge rounded-pill bg-secondary-subtle text-secondary fw-medium px-3 py-1">
                    {{ formatDateDivider(msg.created_at) }}
                  </span>
                </div>

                <!-- Tin nhắn của khách hàng (bên trái) -->
                <div v-if="msg.sender_role === 'customer'" class="d-flex justify-content-start mb-3">
                  <div class="msg-bubble msg-bubble--customer bg-white border shadow-sm">
                    <div class="fw-bold text-secondary mb-1" style="font-size: 11px;">
                      {{ msg.sender_name || activeConversation.customer_name || 'Khách hàng' }}
                    </div>
                    <div class="msg-text text-dark">{{ msg.content }}</div>
                    <div class="text-muted mt-1" style="font-size: 10px;">
                      {{ formatShortTime(msg.created_at) }}
                    </div>
                  </div>
                </div>

                <!-- Tin nhắn của nhân viên (bên phải) -->
                <div v-else-if="msg.sender_role === 'staff'" class="d-flex justify-content-end mb-3">
                  <div class="msg-bubble msg-bubble--staff bg-primary text-white shadow-sm">
                    <div class="fw-semibold text-white-50 mb-1" style="font-size: 11px;">
                      {{ Number(msg.sender_id) === Number(authStore.user?.user_id) ? 'Bạn' : (msg.sender_name || 'Nhân viên') }}
                    </div>
                    <div class="msg-text">{{ msg.content }}</div>
                    <div class="text-white-50 text-end mt-1" style="font-size: 10px;">
                      {{ formatShortTime(msg.created_at) }}
                    </div>
                  </div>
                </div>
              </template>
            </div>

            <!-- Khung nhập phản hồi (luôn mở tự nhiên, tự động chuyển về Đang hỗ trợ khi nhắn) -->
            <div class="card-footer bg-white border-top p-3">
              <form class="d-flex align-items-end gap-2" @submit.prevent="handleSendReply">
                <textarea
                  v-model="replyDraft"
                  rows="2"
                  maxlength="1000"
                  class="form-control"
                  placeholder="Nhập nội dung tư vấn... (Nhấn Enter để gửi, Shift + Enter để xuống dòng)"
                  aria-label="Nội dung phản hồi cho khách hàng"
                  :disabled="sendingReply"
                  @keydown.enter.exact.prevent="handleSendReply"
                ></textarea>
                <button
                  type="submit"
                  class="btn btn-primary fw-semibold px-4 flex-shrink-0"
                  style="height: 44px;"
                  :disabled="sendingReply || !replyDraft.trim()"
                >
                  <span v-if="sendingReply" class="spinner-border spinner-border-sm me-1"></span>
                  <i v-else class="bi bi-send-fill me-1" aria-hidden="true"></i>
                  Gửi
                </button>
              </form>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useAuthStore } from '@/stores/authStore'
import { supportChatService } from '@/services/supportChatService'
import { useRealtimeSync } from '@/composables/useRealtimeSync'
import BasePagination from '@/components/common/BasePagination.vue'

const authStore = useAuthStore()
const canViewCustomers = computed(() =>
  authStore.hasAnyPermission('users.view_customers', 'users.manage')
)

const statusTabs = [
  { value: 'all', label: 'Tất cả' },
  { value: 'open', label: 'Chờ tiếp nhận' },
  { value: 'assigned', label: 'Đang hỗ trợ' },
  { value: 'closed', label: 'Đã xử lý' },
]

const filters = reactive({
  status: 'all',
  search: '',
  page: 1,
  limit: 15,
})

const stats = reactive({
  all: 0,
  open: 0,
  assigned: 0,
  closed: 0,
  unread: 0,
})

const pagination = reactive({
  total: 0,
  page: 1,
  limit: 15,
  totalPages: 1,
})

const conversations = ref([])
const listLoading = ref(false)
const alertMsg = ref('')

const selectedId = ref(null)
const activeConversation = ref(null)
const messages = ref([])
const detailLoading = ref(false)
const replyDraft = ref('')
const sendingReply = ref(false)
const actionBusy = ref(false)
const messagesContainer = ref(null)

let listController = null
let detailController = null

const canClaimConversation = computed(() => {
  if (!activeConversation.value) return false
  if (activeConversation.value.status === 'open') return true
  return Number(activeConversation.value.assigned_staff_id) !== Number(authStore.user?.user_id)
})

async function scrollMessagesToBottom() {
  await nextTick()
  if (messagesContainer.value) {
    messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight
  }
}

async function fetchConversations({ silent = false } = {}) {
  listController?.abort()
  const controller = new AbortController()
  listController = controller
  if (!silent) listLoading.value = true
  try {
    const res = await supportChatService.listAdminConversations({ ...filters }, controller.signal)
    if (controller.signal.aborted) return
    conversations.value = res.conversations || []
    if (res.stats) Object.assign(stats, res.stats)
    if (res.pagination) Object.assign(pagination, res.pagination)

    // Tự chọn hội thoại đầu tiên nếu chưa chọn gì
    if (!selectedId.value && conversations.value.length > 0) {
      openConversation(conversations.value[0].conversation_id)
    }
  } catch (err) {
    if (!controller.signal.aborted && !silent) {
      alertMsg.value = err.response?.data?.message || 'Không thể tải danh sách hội thoại.'
    }
  } finally {
    if (!controller.signal.aborted) listLoading.value = false
  }
}

async function fetchActiveDetail({ silent = false } = {}) {
  if (!selectedId.value) return
  detailController?.abort()
  const controller = new AbortController()
  detailController = controller
  if (!silent) detailLoading.value = true
  try {
    const prevLen = messages.value.length
    const res = await supportChatService.getAdminConversationDetail(selectedId.value, controller.signal)
    if (controller.signal.aborted) return
    activeConversation.value = res.conversation || null
    messages.value = res.messages || []

    // Đồng bộ badge chưa đọc trên danh sách bên trái ngay lập tức
    const row = conversations.value.find((c) => c.conversation_id === selectedId.value)
    if (row) row.staff_unread_count = 0

    if (!silent || messages.value.length !== prevLen) {
      await scrollMessagesToBottom()
    }
  } catch (err) {
    if (!controller.signal.aborted && !silent) {
      alertMsg.value = err.response?.data?.message || 'Không thể tải chi tiết cuộc trò chuyện.'
    }
  } finally {
    if (!controller.signal.aborted) detailLoading.value = false
  }
}

function openConversation(id) {
  if (selectedId.value === id && activeConversation.value) return
  selectedId.value = id
  activeConversation.value = null
  messages.value = []
  replyDraft.value = ''
  fetchActiveDetail()
}

function changeStatusFilter(status) {
  if (filters.status === status) return
  filters.status = status
  filters.page = 1
  fetchConversations()
}

function handleSearch() {
  filters.page = 1
  fetchConversations()
}

function changePage(newPage) {
  filters.page = newPage
  fetchConversations()
}

async function handleSendReply() {
  const content = replyDraft.value.trim()
  if (!content || !selectedId.value || sendingReply.value) return
  sendingReply.value = true
  alertMsg.value = ''
  try {
    const res = await supportChatService.sendStaffMessage(selectedId.value, content)
    replyDraft.value = ''
    activeConversation.value = res.conversation
    messages.value = res.messages || []
    await scrollMessagesToBottom()
    fetchConversations({ silent: true })
  } catch (err) {
    alertMsg.value = err.response?.data?.message || 'Không thể gửi phản hồi.'
  } finally {
    sendingReply.value = false
  }
}

async function handleAssign() {
  if (!selectedId.value || actionBusy.value) return
  actionBusy.value = true
  alertMsg.value = ''
  try {
    const res = await supportChatService.assignConversation(selectedId.value)
    activeConversation.value = res.conversation
    messages.value = res.messages || []
    await scrollMessagesToBottom()
    fetchConversations({ silent: true })
  } catch (err) {
    alertMsg.value = err.response?.data?.message || 'Không thể tiếp nhận cuộc trò chuyện.'
  } finally {
    actionBusy.value = false
  }
}

async function handleClose() {
  if (!selectedId.value || actionBusy.value) return
  actionBusy.value = true
  alertMsg.value = ''
  try {
    const res = await supportChatService.closeConversation(selectedId.value)
    activeConversation.value = res.conversation
    messages.value = res.messages || []
    await scrollMessagesToBottom()
    fetchConversations({ silent: true })
  } catch (err) {
    alertMsg.value = err.response?.data?.message || 'Không thể kết thúc cuộc trò chuyện.'
  } finally {
    actionBusy.value = false
  }
}

async function handleReopen() {
  if (!selectedId.value || actionBusy.value) return
  actionBusy.value = true
  alertMsg.value = ''
  try {
    const res = await supportChatService.reopenConversation(selectedId.value)
    activeConversation.value = res.conversation
    messages.value = res.messages || []
    await scrollMessagesToBottom()
    fetchConversations({ silent: true })
  } catch (err) {
    alertMsg.value = err.response?.data?.message || 'Không thể mở lại cuộc trò chuyện.'
  } finally {
    actionBusy.value = false
  }
}

function refreshAll({ silent = false } = {}) {
  fetchConversations({ silent })
  if (selectedId.value) {
    fetchActiveDetail({ silent: true })
  }
}

function getInitials(name) {
  const parts = String(name || 'KH')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (!parts.length) return 'KH'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function statusLabel(status) {
  if (status === 'open') return 'Chờ tiếp nhận'
  if (status === 'assigned') return 'Đang hỗ trợ'
  if (status === 'closed') return 'Đã xử lý'
  return status
}

function statusBadgeClass(status) {
  if (status === 'open') return 'text-bg-warning'
  if (status === 'assigned') return 'text-bg-primary'
  return 'text-bg-success'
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

function formatRelativeTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000)
  if (diffMin < 1) return 'Vừa xong'
  if (diffMin < 60) return `${diffMin}p trước`
  if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h trước`
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

function formatShortTime(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

useRealtimeSync(['admin.support_chat.updated'], () => refreshAll({ silent: true }), {
  debounceMs: 80,
  jitterMaxMs: 50,
  pollIntervalMs: 15000,
})

onMounted(() => {
  fetchConversations()
})

onBeforeUnmount(() => {
  listController?.abort()
  detailController?.abort()
})
</script>

<style scoped>
.support-list-card,
.support-chat-card {
  height: calc(100vh - 155px);
  min-height: 540px;
  display: flex;
  flex-direction: column;
}

.filter-pill {
  font-size: 12px;
}

.customer-avatar {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.customer-avatar--lg {
  width: 42px;
  height: 42px;
  font-size: 14px;
}

.conv-item {
  transition: background-color 0.15s ease;
}

.conv-item--active {
  background-color: #eff6ff !important;
  border-left: 4px solid #2563eb !important;
}

.conv-item--unread {
  background-color: #fefce8;
}

.msg-bubble {
  max-width: 76%;
  border-radius: 14px;
  padding: 10px 14px;
}

.msg-bubble--customer {
  border-top-left-radius: 4px;
}

.msg-bubble--staff {
  border-top-right-radius: 4px;
}

.msg-text {
  font-size: 14px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
