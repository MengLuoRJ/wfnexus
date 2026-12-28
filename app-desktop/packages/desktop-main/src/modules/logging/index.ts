import log from 'electron-log/main'
import { join } from 'node:path'
import { getApplicationPaths } from '../app/paths'
import {
  normalizeError,
  toErrorDto,
  type AppErrorDto,
} from '@wfnexus/desktop-shared/errors/app.error'

export const logger = log

export function initLoggingModule(): void {
  const { logsDir } = getApplicationPaths()
  log.initialize()
  log.transports.file.resolvePathFn = () => join(logsDir, 'main.log')
  log.transports.file.level = 'info'
  log.transports.console.level = import.meta.env.DEV ? 'debug' : 'warn'
  log.errorHandler.startCatching({ showDialog: false })
}

export function reportError(value: unknown, scope: string): AppErrorDto {
  const error = normalizeError(value)
  const dto = toErrorDto(error)
  log.error(`[${scope}] ${dto.code} ${dto.name} errorId=${dto.errorId} ${dto.message ?? ''}`, value)
  return dto
}
