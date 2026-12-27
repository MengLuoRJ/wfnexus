import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { NotificationItemDto } from '@/api/notifications'

export interface ToastNotification {
  item: NotificationItemDto
  receivedAt: number
}

const MAX_TOASTS = 5

export const useNotificationsStore = defineStore('notifications', () => {
  const unreadCount = ref(0)
  const sseConnected = ref(false)
  const toasts = ref<ToastNotification[]>([])
  const timers = new Map<string, number>()

  function clearToastTimers() {
    for (const timer of timers.values()) window.clearTimeout(timer)
    timers.clear()
  }

  function setUnreadCount(count: number) {
    unreadCount.value = Math.max(0, count)
  }

  function incrementUnread() {
    unreadCount.value += 1
  }

  function decrementUnread() {
    unreadCount.value = Math.max(0, unreadCount.value - 1)
  }

  function setSseConnected(connected: boolean) {
    sseConnected.value = connected
  }

  function dismissToast(id: string) {
    const timer = timers.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timers.delete(id)
    }
    toasts.value = toasts.value.filter((toast) => toast.item.id !== id)
  }

  function enqueueToast(item: NotificationItemDto, autoDismissMs = 8000) {
    dismissToast(item.id)
    toasts.value = [{ item, receivedAt: Date.now() }, ...toasts.value].slice(0, MAX_TOASTS)
    if (autoDismissMs > 0) {
      const timer = window.setTimeout(() => dismissToast(item.id), autoDismissMs)
      timers.set(item.id, timer)
    }
  }

  function reset() {
    clearToastTimers()
    toasts.value = []
    unreadCount.value = 0
    sseConnected.value = false
  }

  return {
    unreadCount,
    sseConnected,
    toasts,
    setUnreadCount,
    incrementUnread,
    decrementUnread,
    setSseConnected,
    dismissToast,
    enqueueToast,
    reset,
  }
})
