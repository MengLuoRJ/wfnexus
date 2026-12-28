<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables/useToast'
import { failedAssistantResult, processAssistantCapture } from '@/lib/assistant'
import { getActiveContentLang, getActiveRealm } from '@/lib/app-context'
import {
  ipcAssistantOnBusy,
  ipcAssistantOnCapture,
  ipcAssistantOnError,
  ipcAssistantOnOpenDetail,
  ipcAssistantPresent,
} from '@/ipcs'
import { useAssistantStore } from '@/stores/assistant'

const { t } = useI18n()
const toast = useToast()
const router = useRouter()
const assistant = useAssistantStore()
const stops: Array<() => void> = []

async function handleCapture(capture: Parameters<typeof processAssistantCapture>[0]) {
  const realm = getActiveRealm()
  const lang = getActiveContentLang()
  assistant.beginCapture(capture)
  let result
  try {
    result = await processAssistantCapture(capture, realm, lang)
  } catch (error) {
    console.error('[assistant] recognition failed', error)
    result = failedAssistantResult(capture, realm)
    toast.add({
      color: 'error',
      title: t('assistant.captureFailed'),
      description: t('assistant.ocrFailedHint'),
    })
  }
  assistant.finish(result)
  const presented = await ipcAssistantPresent(result)
  if (!presented.ok) {
    assistant.fail(presented.error.message ?? presented.error.name)
    toast.add({
      color: 'error',
      title: t('assistant.captureFailed'),
      description: presented.error.message,
    })
  }
}

onMounted(() => {
  stops.push(
    ipcAssistantOnBusy((busy) => assistant.setMainBusy(busy)),
    ipcAssistantOnError((error) => {
      const message = error.message ?? error.name
      assistant.fail(message)
      toast.add({ color: 'error', title: t('assistant.captureFailed'), description: message })
    }),
    ipcAssistantOnCapture((capture) => {
      void handleCapture(capture)
    }),
    ipcAssistantOnOpenDetail((requestId) => {
      const found =
        assistant.history.find((entry) => entry.requestId === requestId) ?? assistant.result
      if (found) assistant.restore(found)
      void router.push('/assistant')
    }),
  )
})

onBeforeUnmount(() => {
  for (const stop of stops.splice(0)) stop()
})
</script>

<template>
  <span class="hidden" aria-hidden="true" />
</template>
