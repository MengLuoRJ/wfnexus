import { ipcRenderer } from 'electron'
import {
  AppError,
  ERRORS,
  isIpcResult,
  toErrorDto,
  type IpcResult,
} from '@wfnexus/desktop-shared/errors/app.error'

export async function invoke<T>(channel: string, ...args: unknown[]): Promise<IpcResult<T>> {
  try {
    const response: unknown = await ipcRenderer.invoke(channel, ...args)
    if (isIpcResult<T>(response)) return response
    return { ok: false, error: toErrorDto(new AppError(ERRORS.IPC_RESULT_INVALID)) }
  } catch {
    return { ok: false, error: toErrorDto(new AppError(ERRORS.IPC_TRANSPORT_FAILED)) }
  }
}

export function subscribeTyped<T>(channel: string, listener: (data: T) => void): () => void {
  const wrapped = (_event: Electron.IpcRendererEvent, data: T) => listener(data)
  ipcRenderer.on(channel, wrapped)
  return () => ipcRenderer.removeListener(channel, wrapped)
}
