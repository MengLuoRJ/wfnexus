import { app, Menu, shell, type MenuItemConstructorOptions } from 'electron'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import os from 'node:os'
import { resolveServerApiBase } from '@wfnexus/desktop-shared/config/server'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import type { AppInfo } from '@wfnexus/desktop-shared/types/desktop.type'
import { getApplicationPaths } from './paths'
import { getSettings, onSettingsChanged } from '../settings/settings'
import { ipcHandle } from '../../utils/ipc-util'
import { reportError } from '../logging'
import { IS_DEV } from '../../utils/dev'

function getAppInfo(): AppInfo {
  const paths = getApplicationPaths()
  return {
    name: 'WFNexus',
    version: app.getVersion(),
    platform:
      process.platform === 'darwin' ? 'darwin' : process.platform === 'win32' ? 'win32' : 'linux',
    arch: process.arch,
    isPackaged: app.isPackaged,
    portable: paths.portable,
    dataDir: paths.dataDir,
    logsDir: paths.logsDir,
    apiBaseUrl: resolveServerApiBase(IS_DEV, import.meta.env.VITE_API_URL as string | undefined),
    locale: app.getLocale(),
    hostname: os.hostname(),
    osVersion: process.getSystemVersion(),
  }
}

function isAllowedExternalUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.username || url.password) return false
    if (url.protocol === 'https:') return true
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  } catch {
    return false
  }
}

async function openExternalUrl(value: unknown): Promise<true> {
  if (typeof value !== 'string' || !isAllowedExternalUrl(value)) {
    throw new AppError(ERRORS.EXTERNAL_URL_REJECTED, { message: 'Only HTTPS links can be opened.' })
  }
  await shell.openExternal(value)
  return true
}

async function openDataDirectory(): Promise<true> {
  const error = await shell.openPath(getApplicationPaths().dataDir)
  if (error) throw new AppError(ERRORS.ASSET_UNAVAILABLE, { message: error })
  return true
}

function linuxAutostartPath(): string {
  return join(app.getPath('home'), '.config', 'autostart', 'wfnexus.desktop')
}

function applyAutoLaunch(enabled: boolean): void {
  if (!app.isPackaged) return
  try {
    if (process.platform === 'linux') {
      const target = linuxAutostartPath()
      if (!enabled) {
        if (existsSync(target)) rmSync(target)
        return
      }
      mkdirSync(dirname(target), { recursive: true })
      const executable = process.env.APPIMAGE || process.execPath
      const escaped = executable.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
      writeFileSync(
        target,
        `[Desktop Entry]\nType=Application\nName=WFNexus\nComment=WFNexus desktop client\nExec="${escaped}" --hidden\nTerminal=false\nX-GNOME-Autostart-enabled=true\n`,
        'utf8',
      )
      return
    }
    app.setLoginItemSettings({
      openAtLogin: enabled,
      args: ['--hidden'],
    })
  } catch (error) {
    reportError(error, 'auto-launch')
  }
}

export function initializeApplicationMenu(): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null)
    return
  }
  const template: MenuItemConstructorOptions[] = [
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

export function initAppModule(): void {
  ipcHandle('app:get-info', () => getAppInfo(), { source: 'main' })
  ipcHandle('app:open-external', (url) => openExternalUrl(url), { source: 'main' })
  ipcHandle('app:open-data-dir', () => openDataDirectory(), { source: 'main' })
  let autoLaunch = getSettings().autoLaunch
  applyAutoLaunch(autoLaunch)
  onSettingsChanged((settings) => {
    if (settings.autoLaunch !== autoLaunch) {
      autoLaunch = settings.autoLaunch
      applyAutoLaunch(autoLaunch)
    }
  })
}
