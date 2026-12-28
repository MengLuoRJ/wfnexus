import { contextBridge } from 'electron'
import type { AppErrorDto } from '@wfnexus/desktop-shared/errors/app.error'
import type {
  DesktopApi,
  NotificationLiveContext,
  NotificationOpenPayload,
  NotificationScheduleEntry,
  AssistantCapture,
  AssistantResult,
  AssistantHudState,
  AppSettings,
  HotkeyStatus,
  UpdaterStatus,
  WindowStatus,
  NotificationDeviceInfo,
  AppInfo,
  AuthTokenState,
} from '@wfnexus/desktop-shared/types/desktop.type'
import { invoke, subscribeTyped } from './ipc-common'

const api: DesktopApi = {
  app: {
    getInfo: () => invoke<AppInfo>('app:get-info'),
    openExternal: (url) => invoke<true>('app:open-external', url),
    openDataDir: () => invoke<true>('app:open-data-dir'),
  },
  window: {
    getStatus: () => invoke<WindowStatus>('window:get-status'),
    minimize: () => invoke<WindowStatus>('window:minimize'),
    toggleMaximize: () => invoke<WindowStatus>('window:toggle-maximize'),
    hide: () => invoke<WindowStatus>('window:hide'),
    show: () => invoke<WindowStatus>('window:show'),
    ready: () => invoke<WindowStatus>('window:ready'),
    setTitleBarTheme: (dark) => invoke<true>('window:set-titlebar-theme', dark),
    onStatus: (listener) => subscribeTyped<WindowStatus>('window:status', listener),
    onNavigate: (listener) => subscribeTyped<string>('window:navigate', listener),
  },
  settings: {
    getSnapshot: () => invoke<AppSettings>('settings:get-snapshot'),
    update: (patch) => invoke<AppSettings>('settings:update', patch),
    onChanged: (listener) => subscribeTyped<AppSettings>('settings:changed', listener),
    onHotkeyStatus: (listener) => subscribeTyped<HotkeyStatus>('settings:hotkey-status', listener),
  },
  auth: {
    getToken: () => invoke<AuthTokenState>('auth:get-token'),
    setToken: (token) => invoke<AuthTokenState>('auth:set-token', token),
    clearToken: () => invoke<AuthTokenState>('auth:clear-token'),
  },
  notifications: {
    getDeviceInfo: () => invoke<NotificationDeviceInfo>('notifications:get-device-info'),
    configure: (context) => invoke<NotificationLiveContext>('notifications:configure', context),
    show: (title, body, link = null) => invoke<true>('notifications:show', title, body, link),
    replaceSchedule: (items: NotificationScheduleEntry[]) =>
      invoke<number>('notifications:replace-schedule', items),
    setBadge: (count) => invoke<true>('notifications:set-badge', count),
    onLive: (listener) => subscribeTyped<unknown>('notifications:live', listener),
    onOpen: (listener) => subscribeTyped<NotificationOpenPayload>('notifications:open', listener),
    onScheduleFired: (listener) =>
      subscribeTyped<NotificationOpenPayload>('notifications:schedule-fired', listener),
  },
  assistant: {
    getHudState: () => invoke<AssistantHudState>('assistant:get-hud-state'),
    trigger: (mode) => invoke<true>('assistant:trigger', mode),
    present: (result) => invoke<true>('assistant:present', result),
    clear: () => invoke<true>('assistant:clear'),
    closeHud: () => invoke<true>('assistant:close-hud'),
    openDetail: (requestId) => invoke<true>('assistant:open-detail', requestId),
    onCapture: (listener) => subscribeTyped<AssistantCapture>('assistant:capture', listener),
    onResult: (listener) => subscribeTyped<AssistantResult>('assistant:result', listener),
    onBusy: (listener) => subscribeTyped<boolean>('assistant:busy', listener),
    onError: (listener) => subscribeTyped<AppErrorDto>('assistant:error', listener),
    onOpenDetail: (listener) => subscribeTyped<string>('assistant:open-detail', listener),
  },
  updater: {
    getStatus: () => invoke<UpdaterStatus>('updater:get-status'),
    check: () => invoke<UpdaterStatus>('updater:check'),
    download: () => invoke<UpdaterStatus>('updater:download'),
    install: () => invoke<true>('updater:install'),
    onStatus: (listener) => subscribeTyped<UpdaterStatus>('updater:status', listener),
  },
}

contextBridge.exposeInMainWorld('wfnexus', api)
