import { safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AppError, ERRORS } from '@wfnexus/desktop-shared/errors/app.error'
import type { AuthTokenState } from '@wfnexus/desktop-shared/types/desktop.type'
import { getApplicationPaths } from '../app/paths'
import { ipcHandle, invalidArgument } from '../../utils/ipc-util'
import { reportError } from '../logging'

interface PersistedToken {
  v: 1
  data: string
}

let token: string | null = null
let persisted = false
let tokenFile = ''
const listeners = new Set<(token: string | null) => void>()

function canPersist(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

function readPersisted(): string | null {
  if (!existsSync(tokenFile)) return null
  try {
    const raw = JSON.parse(readFileSync(tokenFile, 'utf8')) as Partial<PersistedToken>
    if (raw.v !== 1 || typeof raw.data !== 'string' || !raw.data) return null
    if (!canPersist()) return null
    const value = safeStorage.decryptString(Buffer.from(raw.data, 'base64'))
    return value || null
  } catch (error) {
    reportError(error, 'auth-read')
    return null
  }
}

function persistToken(value: string): boolean {
  if (!canPersist()) return false
  try {
    const payload: PersistedToken = {
      v: 1,
      data: safeStorage.encryptString(value).toString('base64'),
    }
    writeFileSync(tokenFile, JSON.stringify(payload), { mode: 0o600 })
    return true
  } catch (error) {
    reportError(error, 'auth-write')
    return false
  }
}

function emit(): void {
  for (const listener of listeners) listener(token)
}

export function getAuthToken(): string | null {
  return token
}

export function setAuthToken(value: string): AuthTokenState {
  if (
    typeof value !== 'string' ||
    value.length < 8 ||
    value.length > 8192 ||
    /[\r\n]/.test(value)
  ) {
    throw new AppError(ERRORS.IPC_INVALID_ARGUMENT, { message: 'Invalid auth token.' })
  }
  token = value
  persisted = persistToken(value)
  emit()
  return { token, persisted }
}

export function clearAuthToken(): AuthTokenState {
  token = null
  persisted = false
  try {
    if (existsSync(tokenFile))
      writeFileSync(tokenFile, JSON.stringify({ v: 1, data: '' }), { mode: 0o600 })
  } catch (error) {
    reportError(error, 'auth-clear')
  }
  emit()
  return { token: null, persisted: false }
}

export function onAuthTokenChanged(listener: (token: string | null) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function initAuthModule(): void {
  tokenFile = join(getApplicationPaths().dataDir, 'auth.bin.json')
  token = readPersisted()
  persisted = token !== null && canPersist()
  ipcHandle('auth:get-token', () => ({ token, persisted }) satisfies AuthTokenState, {
    source: 'main',
  })
  ipcHandle(
    'auth:set-token',
    (value) =>
      typeof value === 'string' ? setAuthToken(value) : invalidArgument('Token must be a string.'),
    {
      source: 'main',
    },
  )
  ipcHandle('auth:clear-token', () => clearAuthToken(), { source: 'main' })
}
