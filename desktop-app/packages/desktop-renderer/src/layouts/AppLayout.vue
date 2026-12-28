<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { RouterView, useRouter } from 'vue-router'
import AppSidebar from './components/AppSidebar.vue'
import AppTitleBar from './components/AppTitleBar.vue'
import NotificationBridge from '@/components/NotificationBridge.vue'
import AssistantBridge from '@/components/AssistantBridge.vue'
import UpdateBanner from '@/components/UpdateBanner.vue'
import { ipcWindowOnNavigate, ipcWindowReady } from '@/ipcs'
import { useAppStore } from '@/stores/app'

const router = useRouter()
const appStore = useAppStore()
let stopNavigate: (() => void) | null = null

onMounted(async () => {
  void appStore.initialize()
  await ipcWindowReady()
  stopNavigate = ipcWindowOnNavigate((path) => {
    void router.push(path)
  })
})

onBeforeUnmount(() => {
  stopNavigate?.()
  stopNavigate = null
})
</script>

<template>
  <div class="flex h-full min-h-0 bg-default text-default" :class="`platform-${appStore.platform}`">
    <AppSidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <AppTitleBar />
      <UpdateBanner />
      <main class="wf-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div class="mx-auto flex h-full min-h-0 w-full max-w-[1600px] flex-col px-5 py-4">
          <RouterView v-slot="{ Component }">
            <component :is="Component" />
          </RouterView>
        </div>
      </main>
    </div>
    <NotificationBridge />
    <AssistantBridge />
  </div>
</template>
