<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables/useToast'
import { ipcAssistantTrigger } from '@/ipcs'
import { useAppStore } from '@/stores/app'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const appStore = useAppStore()

const title = computed(() =>
  route.meta.titleKey ? t(route.meta.titleKey as string) : t('app.name'),
)

async function quickCapture() {
  const result = await ipcAssistantTrigger()
  if (!result.ok) {
    toast.add({
      color: 'error',
      title: t('assistant.captureFailed'),
      description: result.error.message ?? result.error.name,
    })
  }
}
</script>

<template>
  <header
    class="wf-drag flex h-10 shrink-0 items-center border-b border-default bg-default/95"
    :class="appStore.isMac ? 'pl-3 pr-3' : 'pl-2 pr-[148px]'">
    <div class="wf-no-drag flex items-center gap-0.5">
      <UButton
        icon="i-tabler-arrow-left"
        color="neutral"
        variant="ghost"
        size="xs"
        :aria-label="t('titlebar.back')"
        :title="t('titlebar.back')"
        @click="router.back()" />
      <UButton
        icon="i-tabler-arrow-right"
        color="neutral"
        variant="ghost"
        size="xs"
        :aria-label="t('titlebar.forward')"
        :title="t('titlebar.forward')"
        @click="router.forward()" />
    </div>
    <span class="ml-2 min-w-0 truncate text-[13px] font-medium text-default">{{ title }}</span>
    <div class="wf-no-drag ml-auto flex shrink-0 items-center gap-1">
      <UButton
        icon="i-tabler-scan-eye"
        color="primary"
        variant="soft"
        size="xs"
        @click="quickCapture">
        <span class="hidden xl:inline">
          {{ t('titlebar.quickCapture', { hotkey: appStore.hotkeyLabel }) }}
        </span>
        <span class="xl:hidden">{{ appStore.hotkeyLabel }}</span>
      </UButton>
      <UButton
        icon="i-tabler-settings"
        color="neutral"
        variant="ghost"
        size="xs"
        :aria-label="t('nav.settings')"
        :title="t('nav.settings')"
        @click="router.push('/settings')">
        {{ t('nav.settings') }}
      </UButton>
    </div>
  </header>
</template>
