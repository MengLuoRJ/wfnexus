import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type {
  AppInfo,
  HotkeyStatus,
  UpdaterStatus,
} from '@wfnexus/desktop-shared/types/desktop.type'
import {
  ipcAppGetInfo,
  ipcAssistantGetHudState,
  ipcSettingsOnHotkeyStatus,
  ipcUpdaterGetStatus,
  ipcUpdaterOnStatus,
} from '@/ipcs'

export const useAppStore = defineStore('app', () => {
  const info = ref<AppInfo | null>(null)
  const hotkey = ref<HotkeyStatus>({ accelerator: 'F5', registered: false })
  const updater = ref<UpdaterStatus | null>(null)
  let initialized = false

  const platform = computed(() => info.value?.platform ?? 'win32')
  const isMac = computed(() => platform.value === 'darwin')
  const hotkeyLabel = computed(() => hotkey.value.accelerator || 'F5')

  async function initialize(): Promise<void> {
    if (initialized) return
    initialized = true
    ipcSettingsOnHotkeyStatus((status) => {
      hotkey.value = status
    })
    ipcUpdaterOnStatus((status) => {
      updater.value = status
    })
    const [infoResult, hudResult, updaterResult] = await Promise.all([
      ipcAppGetInfo(),
      ipcAssistantGetHudState(),
      ipcUpdaterGetStatus(),
    ])
    if (infoResult.ok) info.value = infoResult.data
    if (hudResult.ok) hotkey.value = hudResult.data.hotkey
    if (updaterResult.ok) updater.value = updaterResult.data
  }

  return { info, hotkey, updater, platform, isMac, hotkeyLabel, initialize }
})
