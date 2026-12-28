/* eslint-disable @typescript-eslint/no-explicit-any */
import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios'
import {
  cacheState,
  isOfflineNow,
  saveLiveSnapshot,
  setNetworkOffline,
} from './cache'
import {
  handlePublicLocalRequest,
  OfflineUnavailableError,
} from './localApi'
import { getOfflineIdentity, markOfflineSessionUsed, offlineSessionState } from './session'
import { idbGet, idbSet } from './db'
import { handlePersonalLocalRequest, recordOnlinePersonalResponse } from './personalApi'

const STATIC_PATHS = [
  '/api/v1/relics',
  '/api/v1/library/',
  '/api/v1/codex/',
  '/api/v1/items',
  '/api/v1/mods',
  '/api/v1/resources',
  '/api/v1/drops',
  '/api/v1/crafting/',
  '/api/v1/riven/',
  '/api/v1/gamedata/overview',
  '/api/v1/components',
  '/api/v1/cosmetics',
  '/api/v1/currencies',
  '/api/v1/consumables',
  '/api/v1/railjack',
]

const PERSONAL_PATHS = [
  '/api/v1/todos',
  '/api/v1/crafting/goals',
  '/api/v1/planning/',
  '/api/v1/codex/progress',
  '/api/v1/library/collection',
  '/api/v1/me',
]

function pathOf(config: InternalAxiosRequestConfig): string {
  const url = config.url ?? ''
  if (/^https?:\/\//.test(url)) {
    try {
      return new URL(url).pathname
    } catch {
      return url
    }
  }
  return url.split('?')[0] ?? url
}

function parseParams(config: InternalAxiosRequestConfig): Record<string, any> {
  const result: Record<string, any> = {}
  const url = config.url ?? ''
  const queryIndex = url.indexOf('?')
  if (queryIndex >= 0) {
    const params = new URLSearchParams(url.slice(queryIndex + 1))
    for (const [key, value] of params.entries()) result[key] = value
  }
  const original = config.params as Record<string, any> | undefined
  if (original && typeof original === 'object') {
    for (const [key, value] of Object.entries(original)) {
      if (value !== undefined && value !== null) result[key] = value
    }
  }
  return result
}

function parseBody(data: unknown): unknown {
  if (typeof data !== 'string') return data
  try {
    return JSON.parse(data)
  } catch {
    return data
  }
}

function offlineError(config: InternalAxiosRequestConfig, error: OfflineUnavailableError): Error {
  const response = {
    data: { error: { code: error.code, message: error.message } },
    status: 503,
    statusText: 'Offline unavailable',
    headers: {},
    config: config as any,
  }
  return new axios.AxiosError(error.message, 'ERR_OFFLINE_UNAVAILABLE', config as any, null, response as any)
}

function offlineMeResponse() {
  const identity = getOfflineIdentity()
  if (!identity) throw new OfflineUnavailableError('Offline session is unavailable.')
  markOfflineSessionUsed()
  return {
    user: {
      id: identity.id,
      name: identity.name,
      nickname: identity.nickname,
      nicknameChangedAt: identity.nicknameChangedAt,
      nicknameNextChangeAt: identity.nicknameNextChangeAt,
      email: identity.email,
      emailVerified: identity.emailVerified,
      image: identity.image,
      role: identity.role,
      twoFactorEnabled: false,
    },
    spaces: [],
    deletion: {
      pending: false,
      requestedAt: null,
      scheduledDeleteAt: null,
      deletedAt: null,
      confirmation: null,
      graceDays: 0,
    },
  }
}

async function handleLocal(config: InternalAxiosRequestConfig): Promise<unknown | null> {
  const path = pathOf(config)
  const method = (config.method ?? 'get').toUpperCase()
  if (path === '/api/v1/me' && method === 'GET') {
    return offlineMeResponse()
  }
  const request = {
    method,
    path,
    params: parseParams(config),
    body: parseBody(config.data),
  }
  const personal = await handlePersonalLocalRequest(request)
  if (personal !== undefined) return personal
  return handlePublicLocalRequest(request)
}

function wrapResponse(data: unknown, config: InternalAxiosRequestConfig) {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    request: null,
  }
}

