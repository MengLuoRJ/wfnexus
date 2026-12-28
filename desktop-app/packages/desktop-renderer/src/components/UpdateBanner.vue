<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables/useToast'
import { ipcUpdaterDownload, ipcUpdaterInstall } from '@/ipcs'
import { useAppStore } from '@/stores/app'

const { t } = useI18n()
const toast = useToast()
const appStore = useAppStore()

const status = computed(() => appStore.updater)
const visible = computed(
  () =>
    status.value?.kind === 'available' ||
    status.value?.kind === 'downloading' ||
    status.value?.kind === 'downloaded',
)

async function download() {
  const result = await ipcUpdaterDownload()
  if (!result.ok)
    toast.add({
      color: 'error',
      title: t('settings.updateError', { message: result.error.message ?? result.error.name }),
    })
}

async function install() {
  const result = await ipcUpdaterInstall()
  if (!result.ok)
    toast.add({
      color: 'error',
      title: t('settings.updateError', { message: result.error.message ?? result.error.name }),
    })
}
</script>

<template>
  <div
    v-if="visible && status"
    class="flex h-9 shrink-0 items-center gap-3 border-b border-primary/25 bg-primary/10 px-4 text-xs">
    <UIcon name="i-tabler-download" class="size-4 shrink-0 text-primary" />
    <span class="min-w-0 flex-1 truncate text-default">
      <template v-if="status.kind === 'available'">
        {{ t('settings.updateAvailable', { version: status.latestVersion ?? '' }) }}
      </template>
      <template v-else-if="status.kind === 'downloading'">
        {{ t('settings.updateDownloading', { percent: status.percent ?? 0 }) }}
      </template>
      <template v-else>
        {{ t('settings.updateDownloaded') }}
      </template>
    </span>
    <UButton
      v-if="status.kind === 'available'"
      size="xs"
      color="primary"
      variant="solid"
      @click="download">
      {{ t('updates.download') }}
    </UButton>
    <UButton
      v-else-if="status.kind === 'downloaded'"
      size="xs"
      color="primary"
      variant="solid"
      @click="install">
      {{ t('updates.install') }}
    </UButton>
  </div>
</template>
