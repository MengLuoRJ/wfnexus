import { getCurrentScope, onScopeDispose } from 'vue'
import {
  AppError,
  ERRORS,
  isIpcResult,
  toErrorDto,
  type AppErrorDto,
  type IpcResult,
} from '@wfnexus/desktop-shared/errors/app.error'
import type { DesktopApi } from '@wfnexus/desktop-shared/types/desktop.type'

export function ipcDesktop(): DesktopApi {
  if (!window.wfnexus) {
    throw new AppError(ERRORS.IPC_TRANSPORT_FAILED, { message: 'Desktop bridge is unavailable' })
  }
  return window.wfnexus
}

export async function ipcRequest<T>(run: () => Promise<IpcResult<T>>): Promise<IpcResult<T>> {
  try {
    const result = await run()
    if (isIpcResult<T>(result)) return result
    return { ok: false, error: toErrorDto(new AppError(ERRORS.IPC_RESULT_INVALID)) }
  } catch (cause) {
    const error =
      cause instanceof AppError ? cause : new AppError(ERRORS.IPC_TRANSPORT_FAILED, { cause })
    return { ok: false, error: toErrorDto(error) }
  }
}

export async function ipcUnwrap<T>(result: Promise<IpcResult<T>>): Promise<T> {
  const response = await result
  if (response.ok) return response.data
  throw response.error
}

export function ipcSubscription<T>(
  subscribe: (listener: (data: T) => void) => () => void,
  listener: (data: T) => void,
): () => void {
  let active = true
  let dispose: () => void
  try {
    dispose = subscribe(listener)
  } catch {
    return () => {}
  }
  const stop = () => {
    if (!active) return
    active = false
    try {
      dispose()
    } catch {
      // A destroyed bridge must not throw from a scope cleanup.
    }
  }
  if (getCurrentScope()) onScopeDispose(stop)
  return stop
}

export type { AppErrorDto }
