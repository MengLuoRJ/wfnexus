import { app, BrowserWindow, screen, shell, type WebContents } from 'electron'
import { join } from 'node:path'
import { applicationTarget, isTrustedRendererUrl, rendererUrl } from './origin'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import type { WindowStatus } from '@wfnexus/desktop-shared/types/desktop.type'
import { reportError } from '../logging'
import { isAppQuitting } from '../app/lifecycle'
import { resolveResourcePath } from '../app/paths'
import { DEV_SERVER_URL, IS_DEV } from '../../utils/dev'

const developmentUrl =
  DEV_SERVER_URL || (import.meta.env.DEV ? import.meta.env.VITE_DEV_SERVER_URL : undefined)

let mainWindow: BrowserWindow | null = null
let hudWindow: BrowserWindow | null = null
let creation: Promise<BrowserWindow> | undefined
let mainReady = false
let mainLoaded = false
let hudReady = false
let startHidden = process.argv.includes('--hidden')
let closeToTray = true
let pendingHudPayload: { channel: string; payload: unknown } | null = null
let hudShowRequested = false

interface QueuedMessage {
  channel: string
  args: unknown[]
}
const queue: QueuedMessage[] = []
const readyListeners = new Set<() => void>()

export function setCloseToTrayPreference(value: boolean): void {
  closeToTray = value
}

export function getMainWindow(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null
}

export function getHudWindow(): BrowserWindow | null {
  return hudWindow && !hudWindow.isDestroyed() ? hudWindow : null
}

export function getMainWebContents(): WebContents | null {
  return getMainWindow()?.webContents ?? null
}

export function getWindowStatus(): WindowStatus {
  const window = getMainWindow()
  return {
    maximized: window?.isMaximized() ?? false,
    minimized: window?.isMinimized() ?? false,
    visible: window?.isVisible() ?? false,
    fullscreen: window?.isFullScreen() ?? false,
    focused: window?.isFocused() ?? false,
  }
}

function publishStatus(): void {
  getMainWebContents()?.send('window:status', getWindowStatus())
}

export function onWindowReady(listener: () => void): () => void {
  readyListeners.add(listener)
  return () => readyListeners.delete(listener)
}

export function isMainWindowReady(): boolean {
  return mainReady && getMainWindow() !== null
}

export function markWindowReady(): WindowStatus {
  const window = getMainWindow()
  if (!window) throw new AppError(ERRORS.WINDOW_NOT_READY)
  if (!mainReady) {
    mainReady = true
    for (const item of queue.splice(0)) {
      if (!window.webContents.isDestroyed()) window.webContents.send(item.channel, ...item.args)
    }
    for (const listener of readyListeners) listener()
    publishStatus()
  }
  return getWindowStatus()
}

export function sendToMainWindow(channel: string, ...args: unknown[]): void {
  const window = getMainWindow()
  // Once the page has finished loading, preload listeners exist even if the
  // renderer's explicit ready handshake was missed or delayed.
  if (window && (mainReady || mainLoaded)) {
    window.webContents.send(channel, ...args)
    return
  }
  if (queue.length >= 64) queue.shift()
  queue.push({ channel, args })
}

export function rendererBaseUrl(): string {
  return applicationTarget(developmentUrl)
}

function preloadPath(): string {
  return join(app.getAppPath(), 'packages', 'desktop-preload', 'dist', 'index.cjs')
}

