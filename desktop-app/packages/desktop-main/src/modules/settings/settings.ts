import Store from 'electron-store'
import { z } from 'zod'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import type { AppSettings } from '@wfnexus/desktop-shared/types/desktop.type'
import { getApplicationPaths } from '../app/paths'
import { ipcHandle, invalidArgument } from '../../utils/ipc-util'
import { getMainWebContents, sendToMainWindow } from '../window/window'
import { reportError } from '../logging'

const settingsSchema = z
  .object({
    realm: z.enum(['global', 'cn']),
    locale: z.enum(['zh-CN', 'en-US']),
    theme: z.enum(['system', 'dark', 'light']),
    closeToTray: z.boolean(),
    autoLaunch: z.boolean(),
    notificationsEnabled: z.boolean(),
    assistantHotkey: z.string().trim().min(1).max(48),
    captureMode: z.enum(['auto', 'relic', 'riven']),
    captureSource: z.enum(['window', 'screen']),
    assistantGameWindow: z.string().trim().min(1).max(120),
  })
  .strict()

const settingsPatchSchema = settingsSchema.partial().strict()

export const DEFAULT_SETTINGS: AppSettings = {
  realm: 'global',
  locale: 'zh-CN',
  theme: 'system',
  closeToTray: true,
  autoLaunch: false,
  notificationsEnabled: true,
  assistantHotkey: 'F5',
  captureMode: 'auto',
  captureSource: 'window',
  assistantGameWindow: 'Warframe, WF, 星际战甲',
}

let store: Store<AppSettings> | null = null
let current: AppSettings = { ...DEFAULT_SETTINGS }
const listeners = new Set<(settings: AppSettings) => void>()

function cloneSettings(settings: AppSettings): AppSettings {
  return { ...settings }
}

export function getSettings(): AppSettings {
  return cloneSettings(current)
}

export function onSettingsChanged(listener: (settings: AppSettings) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function loadSettings(): AppSettings {
  if (!store) return { ...DEFAULT_SETTINGS }
  const raw = store.store as unknown
  const parsed = settingsSchema.safeParse(raw)
  if (parsed.success) return parsed.data
  reportError(parsed.error, 'settings-load')
  return { ...DEFAULT_SETTINGS }
}

function persist(next: AppSettings): void {
  if (!store) return
  try {
    store.store = next
  } catch (cause) {
    throw new AppError(ERRORS.SETTINGS_STORAGE_FAILED, { cause })
  }
}

function broadcast(next: AppSettings): void {
  const payload = cloneSettings(next)
  getMainWebContents()?.send('settings:changed', payload)
  for (const listener of listeners) listener(payload)
}

export function initSettingsModule(): void {
  const { dataDir } = getApplicationPaths()
  try {
    store = new Store<AppSettings>({
      name: 'settings',
      cwd: dataDir,
      defaults: DEFAULT_SETTINGS,
      accessPropertiesByDotNotation: false,
      clearInvalidConfig: true,
    })
  } catch (cause) {
    throw new AppError(ERRORS.SETTINGS_STORAGE_FAILED, { cause })
  }
  current = loadSettings()
  const normalized = settingsSchema.parse(current)
  if (JSON.stringify(normalized) !== JSON.stringify(store.store)) persist(normalized)
  current = normalized

  ipcHandle('settings:get-snapshot', () => getSettings(), { source: 'main' })
  ipcHandle(
    'settings:update',
    (patch) => {
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        invalidArgument('Settings patch must be an object.')
      }
      const parsed = settingsPatchSchema.safeParse(patch)
      if (!parsed.success) {
        throw new AppError(ERRORS.SETTINGS_INVALID, { message: parsed.error.issues[0]?.message })
      }
      const next = { ...current, ...parsed.data }
      // Re-validate the merged object so cross-field rules cannot be bypassed by a partial patch.
      settingsSchema.parse(next)
      persist(next)
      current = next
      broadcast(next)
      return getSettings()
    },
    { source: 'main' },
  )
}

export function sendHotkeyStatus(status: {
  accelerator: string
  registered: boolean
  error?: string
}): void {
  sendToMainWindow('settings:hotkey-status', status)
}
