import {
  app,
  desktopCapturer,
  globalShortcut,
  screen,
  systemPreferences,
  type DesktopCapturerSource,
} from 'electron'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import {
  AppError,
  ERRORS,
  normalizeError,
  toErrorDto,
} from '@wfnexus/desktop-shared/errors/app.error'
import type {
  AssistantCapture,
  AssistantHudState,
  AssistantResult,
  CaptureMode,
  HotkeyStatus,
} from '@wfnexus/desktop-shared/types/desktop.type'
import { getSettings, onSettingsChanged, sendHotkeyStatus } from '../settings/settings'
import { gameKeywords, pickBestWindowSource, type WindowProcessInfo } from './matching'
import {
  closeHudWindow,
  getHudWindow,
  presentOnHud,
  restoreOrCreateMainWindow,
  sendToMainWindow,
} from '../window/window'
import { showSystemNotification } from '../notifications/notifications'
import { ipcHandle, invalidArgument } from '../../utils/ipc-util'
import { reportError } from '../logging'

const PROCESS_TIMEOUT_MS = 30_000
const CAPTURE_MODES: CaptureMode[] = ['auto', 'relic', 'riven']
const PROCESS_MAP_TTL_MS = 5_000

interface PickedCaptureSource {
  source: DesktopCapturerSource
  processName: string | null
  matchedBy: 'process' | 'title' | 'portal' | 'screen' | 'fallback'
}

let processMapCache: { at: number; map: Map<string, WindowProcessInfo> } | null = null

let registeredAccelerator: string | null = null
let hotkeyStatus: HotkeyStatus = { accelerator: '', registered: false }
let busy = false
let pendingRequestId: string | null = null
let lastResult: AssistantResult | null = null
let processTimer: NodeJS.Timeout | null = null
let initialized = false
let lastHotkey = ''

function setBusy(value: boolean): void {
  busy = value
  sendToMainWindow('assistant:busy', value)
}

function clearProcessTimer(): void {
  if (processTimer) {
    clearTimeout(processTimer)
    processTimer = null
  }
}

export function getHotkeyStatus(): HotkeyStatus {
  return { ...hotkeyStatus }
}

function registerHotkey(): HotkeyStatus {
  const accelerator = getSettings().assistantHotkey
  if (registeredAccelerator === accelerator && globalShortcut.isRegistered(accelerator)) {
    hotkeyStatus = { accelerator, registered: true }
    sendHotkeyStatus(hotkeyStatus)
    return hotkeyStatus
  }
  if (registeredAccelerator) {
    try {
      globalShortcut.unregister(registeredAccelerator)
    } catch {
      // The previous accelerator may already be released by the OS.
    }
    registeredAccelerator = null
  }
  let registered = false
  let error: string | undefined
  try {
    registered = globalShortcut.register(accelerator, () => {
      void triggerAssistant().catch((value) => reportError(value, 'assistant-hotkey'))
    })
    if (!registered) error = `快捷键 ${accelerator} 注册失败，可能已被其他程序占用。`
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause)
  }
  if (registered) registeredAccelerator = accelerator
  hotkeyStatus = { accelerator, registered, ...(error ? { error } : {}) }
  sendHotkeyStatus(hotkeyStatus)
  return hotkeyStatus
}

function frameSize() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const ratio = display.scaleFactor > 0 ? display.scaleFactor : 1
  const nativeWidth = Math.max(1, Math.round(display.size.width * ratio))
  const nativeHeight = Math.max(1, Math.round(display.size.height * ratio))
  // 1080p-class frames keep OCR fast while game UI text stays readable.
  const scale = Math.min(1, 1920 / nativeWidth, 1080 / nativeHeight)
  return {
    width: Math.max(960, Math.round(nativeWidth * scale)),
    height: Math.max(540, Math.round(nativeHeight * scale)),
  }
}

function runCommand(file: string, args: string[], timeout = 1800): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { timeout, windowsHide: true, encoding: 'utf8', maxBuffer: 2 * 1024 * 1024 },
      (error, stdout) => {
        resolve(error ? '' : stdout)
      },
    )
  })
}

