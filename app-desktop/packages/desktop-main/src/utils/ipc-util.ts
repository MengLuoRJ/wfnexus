import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import {
  AppError,
  ERRORS,
  normalizeError,
  toErrorDto,
  type IpcResult,
} from '@wfnexus/desktop-shared/errors/app.error'
import { assertIpcSource } from './ipc-source'
import { reportError } from '../modules/logging'

// Channel-specific handlers validate their own arguments at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type IpcHandler = (...args: any[]) => unknown
type SourceMode = 'main' | 'hud' | 'renderer'

export function ipcHandle<T>(
  channel: string,
  handler: IpcHandler,
  options: { source?: SourceMode; passEvent?: boolean } = {},
): void {
  const source = options.source ?? 'main'
  const passEvent = options.passEvent ?? false
  ipcMain.removeHandler(channel)
  ipcMain.handle(
    channel,
    async (event: IpcMainInvokeEvent, ...args: unknown[]): Promise<IpcResult<T>> => {
      try {
        assertIpcSource(event, source)
        const value = await (passEvent ? handler(event, ...args) : handler(...args))
        return { ok: true, data: value as T }
      } catch (value) {
        const error = normalizeError(value)
        const dto = toErrorDto(error)
        try {
          reportError(error, channel)
        } catch {
          // Never mask the original IPC failure with a logging error.
        }
        return { ok: false, error: dto }
      }
    },
  )
}

export function registerNoop(channel: string): void {
  ipcMain.removeHandler(channel)
}

export function invalidArgument(message: string): never {
  throw new AppError(ERRORS.IPC_INVALID_ARGUMENT, { message })
}
