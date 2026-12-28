import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import {
  getHudWindow,
  getMainWindow,
  isTrustedRendererUrlForApp,
  isTrustedRendererWindow,
} from '../modules/window/window'

type SourceMode = 'main' | 'hud' | 'renderer'

export function assertIpcSource(
  event: IpcMainInvokeEvent | IpcMainEvent,
  mode: SourceMode = 'renderer',
): void {
  const senderWindow = event.sender ? getWindowForSender(event.sender.id) : null
  const allowedWindow = mode === 'main' ? getMainWindow() : mode === 'hud' ? getHudWindow() : null
  const windowAllowed =
    mode === 'renderer' ? isTrustedRendererWindow(senderWindow) : senderWindow === allowedWindow
  // First-render IPC can arrive before Electron reports a committed senderFrame; the
  // window identity and its (navigation-locked) URL still give a trustworthy source.
  const frame = event.senderFrame || null
  const frameAllowed = !frame || frame === event.sender.mainFrame
  const senderUrl = frame?.url || (event.sender ? event.sender.getURL() : '')
  const urlAllowed = !senderUrl || isTrustedRendererUrlForApp(senderUrl)
  if (
    !windowAllowed ||
    !senderWindow ||
    senderWindow.isDestroyed() ||
    event.sender !== senderWindow.webContents ||
    !frameAllowed ||
    !urlAllowed
  ) {
    throw new AppError(ERRORS.IPC_SOURCE_REJECTED)
  }
}

function getWindowForSender(senderId: number) {
  const main = getMainWindow()
  if (main && main.webContents.id === senderId) return main
  const hud = getHudWindow()
  if (hud && hud.webContents.id === senderId) return hud
  return null
}
