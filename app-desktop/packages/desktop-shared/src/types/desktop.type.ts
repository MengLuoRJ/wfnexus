import type { AppErrorDto, IpcResult } from '../errors/app.error'

export type AppRealm = 'global' | 'cn'
export type AppGlobalLocale = 'zh-CN' | 'en-US'
export type AppThemePreference = 'system' | 'dark' | 'light'
export type CaptureMode = 'auto' | 'relic' | 'riven'
export type CaptureSource = 'window' | 'screen'

export interface AppSettings {
  realm: AppRealm
  locale: AppGlobalLocale
  theme: AppThemePreference
  closeToTray: boolean
  autoLaunch: boolean
  notificationsEnabled: boolean
  assistantHotkey: string
  captureMode: CaptureMode
  captureSource: CaptureSource
  assistantGameWindow: string
}

export interface AppInfo {
  name: string
  version: string
  platform: 'win32' | 'darwin' | 'linux'
  arch: string
  isPackaged: boolean
  portable: boolean
  dataDir: string
  logsDir: string
  apiBaseUrl: string
  locale: string
  hostname: string
  osVersion: string
}

export interface WindowStatus {
  maximized: boolean
  minimized: boolean
  visible: boolean
  fullscreen: boolean
  focused: boolean
}

export interface HotkeyStatus {
  accelerator: string
  registered: boolean
  error?: string
}

export interface AuthTokenState {
  token: string | null
  persisted: boolean
}

export interface NotificationDeviceInfo {
  platform: 'desktop'
  name: string
  osName: string
  osVersion: string
  appVersion: string
}

export interface NotificationLiveContext {
  realm: AppRealm
  userId: string | null
  enabled: boolean
  deviceId: string | null
}

export interface NotificationScheduleEntry {
  key: string
  triggerAt: string
  title: string
  body: string
  link: string | null
}

export interface AssistantCapture {
  requestId: string
  mode: CaptureMode
  sourceName: string
  capturedAt: string
  width: number
  height: number
  dataUrl: string
}

export interface AssistantOcrLine {
  text: string
  score: number
  x: number
  y: number
  width: number
  height: number
}

export type AssistantScene = 'relic' | 'riven' | 'unknown'

export interface AssistantRelicItem {
  rawText: string
  name: string | null
  matched: boolean
  confidence: number
  entityId?: string | null
  iconUrl?: string | null
  ducats?: number | null
  platinum?: number | null
  priceStatus?: 'ok' | 'no-data' | 'error' | 'unsupported'
  candidates?: string[]
}

export interface AssistantRivenInfo {
  weaponRaw: string | null
  weaponName: string | null
  weaponMatched: boolean
  polarity: string | null
  rank: number | null
  stats: Array<{ rawText: string; value: number | null; name: string | null }>
}

export interface AssistantResult {
  requestId: string
  scene: AssistantScene
  mode: CaptureMode
  capturedAt: string
  processedAt: string
  durationMs: number
  sourceName: string
  realm: AppRealm
  ocrText: string
  lines: AssistantOcrLine[]
  relic?: { items: AssistantRelicItem[] }
  riven?: AssistantRivenInfo
  message?: string
}

export interface AssistantHudState {
  visible: boolean
  result: AssistantResult | null
  busy: boolean
  hotkey: HotkeyStatus
}

export type UpdaterStatusKind =
  | 'idle'
  | 'disabled'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'

export interface UpdaterStatus {
  kind: UpdaterStatusKind
  currentVersion: string
  latestVersion?: string
  percent?: number
  message?: string
  portable: boolean
}

export interface NotificationOpenPayload {
  link: string | null
}

export interface DesktopApi {
  app: {
    getInfo(): Promise<IpcResult<AppInfo>>
    openExternal(url: string): Promise<IpcResult<true>>
    openDataDir(): Promise<IpcResult<true>>
  }
  window: {
    getStatus(): Promise<IpcResult<WindowStatus>>
    minimize(): Promise<IpcResult<WindowStatus>>
    toggleMaximize(): Promise<IpcResult<WindowStatus>>
    hide(): Promise<IpcResult<WindowStatus>>
    show(): Promise<IpcResult<WindowStatus>>
    ready(): Promise<IpcResult<WindowStatus>>
    setTitleBarTheme(dark: boolean): Promise<IpcResult<true>>
    onStatus(listener: (status: WindowStatus) => void): () => void
    onNavigate(listener: (path: string) => void): () => void
  }
  settings: {
    getSnapshot(): Promise<IpcResult<AppSettings>>
    update(patch: Partial<AppSettings>): Promise<IpcResult<AppSettings>>
    onChanged(listener: (settings: AppSettings) => void): () => void
    onHotkeyStatus(listener: (status: HotkeyStatus) => void): () => void
  }
  auth: {
    getToken(): Promise<IpcResult<AuthTokenState>>
    setToken(token: string): Promise<IpcResult<AuthTokenState>>
    clearToken(): Promise<IpcResult<AuthTokenState>>
  }
  notifications: {
    getDeviceInfo(): Promise<IpcResult<NotificationDeviceInfo>>
    configure(context: NotificationLiveContext): Promise<IpcResult<NotificationLiveContext>>
    show(title: string, body: string, link?: string | null): Promise<IpcResult<true>>
    replaceSchedule(items: NotificationScheduleEntry[]): Promise<IpcResult<number>>
    setBadge(count: number): Promise<IpcResult<true>>
    onLive(listener: (notification: unknown) => void): () => void
    onOpen(listener: (payload: NotificationOpenPayload) => void): () => void
    onScheduleFired(listener: (payload: NotificationOpenPayload) => void): () => void
  }
  assistant: {
    getHudState(): Promise<IpcResult<AssistantHudState>>
    trigger(mode?: CaptureMode): Promise<IpcResult<true>>
    present(result: AssistantResult): Promise<IpcResult<true>>
    clear(): Promise<IpcResult<true>>
    closeHud(): Promise<IpcResult<true>>
    openDetail(requestId: string): Promise<IpcResult<true>>
    onCapture(listener: (capture: AssistantCapture) => void): () => void
    onResult(listener: (result: AssistantResult) => void): () => void
    onBusy(listener: (busy: boolean) => void): () => void
    onError(listener: (error: AppErrorDto) => void): () => void
    onOpenDetail(listener: (requestId: string) => void): () => void
  }
  updater: {
    getStatus(): Promise<IpcResult<UpdaterStatus>>
    check(): Promise<IpcResult<UpdaterStatus>>
    download(): Promise<IpcResult<UpdaterStatus>>
    install(): Promise<IpcResult<true>>
    onStatus(listener: (status: UpdaterStatus) => void): () => void
  }
}

export type { AppErrorDto, IpcResult }
