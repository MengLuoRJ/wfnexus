import { ipcHandle } from '../../utils/ipc-util'
import {
  getWindowStatus,
  hideMainWindow,
  markWindowReady,
  minimizeMainWindow,
  restoreOrCreateMainWindow,
  setMainTitleBarTheme,
  toggleMainWindowMaximized,
} from './window'

export function initWindowIpc(): void {
  ipcHandle('window:get-status', () => getWindowStatus(), { source: 'main' })
  ipcHandle(
    'window:show',
    async () => {
      await restoreOrCreateMainWindow(true)
      return getWindowStatus()
    },
    { source: 'main' },
  )
  ipcHandle('window:minimize', () => minimizeMainWindow(), { source: 'main' })
  ipcHandle('window:toggle-maximize', () => toggleMainWindowMaximized(), { source: 'main' })
  ipcHandle('window:hide', () => hideMainWindow(), { source: 'main' })
  ipcHandle('window:ready', () => markWindowReady(), { source: 'main' })
  ipcHandle('window:set-titlebar-theme', (dark) => setMainTitleBarTheme(Boolean(dark)), {
    source: 'main',
  })
  ipcHandle('hud:ready', () => true, { source: 'hud' })
}
