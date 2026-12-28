export interface AppErrorDefinition {
  code: string
  name: string
  description?: string
}

export const ERRORS = {
  IPC_SOURCE_REJECTED: { code: 'P001', name: 'IPC-SOURCE-REJECTED' },
  IPC_TRANSPORT_FAILED: { code: 'P002', name: 'IPC-TRANSPORT-FAILED' },
  IPC_RESULT_INVALID: { code: 'P003', name: 'IPC-RESULT-INVALID' },
  IPC_INVALID_ARGUMENT: { code: 'M001', name: 'IPC-INVALID-ARGUMENT' },
  WINDOW_NOT_READY: { code: 'M002', name: 'WINDOW-NOT-READY' },
  WINDOW_CREATE_FAILED: { code: 'M003', name: 'WINDOW-CREATE-FAILED' },
  WINDOW_LOAD_FAILED: { code: 'M004', name: 'WINDOW-LOAD-FAILED' },
  WINDOW_RENDERER_FAILED: { code: 'M005', name: 'WINDOW-RENDERER-FAILED' },
  SETTINGS_INVALID: { code: 'M006', name: 'SETTINGS-INVALID' },
  SETTINGS_STORAGE_FAILED: { code: 'M007', name: 'SETTINGS-STORAGE-FAILED' },
  AUTH_STORAGE_FAILED: { code: 'M008', name: 'AUTH-STORAGE-FAILED' },
  CAPTURE_FAILED: { code: 'M009', name: 'CAPTURE-FAILED' },
  CAPTURE_NO_SOURCE: { code: 'M010', name: 'CAPTURE-NO-SOURCE' },
  CAPTURE_PERMISSION_DENIED: { code: 'M011', name: 'CAPTURE-PERMISSION-DENIED' },
  CAPTURE_EMPTY_FRAME: { code: 'M012', name: 'CAPTURE-EMPTY-FRAME' },
  ASSISTANT_NOT_READY: { code: 'M013', name: 'ASSISTANT-NOT-READY' },
  HOTKEY_REGISTER_FAILED: { code: 'M014', name: 'HOTKEY-REGISTER-FAILED' },
  SCHEDULE_INVALID: { code: 'M015', name: 'SCHEDULE-INVALID' },
  UPDATER_UNAVAILABLE: { code: 'M016', name: 'UPDATER-UNAVAILABLE' },
  EXTERNAL_URL_REJECTED: { code: 'M017', name: 'EXTERNAL-URL-REJECTED' },
  ASSET_UNAVAILABLE: { code: 'M018', name: 'ASSET-UNAVAILABLE' },
  UNKNOWN: { code: 'M999', name: 'UNKNOWN-ERROR' },
} as const satisfies Record<string, AppErrorDefinition>

export interface AppErrorDto {
  code: string
  name: string
  description?: string
  message?: string
  errorId: string
  taskId?: string
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: AppErrorDto }

export class AppError extends Error {
  readonly code: string
  readonly errorName: string
  readonly description?: string
  readonly taskId?: string

  constructor(
    definition: AppErrorDefinition,
    options: { message?: string; taskId?: string; cause?: unknown } = {},
  ) {
    super(options.message ?? definition.description ?? definition.name, { cause: options.cause })
    this.name = definition.name
    this.code = definition.code
    this.errorName = definition.name
    this.description = definition.description
    this.taskId = options.taskId
  }
}

let sequence = 0
function createErrorId(): string {
  sequence = (sequence + 1) % 0xffff
  return `${Date.now().toString(36)}-${sequence.toString(36).padStart(4, '0')}`
}

export function toErrorDto(error: AppError): AppErrorDto {
  return {
    code: error.code,
    name: error.errorName,
    ...(error.description ? { description: error.description } : {}),
    message: error.message,
    errorId: createErrorId(),
    ...(error.taskId ? { taskId: error.taskId } : {}),
  }
}

export function normalizeError(value: unknown): AppError {
  if (value instanceof AppError) return value
  if (value instanceof Error) {
    return new AppError(ERRORS.UNKNOWN, { message: value.message, cause: value })
  }
  return new AppError(ERRORS.UNKNOWN, {
    message: typeof value === 'string' ? value : undefined,
    cause: value,
  })
}

export function isErrorDto(value: unknown): value is AppErrorDto {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.code === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.errorId === 'string' &&
    (candidate.message === undefined || typeof candidate.message === 'string') &&
    (candidate.description === undefined || typeof candidate.description === 'string') &&
    (candidate.taskId === undefined || typeof candidate.taskId === 'string')
  )
}

export function isIpcResult<T = unknown>(value: unknown): value is IpcResult<T> {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  if (candidate.ok === true) return Object.hasOwn(candidate, 'data')
  if (candidate.ok === false) return isErrorDto(candidate.error)
  return false
}
