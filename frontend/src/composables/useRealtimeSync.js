import { onBeforeUnmount, onMounted } from 'vue'
import { realtimeClient } from '@/services/realtimeClient'

/**
 * Tự động đồng bộ dữ liệu ngầm khi nhận sự kiện SSE hoặc khi kết nối mở lại / quay lại tab.
 * Có debounce + jitter ngẫu nhiên để tránh dồn tải và polling dự phòng nhẹ khi SSE mất kết nối.
 */
export function useRealtimeSync(
  events,
  onRefresh,
  { debounceMs = 250, jitterMaxMs = 500, pollIntervalMs = 30000, refreshOnVisible = true } = {}
) {
  let debounceTimer = null
  let pollTimer = null
  let unsubscribe = null
  let active = true

  const scheduleRefresh = () => {
    if (!active) return
    if (debounceTimer) window.clearTimeout(debounceTimer)
    const delay = debounceMs + Math.floor(Math.random() * jitterMaxMs)
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null
      if (active) onRefresh()
    }, delay)
  }

  const handleVisibility = () => {
    if (refreshOnVisible && document.visibilityState === 'visible') {
      scheduleRefresh()
    }
  }

  onMounted(() => {
    active = true
    const list = [...new Set([...(Array.isArray(events) ? events : [events]), 'reconnected'])]
    unsubscribe = realtimeClient.subscribe(list, scheduleRefresh)

    if (refreshOnVisible) {
      document.addEventListener('visibilitychange', handleVisibility)
    }

    if (pollIntervalMs > 0) {
      pollTimer = window.setInterval(() => {
        if (!realtimeClient.connected.value && document.visibilityState === 'visible') {
          onRefresh()
        }
      }, pollIntervalMs)
    }
  })

  onBeforeUnmount(() => {
    active = false
    if (debounceTimer) window.clearTimeout(debounceTimer)
    if (pollTimer) window.clearInterval(pollTimer)
    if (unsubscribe) unsubscribe()
    if (refreshOnVisible) {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  })
}