async function loadWindowProcessMap(): Promise<Map<string, WindowProcessInfo>> {
  if (processMapCache && Date.now() - processMapCache.at < PROCESS_MAP_TTL_MS) {
    return processMapCache.map
  }
  const map = new Map<string, WindowProcessInfo>()
  try {
    if (process.platform === 'win32') {
      const script =
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object ProcessName,MainWindowHandle | ConvertTo-Json -Compress'
      const stdout = await runCommand('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        script,
      ])
      if (stdout.trim()) {
        const parsed = JSON.parse(stdout) as unknown
        const entries = Array.isArray(parsed) ? parsed : [parsed]
        for (const entry of entries) {
          if (!entry || typeof entry !== 'object') continue
          const record = entry as { ProcessName?: unknown; MainWindowHandle?: unknown }
          if (typeof record.ProcessName === 'string') {
            map.set(String(record.MainWindowHandle), { processName: record.ProcessName })
          }
        }
      }
    } else if (process.platform === 'linux') {
      const stdout = await runCommand('wmctrl', ['-lp'])
      for (const line of stdout.split(/\r?\n/)) {
        const match = /^(0x[0-9a-f]+)\s+\S+\s+(\d+)\s+/.exec(line.trim())
        if (!match) continue
        const windowId = String(Number.parseInt(match[1]!, 16))
        const pid = Number.parseInt(match[2]!, 10)
        if (!Number.isFinite(pid)) continue
        try {
          const processName = readFileSync(`/proc/${pid}/comm`, 'utf8').trim()
          if (processName) map.set(windowId, { processName })
        } catch {
          // Processes can exit between listing windows and reading /proc.
        }
      }
    }
  } catch {
    // Process lookup is best-effort; title matching still works without it.
  }
  processMapCache = { at: Date.now(), map }
  return map
}

function pickSource(
  sources: DesktopCapturerSource[],
  sourceMode: 'window' | 'screen',
  configuredGameWindow: string,
  processMap: Map<string, WindowProcessInfo>,
): PickedCaptureSource | null {
  const windows = sources.filter((source) => source.id.startsWith('window:'))
  const screens = sources.filter((source) => source.id.startsWith('screen:'))
  if (sourceMode === 'window') {
    const best = pickBestWindowSource(windows, gameKeywords(configuredGameWindow), processMap)
    if (best) {
      return { source: best.source, processName: best.processName, matchedBy: best.matchedBy }
    }
    if (
      process.platform === 'linux' &&
      process.env.XDG_SESSION_TYPE === 'wayland' &&
      windows.length === 1
    ) {
      return { source: windows[0]!, processName: null, matchedBy: 'portal' }
    }
  }
  const primary = screen.getPrimaryDisplay()
  const primaryScreen = screens.find((source) => String(source.display_id) === String(primary.id))
  if (primaryScreen) return { source: primaryScreen, processName: null, matchedBy: 'screen' }
  if (screens[0]) return { source: screens[0], processName: null, matchedBy: 'screen' }
  if (windows[0]) return { source: windows[0], processName: null, matchedBy: 'fallback' }
  return null
}

async function captureFrame(mode: CaptureMode): Promise<AssistantCapture> {
  if (process.platform === 'darwin') {
    const status = systemPreferences.getMediaAccessStatus('screen')
    if (status === 'denied' || status === 'restricted') {
      throw new AppError(ERRORS.CAPTURE_PERMISSION_DENIED, {
        message: '需要“屏幕录制”权限才能识别游戏画面，请在系统设置中授权后重试。',
      })
    }
  }
  const settings = getSettings()
  const size = frameSize()
  let sources: DesktopCapturerSource[]
  try {
    sources = await desktopCapturer.getSources({
      types: ['window', 'screen'],
      thumbnailSize: size,
      fetchWindowIcons: false,
    })
  } catch (cause) {
    throw new AppError(ERRORS.CAPTURE_FAILED, { message: '无法读取屏幕或窗口画面。', cause })
  }
  const processMap =
    settings.captureSource === 'window'
      ? await loadWindowProcessMap()
      : new Map<string, WindowProcessInfo>()
  const picked = pickSource(
    sources,
    settings.captureSource,
    settings.assistantGameWindow,
    processMap,
  )
  if (!picked) {
    throw new AppError(ERRORS.CAPTURE_NO_SOURCE, { message: '没有找到可捕获的游戏窗口或屏幕。' })
  }
  const source = picked.source
  const thumbnail = source.thumbnail
  if (!thumbnail || thumbnail.isEmpty()) {
    throw new AppError(ERRORS.CAPTURE_EMPTY_FRAME, {
      message: '捕获到的画面为空，请确认游戏窗口没有最小化。',
    })
  }
  const capturedSize = thumbnail.getSize()
  if (process.env.WFNEXUS_DEBUG_CAPTURE === '1') {
    try {
      const { writeFileSync } = await import('node:fs')
      const { join } = await import('node:path')
      writeFileSync(join(app.getPath('userData'), 'last-capture.png'), thumbnail.toPNG())
    } catch {
      // Debug capture output must never break recognition.
    }
  }
  const sourceLabel = picked.processName
    ? `${source.name} · ${picked.processName}`
    : source.name || 'Unknown source'
  return {
    requestId: randomUUID(),
    mode,
    sourceName: sourceLabel,
    capturedAt: new Date().toISOString(),
    width: capturedSize.width,
    height: capturedSize.height,
    dataUrl: thumbnail.toDataURL(),
  }
}

