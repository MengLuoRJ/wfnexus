import { app } from 'electron'
import electronUpdater from 'electron-updater'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import type { UpdaterStatus } from '@wfnexus/desktop-shared/types/desktop.type'
import { getApplicationPaths } from '../app/paths'
import { ipcHandle } from '../../utils/ipc-util'
import { sendToMainWindow } from '../window/window'
import { reportError } from '../logging'

const { autoUpdater } = electronUpdater
let initialized = false
let installing = false
let updaterAvailable = false
let status: UpdaterStatus = {
  kind: 'disabled',
  currentVersion: app.getVersion(),
  portable: false,
  message: 'Updater is not initialized.',
}

function setStatus(next: UpdaterStatus): UpdaterStatus {
  status = next
  sendToMainWindow('updater:status', status)
  return status
}

export function getUpdaterStatus(): UpdaterStatus {
  return { ...status }
}

export function isInstallingUpdate(): boolean {
  return installing
}

function ensureAvailable(): void {
  if (!updaterAvailable) {
    throw new AppError(ERRORS.UPDATER_UNAVAILABLE, {
      message: getApplicationPaths().portable
        ? '便携版请手动下载新版本替换程序，数据目录保持不变。'
        : '当前环境不支持应用内更新。',
    })
  }
}

export async function checkForUpdates(): Promise<UpdaterStatus> {
  if (!updaterAvailable) return getUpdaterStatus()
  setStatus({ ...status, kind: 'checking', message: undefined })
  await autoUpdater.checkForUpdates()
  return getUpdaterStatus()
}

export async function downloadUpdate(): Promise<UpdaterStatus> {
  ensureAvailable()
  if (status.kind !== 'available' && status.kind !== 'downloading') {
    throw new AppError(ERRORS.UPDATER_UNAVAILABLE, { message: 'No update is ready to download.' })
  }
  await autoUpdater.downloadUpdate()
  return getUpdaterStatus()
}

export function installUpdate(): true {
  ensureAvailable()
  if (status.kind !== 'downloaded') {
    throw new AppError(ERRORS.UPDATER_UNAVAILABLE, {
      message: 'No downloaded update is ready to install.',
    })
  }
  installing = true
  setImmediate(() => autoUpdater.quitAndInstall(false, true))
  return true
}

export function initUpdaterModule(): void {
  if (initialized) return
  initialized = true
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = null
  const portable = getApplicationPaths().portable
  updaterAvailable = app.isPackaged && !portable
  if (!updaterAvailable) {
    status = {
      kind: 'disabled',
      currentVersion: app.getVersion(),
      portable,
      message: portable ? '便携版不提供应用内自动更新。' : '开发环境不提供应用内更新。',
    }
  } else {
    status = { kind: 'idle', currentVersion: app.getVersion(), portable: false }
    autoUpdater.on('checking-for-update', () =>
      setStatus({ ...status, kind: 'checking', message: undefined }),
    )
    autoUpdater.on('update-available', (info) =>
      setStatus({
        kind: 'available',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        portable: false,
      }),
    )
    autoUpdater.on('update-not-available', (info) =>
      setStatus({
        kind: 'not-available',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        portable: false,
      }),
    )
    autoUpdater.on('download-progress', (progress) =>
      setStatus({
        kind: 'downloading',
        currentVersion: app.getVersion(),
        latestVersion: status.latestVersion,
        percent: Math.round(progress.percent * 10) / 10,
        portable: false,
      }),
    )
    autoUpdater.on('update-downloaded', (info) =>
      setStatus({
        kind: 'downloaded',
        currentVersion: app.getVersion(),
        latestVersion: info.version,
        portable: false,
      }),
    )
    autoUpdater.on('error', (error) => {
      reportError(error, 'updater')
      setStatus({
        kind: 'error',
        currentVersion: app.getVersion(),
        latestVersion: status.latestVersion,
        portable: false,
        message: error.message,
      })
    })
  }

  ipcHandle('updater:get-status', () => getUpdaterStatus(), { source: 'main' })
  ipcHandle('updater:check', () => checkForUpdates(), { source: 'main' })
  ipcHandle('updater:download', () => downloadUpdate(), { source: 'main' })
  ipcHandle('updater:install', () => installUpdate(), { source: 'main' })
}