export function installOfflineInterceptors(instance: AxiosInstance): void {
  instance.interceptors.request.use((config) => {
    if (config.adapter && (config.adapter as any).__wfnexusOffline) return config
    const originalAdapter = config.adapter ?? instance.defaults.adapter
    const adapter = async (adapterConfig: InternalAxiosRequestConfig) => {
      const path = pathOf(adapterConfig)
      const method = (adapterConfig.method ?? 'get').toUpperCase()
      const isNotifications = method === 'GET' && path.startsWith('/api/v1/notifications')
      const isPersonal = PERSONAL_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(prefix))
      const isStatic = method === 'GET' && !isPersonal && !isNotifications && STATIC_PATHS.some((prefix) => path.startsWith(prefix))
      const isLive =
        method === 'GET' && (path === '/api/v1/worldstate' || path === '/api/v1/fissures')
      const offline = isOfflineNow()
      const notificationKey = () => {
        const uid = offlineSessionState.snapshot?.id ?? getOfflineIdentity()?.id ?? 'anonymous'
        const p = parseParams(adapterConfig)
        const search = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)])).toString()
        return `notifications:${uid}:${path}${search ? `?${search}` : ''}`
      }

      async function tryLocal(): Promise<unknown | null> {
        try {
          return await handleLocal(adapterConfig)
        } catch (error) {
          if (error instanceof OfflineUnavailableError) throw error
          throw new OfflineUnavailableError(error instanceof Error ? error.message : 'Offline')
        }
      }

      if (offline && path.startsWith('/api/v1/notifications')) {
        if (isNotifications) {
          const cached = await idbGet<unknown>('snapshots', notificationKey())
          if (cached) return wrapResponse(cached, adapterConfig)
        }
        throw offlineError(adapterConfig, new OfflineUnavailableError('Notifications are unavailable offline.'))
      }

      if (offline && isPersonal && path === '/api/v1/me' && method === 'GET') {
        try {
          return wrapResponse(await tryLocal(), adapterConfig)
        } catch (error) {
          if (error instanceof OfflineUnavailableError) throw offlineError(adapterConfig, error)
          throw error
        }
      }

      if (cacheState.enabled) {
        if (isStatic || (isPersonal && offline) || (isLive && offline)) {
          try {
            const local = await tryLocal()
            if (local !== null) return wrapResponse(local, adapterConfig)
            if (offline || isStatic) throw new OfflineUnavailableError('Offline data is not cached.')
          } catch (error) {
            if (!(error instanceof OfflineUnavailableError)) throw error
            if (offline || isStatic) throw offlineError(adapterConfig, error)
            // Online static board without a cached pack: fall through to the network.
          }
        }
      } else if (offline) {
        throw offlineError(
          adapterConfig,
          new OfflineUnavailableError(
            'Offline cache is disabled. Enable it in settings to use the app offline.',
            'OFFLINE_CACHE_DISABLED',
          ),
        )
      }

      const runNetwork = axios.getAdapter(originalAdapter)
      try {
        const response = await runNetwork(adapterConfig)
        if (cacheState.networkOffline) setNetworkOffline(false)
        if (
          cacheState.enabled &&
          method === 'GET' &&
          (path === '/api/v1/worldstate' || path === '/api/v1/fissures')
        ) {
          const data = response.data as any
          const board = path === '/api/v1/worldstate' ? 'worldstate' : 'fissures'
          const realm = data?.meta?.realm ?? parseParams(adapterConfig).realm ?? 'global'
          const lang = data?.meta?.lang ?? parseParams(adapterConfig).lang ?? 'zh-CN'
          void saveLiveSnapshot(board, realm, lang, data)
        }
        if (cacheState.enabled) {
          await recordOnlinePersonalResponse(
            path,
            method,
            parseParams(adapterConfig),
            parseBody(adapterConfig.data),
            response.data,
          ).catch(() => undefined)
          if (isNotifications) {
            await idbSet('snapshots', notificationKey(), response.data).catch(() => undefined)
          }
        }
        return response
      } catch (error: any) {
        if (!error?.response && !axios.isCancel(error)) {
          setNetworkOffline(true)
          if (cacheState.enabled && (isStatic || isLive || isPersonal || path === '/api/v1/me')) {
            try {
              const local = await tryLocal()
              if (local !== null) return wrapResponse(local, adapterConfig)
            } catch {
              // Fall through to the original network error.
            }
          }
        }
        throw error
      }
    }
    ;(adapter as any).__wfnexusOffline = true
    config.adapter = adapter as any
    return config
  })
}
