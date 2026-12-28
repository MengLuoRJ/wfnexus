import { app, dialog } from 'electron'
import { initializeApplicationPaths } from './modules/app/paths'
import { markAppQuitting, initializeApplicationMenu, initAppModule } from './modules/app'
import { initLoggingModule, reportError } from './modules/logging'
import {
  installApplicationProtocol,
  registerApplicationScheme,
  initWindowModule,
  restoreOrCreateMainWindow,
  setCloseToTrayPreference,
} from './modules/window'
import { initSettingsModule, getSettings, onSettingsChanged } from './modules/settings'
import { initAuthModule } from './modules/auth'
import { initNotificationsModule, disposeNotificationsModule } from './modules/notifications'
import { initAssistantModule, disposeAssistantModule } from './modules/assistant'
import { initTrayModule, destroyTray } from './modules/tray'
import { initUpdaterModule, isInstallingUpdate } from './modules/updater'

app.setName('WFNexus')
const paths = initializeApplicationPaths()
registerApplicationScheme()
initLoggingModule()
if (process.platform === 'win32') app.setAppUserModelId('net.wfnexus.desktop')

process.on('uncaughtException', (error) => reportError(error, 'uncaught-exception'))
process.on('unhandledRejection', (error) => reportError(error, 'unhandled-rejection'))

if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

app.on('second-instance', () => {
  void restoreOrCreateMainWindow(true).catch((error) => reportError(error, 'second-instance'))
})

app.on('activate', () => {
  void restoreOrCreateMainWindow(true).catch((error) => reportError(error, 'activate'))
})

// Closing the last window keeps the tray process and background notification stream alive.
app.on('window-all-closed', () => {})

let exiting = false
app.on('before-quit', (event) => {
  if (isInstallingUpdate()) return
  if (exiting) return
  event.preventDefault()
  exiting = true
  markAppQuitting()
  try {
    disposeAssistantModule()
    disposeNotificationsModule()
    destroyTray()
    if (!paths.portable) {
      // Persisted settings and caches live under userData and are intentionally kept on quit.
    }
  } catch (error) {
    reportError(error, 'before-quit')
  }
  app.quit()
})

void app
  .whenReady()
  .then(async () => {
    installApplicationProtocol()
    initializeApplicationMenu()
    initSettingsModule()
    initAuthModule()
    initWindowModule()
    initNotificationsModule()
    initAssistantModule()
    initUpdaterModule()
    initAppModule()
    initTrayModule()
    setCloseToTrayPreference(getSettings().closeToTray)
    onSettingsChanged((settings) => setCloseToTrayPreference(settings.closeToTray))
    await restoreOrCreateMainWindow(false)
  })
  .catch((value) => {
    const dto = reportError(value, 'startup')
    dialog.showErrorBox(
      'WFNexus 启动失败',
      `${dto.code} ${dto.name}\nerrorId=${dto.errorId}\n${dto.message ?? ''}`,
    )
    markAppQuitting()
    app.quit()
  })
