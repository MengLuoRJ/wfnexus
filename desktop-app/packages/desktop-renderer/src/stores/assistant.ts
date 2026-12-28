import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AssistantCapture, AssistantResult } from '@wfnexus/desktop-shared/types/desktop.type'
import { ipcAssistantClear, ipcAssistantTrigger } from '@/ipcs'

export const useAssistantStore = defineStore('assistant', () => {
  const busy = ref(false)
  const processing = ref(false)
  const capturing = ref(false)
  const currentCapture = ref<AssistantCapture | null>(null)
  const result = ref<AssistantResult | null>(null)
  const history = ref<AssistantResult[]>([])
  const error = ref<string | null>(null)

  function beginCapture(capture: AssistantCapture): void {
    busy.value = true
    processing.value = true
    capturing.value = false
    currentCapture.value = capture
    result.value = null
    error.value = null
  }

  function finish(next: AssistantResult): void {
    busy.value = false
    processing.value = false
    capturing.value = false
    currentCapture.value = null
    result.value = next
    history.value = [
      next,
      ...history.value.filter((entry) => entry.requestId !== next.requestId),
    ].slice(0, 12)
  }

  function fail(message: string): void {
    busy.value = false
    processing.value = false
    capturing.value = false
    currentCapture.value = null
    error.value = message
  }

  function setMainBusy(value: boolean): void {
    busy.value = value
    if (!value) {
      processing.value = false
      capturing.value = false
    }
  }

  function restore(next: AssistantResult): void {
    result.value = next
    history.value = [
      next,
      ...history.value.filter((entry) => entry.requestId !== next.requestId),
    ].slice(0, 12)
  }

  async function trigger(mode?: 'auto' | 'relic' | 'riven'): Promise<void> {
    if (busy.value) return
    capturing.value = true
    error.value = null
    const response = await ipcAssistantTrigger(mode)
    if (!response.ok) {
      capturing.value = false
      error.value = response.error.message ?? response.error.name
      throw new Error(error.value)
    }
  }

  async function clear(): Promise<void> {
    currentCapture.value = null
    result.value = null
    error.value = null
    processing.value = false
    capturing.value = false
    await ipcAssistantClear()
  }

  return {
    busy,
    processing,
    capturing,
    currentCapture,
    result,
    history,
    error,
    beginCapture,
    finish,
    fail,
    setMainBusy,
    restore,
    trigger,
    clear,
  }
})
