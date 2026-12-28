<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { markNotificationRead } from '@/api/notifications'
import { openNotificationLink } from '@/lib/notificationNav'
import { useNotificationsStore, type ToastNotification } from '@/stores/notifications'

const { t } = useI18n()
const router = useRouter()
const queryClient = useQueryClient()
const store = useNotificationsStore()

function openToast(toast: ToastNotification): void {
  const item = toast.item
  store.dismissToast(item.id)
  if (!item.read) {
    store.decrementUnread()
    void markNotificationRead(item.id, true)
      .then(() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: ['notifications', item.realm] }),
          queryClient.invalidateQueries({ queryKey: ['notifications-unread', item.realm] }),
        ]),
      )
      .catch(() => undefined)
  }
  if (item.link) openNotificationLink(router, item.link)
}
</script>

<template>
  <div
    class="pointer-events-none fixed top-20 right-4 z-[60] flex w-[min(92vw,380px)] flex-col gap-2"
    aria-live="polite"
    data-testid="in-page-notifications"
  >
    <TransitionGroup name="notification-toast">
      <div
        v-for="toast in store.toasts"
        :key="toast.item.id"
        class="pointer-events-auto overflow-hidden rounded-xl border border-default bg-default shadow-xl"
        role="status"
        data-testid="in-page-notification"
      >
        <div class="flex items-start gap-2.5 p-3">
          <span class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <UIcon name="i-tabler-bell" class="size-4" />
          </span>
          <UButton
            type="button"
            variant="ghost"
            color="neutral"
            block
            class="min-w-0 flex-1 justify-start p-0 text-left font-normal focus-visible:outline-none"
            @click="openToast(toast)"
          >
            <span class="min-w-0">
              <span class="block truncate text-sm font-semibold text-highlighted">{{ toast.item.title }}</span>
              <span class="mt-0.5 line-clamp-3 block text-xs leading-5 text-muted">{{ toast.item.body }}</span>
            </span>
          </UButton>
          <UButton
            type="button"
            variant="ghost"
            color="neutral"
            size="xs"
            square
            icon="i-tabler-x"
            :aria-label="t('notifications.dismiss')"
            @click="store.dismissToast(toast.item.id)"
          />
        </div>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.notification-toast-enter-active,
.notification-toast-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.notification-toast-enter-from,
.notification-toast-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
