import { Menu, Tray, nativeImage } from 'electron'
import { app } from 'electron'
import { resolveResourcePath } from '../app/paths'
import { navigateMain, restoreOrCreateMainWindow } from '../window/window'
import { triggerAssistant } from '../assistant/assistant'
import { reportError } from '../logging'

let tray: Tray | null = null

export function initTrayModule(): void {
  if (tray) return
  const icon = nativeImage.createFromPath(resolveResourcePath('tray.png'))
  const image =
    process.platform === 'darwin'
      ? icon.resize({ width: 18, height: 18 })
      : icon.resize({ width: 16, height: 16 })
  if (process.platform === 'darwin') image.setTemplateImage(true)
  tray = new Tray(image)
  tray.setToolTip('战甲枢纽 WFNexus')
  const menu = Menu.buildFromTemplate([
    {
      label: '显示主窗口',
      click: () =>
        void restoreOrCreateMainWindow(true).catch((error) => reportError(error, 'tray-show')),
    },
    {
      label: '快速识图',
      click: () => void triggerAssistant().catch((error) => reportError(error, 'tray-assistant')),
    },
    {
      label: '订阅与通知',
      click: () =>
        void navigateMain('/subscriptions').catch((error) => reportError(error, 'tray-navigate')),
    },
    { type: 'separator' },
    {
      label: '退出 WFNexus',
      click: () => app.quit(),
    },
  ])
  tray.setContextMenu(menu)
  tray.on('click', () => {
    void restoreOrCreateMainWindow(true).catch((error) => reportError(error, 'tray-click'))
  })
  tray.on('double-click', () => {
    void restoreOrCreateMainWindow(true).catch((error) => reportError(error, 'tray-double-click'))
  })
}

export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