function handleNavigation(window: BrowserWindow, target: string): void {
  const base = target.split('#')[0]
  window.webContents.on('will-navigate', (event, url) => {
    if (url.split('#')[0] !== base) event.preventDefault()
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
}

async function createMainWindow(): Promise<BrowserWindow> {
  let window: BrowserWindow
  try {
    window = new BrowserWindow({
      title: 'WFNexus',
      show: false,
      width: 1280,
      height: 800,
      minWidth: 1000,
      minHeight: 700,
      autoHideMenuBar: true,
      backgroundColor: '#0b0f17',
      icon: resolveResourcePath('icon.png'),
      ...(process.platform === 'darwin'
        ? {
            titleBarStyle: 'hiddenInset' as const,
            trafficLightPosition: { x: 16, y: 14 },
          }
        : {
            titleBarStyle: 'hidden' as const,
            titleBarOverlay: { color: '#0b0f17', symbolColor: '#c7d2e4', height: 40 },
          }),
      webPreferences: {
        preload: preloadPath(),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    })
  } catch (cause) {
    throw new AppError(ERRORS.WINDOW_CREATE_FAILED, { cause })
  }
  mainWindow = window
  mainReady = false
  mainLoaded = false
  queue.splice(0)

  window.once('ready-to-show', () => {
    if (window.isDestroyed()) return
    if (startHidden) {
      startHidden = false
    } else {
      window.show()
      window.focus()
    }
    if (IS_DEV) window.webContents.openDevTools({ mode: 'detach' })
  })

  window.on('close', (event) => {
    if (isAppQuitting()) return
    if (process.platform === 'darwin' || closeToTray) {
      event.preventDefault()
      window.hide()
      publishStatus()
      return
    }
    app.quit()
  })
  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
    mainReady = false
    mainLoaded = false
  })
  window.webContents.on('did-finish-load', () => {
    if (mainWindow === window) mainLoaded = true
  })

  window.on('minimize', publishStatus)
  window.on('restore', publishStatus)
  window.on('maximize', publishStatus)
  window.on('unmaximize', publishStatus)
  window.on('enter-full-screen', publishStatus)
  window.on('leave-full-screen', publishStatus)
  window.on('show', publishStatus)
  window.on('hide', publishStatus)
  window.on('focus', publishStatus)
  window.on('blur', publishStatus)

  window.webContents.on('did-start-navigation', (_event, _url, inPlace, isMainFrame) => {
    // Hash-route changes are in-place navigations and keep the renderer and its preload listeners alive.
    if (!isMainFrame || inPlace) return
    mainReady = false
    mainLoaded = false
    queue.splice(0)
  })
  window.webContents.on('render-process-gone', () => {
    mainReady = false
    reportError(new AppError(ERRORS.WINDOW_RENDERER_FAILED), 'window')
  })

  const target = applicationTarget(developmentUrl)
  handleNavigation(window, target)
  try {
    await window.loadURL(target)
    return window
  } catch (cause) {
    window.destroy()
    throw new AppError(ERRORS.WINDOW_LOAD_FAILED, { message: `Failed to load ${target}`, cause })
  }
}

export async function restoreOrCreateMainWindow(show = true): Promise<BrowserWindow> {
  let window = getMainWindow()
  if (!window && !creation) {
    creation = createMainWindow()
    try {
      window = await creation
    } finally {
      creation = undefined
    }
  } else if (creation) {
    window = await creation
  }
  if (!window) throw new AppError(ERRORS.WINDOW_NOT_READY)
  if (show) {
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  }
  return window
}

export function setMainTitleBarTheme(dark: boolean): true {
  const window = getMainWindow()
  if (window && process.platform !== 'darwin' && typeof window.setTitleBarOverlay === 'function') {
    window.setTitleBarOverlay({
      color: dark ? '#0b0f17' : '#ffffff',
      symbolColor: dark ? '#c7d2e4' : '#334155',
      height: 40,
    })
    window.setBackgroundColor(dark ? '#0b0f17' : '#ffffff')
  }
  return true
}

export async function navigateMain(path: string): Promise<void> {
  if (!path.startsWith('/')) return
  await restoreOrCreateMainWindow(true)
  sendToMainWindow('window:navigate', path)
}

export function hideMainWindow(): WindowStatus {
  getMainWindow()?.hide()
  return getWindowStatus()
}

export function minimizeMainWindow(): WindowStatus {
  getMainWindow()?.minimize()
  return getWindowStatus()
}

export function toggleMainWindowMaximized(): WindowStatus {
  const window = getMainWindow()
  if (!window) return getWindowStatus()
  if (window.isMaximized()) window.unmaximize()
  else window.maximize()
  return getWindowStatus()
}

export function markHudReady(): void {
  hudReady = true
}

function createHudWindow(): BrowserWindow {
  const hud = new BrowserWindow({
    width: 440,
    height: 388,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    roundedCorners: false,
    webPreferences: {
      preload: preloadPath(),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  })
  hudWindow = hud
  hudReady = false
  hud.setAlwaysOnTop(true, 'screen-saver')
  if (process.platform === 'darwin') {
    hud.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  }
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const area = display.workArea
  hud.setPosition(
    Math.max(area.x, area.x + area.width - 460),
    Math.max(area.y, area.y + area.height - 408),
    false,
  )
  hud.on('close', (event) => {
    if (isAppQuitting()) return
    event.preventDefault()
    hud.hide()
  })
  hud.on('closed', () => {
    if (hudWindow === hud) {
      hudWindow = null
      hudReady = false
    }
  })
  const target = rendererUrl(developmentUrl, '/hud')
  handleNavigation(hud, target)
  hud.webContents.on('did-finish-load', () => {
    if (hudWindow !== hud) return
    if (pendingHudPayload) {
      hud.webContents.send(pendingHudPayload.channel, pendingHudPayload.payload)
      pendingHudPayload = null
    }
    if (hudShowRequested) {
      hudShowRequested = false
      hud.showInactive()
    }
  })
  void hud.loadURL(target).catch((error) => reportError(error, 'hud-load'))
  return hud
}

export function presentOnHud(channel: string, payload: unknown): void {
  const hud = getHudWindow() ?? createHudWindow()
  hudShowRequested = true
  if (hudReady && !hud.webContents.isLoadingMainFrame()) {
    hud.webContents.send(channel, payload)
    hud.showInactive()
    hudShowRequested = false
  } else {
    pendingHudPayload = { channel, payload }
  }
}

export function closeHudWindow(): void {
  hudShowRequested = false
  pendingHudPayload = null
  getHudWindow()?.hide()
}

export function isTrustedRendererWindow(window: BrowserWindow | null): boolean {
  return window !== null && (window === getMainWindow() || window === getHudWindow())
}

export function isTrustedRendererUrlForApp(url: string): boolean {
  return isTrustedRendererUrl(url, developmentUrl)
}
