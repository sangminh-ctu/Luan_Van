<template>
  <RouterView />
</template>

<script setup>
import { onBeforeUnmount, watch } from 'vue'
import { RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/authStore'
import { useNotificationStore } from '@/stores/notificationStore'
import { realtimeClient } from '@/services/realtimeClient'

const authStore = useAuthStore()
const notificationStore = useNotificationStore()

watch(
  () => authStore.token,
  (token) => {
    realtimeClient.connect(token || null)
  },
  { immediate: true }
)

const stopOrderNotifications = realtimeClient.subscribe(['order.updated', 'reconnected'], () => {
  if (authStore.isLoggedIn && !authStore.isInternal) {
    notificationStore.refresh()
  }
})

onBeforeUnmount(() => {
  stopOrderNotifications()
  realtimeClient.disconnect()
})
</script>

<style>
body {
  background-color: #f8f9fa; /* Màu nền xám nhạt cho toàn web */
}
</style>
