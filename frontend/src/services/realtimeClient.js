import { ref } from 'vue'
import api from './api'

const KNOWN_EVENTS = [
  'catalog.updated',
  'flash_sale.updated',
  'promotions.updated',
  'order.updated',
  'support_chat.updated',
  'admin.orders.updated',
  'admin.inventory.updated',
  'admin.support_chat.updated',
]

const baseApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '')

const connected = ref(false)
const listeners = new Map()

let source = null
let reconnectTimer = null
let connectSeq = 0
let retryAttempt = 0
let hadConnectionBefore = false
let currentAuthToken = null

function emitLocal(eventName, payload) {
  const set = listeners.get(eventName)
  if (!set) return
  for (const fn of [...set]) {
    try {
      fn(payload, eventName)
    } catch {
      // ignore subscriber errors
    }
  }
}

function clearReconnect() {
  if (reconnectTimer) {
    window.clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
}

function closeStream() {
  clearReconnect()
  if (source) {
    source.close()
    source = null
  }
  connected.value = false
}

function scheduleReconnect() {
  clearReconnect()
  const delays = [2000, 4000, 8000, 15000]
  const baseDelay = delays[Math.min(retryAttempt, delays.length - 1)]
  retryAttempt += 1
  const jitter = Math.floor(Math.random() * 800)
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null
    openStream(currentAuthToken)
  }, baseDelay + jitter)
}

async function openStream(authToken) {
  if (typeof window === 'undefined' || typeof window.EventSource === 'undefined') return
  const seq = ++connectSeq
  closeStream()
  currentAuthToken = authToken || null

  let streamUrl = `${baseApiUrl}/events/stream`
  if (currentAuthToken) {
    try {
      const { data } = await api.post('/events/ticket')
      if (seq !== connectSeq) return
      if (data?.ticket) {
        streamUrl = `${baseApiUrl}/events/stream?ticket=${encodeURIComponent(data.ticket)}`
      }
    } catch {
      if (seq !== connectSeq) return
      // Nếu xin ticket thất bại (mất mạng tạm thời), thử nối lại sau
      scheduleReconnect()
      return
    }
  }

  if (seq !== connectSeq) return
  const es = new window.EventSource(streamUrl)
  source = es

  es.onopen = () => {
    if (seq !== connectSeq) return
    const isReconnect = hadConnectionBefore
    hadConnectionBefore = true
    retryAttempt = 0
    connected.value = true
    if (isReconnect) {
      emitLocal('reconnected', { ts: Date.now() })
    }
  }

  for (const evName of KNOWN_EVENTS) {
    es.addEventListener(evName, (event) => {
      if (seq !== connectSeq) return
      let payload = {}
      if (event.data) {
        try {
          payload = JSON.parse(event.data)
        } catch {
          // keep empty fallback payload
        }
      }
      emitLocal(evName, payload)
    })
  }

  es.onerror = () => {
    if (seq !== connectSeq) return
    // Đóng kết nối và tự nối lại bằng ticket mới (vì ticket chỉ dùng 1 lần)
    es.close()
    if (source === es) source = null
    connected.value = false
    scheduleReconnect()
  }
}

function connect(authToken) {
  retryAttempt = 0
  openStream(authToken)
}

function disconnect() {
  connectSeq += 1
  closeStream()
}

function subscribe(eventNames, handler) {
  const list = Array.isArray(eventNames) ? eventNames : [eventNames]
  for (const name of list) {
    if (!listeners.has(name)) {
      listeners.set(name, new Set())
    }
    listeners.get(name).add(handler)
  }
  return () => {
    for (const name of list) {
      const set = listeners.get(name)
      if (!set) continue
      set.delete(handler)
      if (set.size === 0) listeners.delete(name)
    }
  }
}

export const realtimeClient = {
  connected,
  connect,
  disconnect,
  subscribe,
}