export async function triggerAssistant(mode?: CaptureMode): Promise<true> {
  if (mode !== undefined && !CAPTURE_MODES.includes(mode)) invalidArgument('Invalid capture mode.')
  if (busy) return true
  setBusy(true)
  try {
    const capture = await captureFrame(mode ?? getSettings().captureMode)
    pendingRequestId = capture.requestId
    lastResult = null
    clearProcessTimer()
    processTimer = setTimeout(() => {
      pendingRequestId = null
      setBusy(false)
      showSystemNotification('识图超时', '本次识别没有及时完成，请再按一次快捷键重试。')
    }, PROCESS_TIMEOUT_MS)
    sendToMainWindow('assistant:capture', capture)
    return true
  } catch (value) {
    setBusy(false)
    const error = normalizeError(value)
    const dto = toErrorDto(error)
    reportError(error, 'assistant-trigger')
    sendToMainWindow('assistant:error', dto)
    showSystemNotification('识图失败', dto.message ?? dto.name)
    throw error
  }
}

function presentResult(value: unknown): true {
  if (!value || typeof value !== 'object') invalidArgument('Assistant result must be an object.')
  const result = value as AssistantResult
  if (
    typeof result.requestId !== 'string' ||
    !pendingRequestId ||
    result.requestId !== pendingRequestId
  ) {
    invalidArgument('Assistant result does not match the pending capture.')
  }
  if (result.scene !== 'relic' && result.scene !== 'riven' && result.scene !== 'unknown') {
    invalidArgument('Invalid assistant scene.')
  }
  clearProcessTimer()
  pendingRequestId = null
  lastResult = result
  setBusy(false)
  presentOnHud('assistant:result', result)
  return true
}

function getHudState(): AssistantHudState {
  return {
    visible: getHudWindow()?.isVisible() ?? false,
    result: lastResult,
    busy,
    hotkey: getHotkeyStatus(),
  }
}

function openResultDetail(requestId: string): true {
  if (typeof requestId !== 'string' || !requestId) invalidArgument('Request id is required.')
  closeHudWindow()
  void restoreOrCreateMainWindow(true)
    .then(() => sendToMainWindow('assistant:open-detail', requestId))
    .catch((error) => reportError(error, 'assistant-open-detail'))
  return true
}

function clearResult(): true {
  clearProcessTimer()
  pendingRequestId = null
  lastResult = null
  closeHudWindow()
  setBusy(false)
  return true
}

export function initAssistantModule(): void {
  if (initialized) return
  initialized = true
  lastHotkey = getSettings().assistantHotkey
  registerHotkey()
  onSettingsChanged((settings) => {
    if (settings.assistantHotkey !== lastHotkey) {
      lastHotkey = settings.assistantHotkey
      registerHotkey()
    }
  })
  ipcHandle('assistant:get-hud-state', () => getHudState(), { source: 'renderer' })
  ipcHandle('assistant:trigger', (mode) => triggerAssistant(mode as CaptureMode | undefined), {
    source: 'main',
  })
  ipcHandle('assistant:present', (result) => presentResult(result), { source: 'renderer' })
  ipcHandle('assistant:clear', () => clearResult(), { source: 'main' })
  ipcHandle('assistant:open-detail', (id) => openResultDetail(id as string), { source: 'hud' })
  ipcHandle(
    'assistant:close-hud',
    () => {
      closeHudWindow()
      return true
    },
    { source: 'hud' },
  )
}

export function disposeAssistantModule(): void {
  clearProcessTimer()
  if (registeredAccelerator) {
    try {
      globalShortcut.unregister(registeredAccelerator)
    } catch {
      // Ignore shutdown cleanup errors.
    }
    registeredAccelerator = null
  }
  initialized = false
}

// The settings listener expects the previous snapshot as its second argument.
export function getLastAssistantResult(): AssistantResult | null {
  return lastResult
}
