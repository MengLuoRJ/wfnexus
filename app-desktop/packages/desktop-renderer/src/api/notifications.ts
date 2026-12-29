import { http } from '@/api/http'
import { getActiveContentLang, getActiveRealm } from '@/lib/app-context'

export type SubscriptionEndpoint = 'web' | 'desktop' | 'mobile'
export type SubscriptionType =
  | 'cycle'
  | 'task'
  | 'calendarSeason'
  | 'voidTrader'
  | 'weaponShop'
  | 'darvo'
  | 'arbitration'
  | 'fissure'
  | 'bountyRotation'
  | 'alert'
  | 'invasion'
  | 'event'
  | 'sentientOutpost'
export type NotificationType = SubscriptionType | 'test'
export type DevicePlatform = 'web' | 'desktop' | 'android' | 'ios' | 'harmony'
export type DeviceChannel =
  | 'web'
  | 'webpush'
  | 'fcm'
  | 'huawei'
  | 'apns'
  | 'huawei-harmony'
  | 'local'
export type NotificationLocale = 'zh-CN' | 'en-US'

export interface SubscriptionDto {
  id: string
  realm: 'global' | 'cn'
  type: SubscriptionType
  params: Record<string, unknown>
  deviceIds: string[]
  timezone: string
  enabled: boolean
  status: 'active' | 'completed'
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface NotificationSettingsDto {
  timezone: string
  locale: NotificationLocale
}

export interface SubscriptionListDto {
  realm: 'global' | 'cn'
  items: SubscriptionDto[]
  settings: NotificationSettingsDto
  serverTime: string
}

export interface NotificationItemDto {
  id: string
  realm: 'global' | 'cn'
  type: NotificationType
  title: string
  body: string
  link: string | null
  data: Record<string, unknown>
  read: boolean
  readAt: string | null
  createdAt: string
}

export interface NotificationListDto {
  realm: 'global' | 'cn'
  items: NotificationItemDto[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  unreadCount: number
  serverTime: string
}

export interface NotificationDeviceDto {
  id: string
  platform: DevicePlatform
  endpoint: SubscriptionEndpoint
  channel: DeviceChannel
  deviceCategory: string
  name: string | null
  manufacturer: string | null
  model: string | null
  osName: string | null
  osVersion: string | null
  browserName: string | null
  browserVersion: string | null
  timezone: string | null
  locale: string | null
  appVersion: string | null
  active: boolean
  failureCount: number
  lastSeenAt: string
  createdAt: string
}

export interface CatalogLabel {
  key: string
  label: string
}

export interface SubscriptionCatalogDto {
  realm: 'global' | 'cn'
  lang: 'zh-CN' | 'en'
  cycles: Array<{ id: string; label: string; states: CatalogLabel[] }>
  taskSources: Array<{ key: string; label: string; category: 'daily' | 'weekly' }>
  missionTypes: CatalogLabel[]
  factions: CatalogLabel[]
  fissureEras: CatalogLabel[]
  fissureKinds: CatalogLabel[]
  bountyHubs: CatalogLabel[]
  elements: CatalogLabel[]
  weaponShops: Array<{
    id: string
    label: string
    weapons: Array<{ uniqueName: string; name: string; nameEn: string }>
  }>
  currentEvents: Array<{ id: string; label: string }>
  serverTime: string
}

export interface WebPushConfigDto {
  webPush: {
    enabled: boolean
    publicKey: string | null
  }
}

export interface CreateSubscriptionInput {
  realm?: 'global' | 'cn'
  type: SubscriptionType
  params: Record<string, unknown>
  deviceIds: string[]
  timezone?: string
  enabled?: boolean
}

export interface UpdateSubscriptionInput {
  params?: Record<string, unknown>
  deviceIds?: string[]
  timezone?: string
  enabled?: boolean
}

export interface RegisterDeviceInput {
  platform: DevicePlatform
  channel: DeviceChannel
  token: string
  keys?: Record<string, unknown>
  deviceKey?: string
  deviceCategory?: 'browser' | 'phone' | 'tablet' | 'desktop'
  name?: string
  manufacturer?: string
  model?: string
  osName?: string
  osVersion?: string
  browserName?: string
  browserVersion?: string
  timezone?: string
  locale?: NotificationLocale
  appVersion?: string
}

export function subscriptionsQueryKey(realm: string, userId: string) {
  return ['subscriptions', realm, userId] as const
}

export function subscriptionCatalogQueryKey(realm: string, lang: string) {
  return ['subscription-catalog', realm, lang] as const
}

export function notificationsQueryKey(realm: string, userId: string, status = 'all', page = 1) {
  return ['notifications', realm, userId, status, page] as const
}

export function notificationsUnreadQueryKey(realm: string, userId: string) {
  return ['notifications-unread', realm, userId] as const
}

export function notificationDevicesQueryKey(userId: string) {
  return ['notification-devices', userId] as const
}

export function notificationSettingsQueryKey(userId: string) {
  return ['notification-settings', userId] as const
}

export async function fetchSubscriptions(realm = getActiveRealm()): Promise<SubscriptionListDto> {
  const response = await http.get<SubscriptionListDto>('/api/v1/subscriptions', {
    params: { realm },
  })
  return response.data
}

export async function fetchSubscriptionCatalog(
  realm = getActiveRealm(),
  lang = getActiveContentLang(),
): Promise<SubscriptionCatalogDto> {
  const response = await http.get<SubscriptionCatalogDto>('/api/v1/subscriptions/catalog', {
    params: { realm, lang },
  })
  return response.data
}

export async function createSubscription(
  input: CreateSubscriptionInput,
): Promise<{ subscription: SubscriptionDto }> {
  const response = await http.post<{ subscription: SubscriptionDto }>('/api/v1/subscriptions', {
    realm: input.realm ?? getActiveRealm(),
    type: input.type,
    params: input.params,
    deviceIds: input.deviceIds,
    ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
  })
  return response.data
}

export async function updateSubscription(
  id: string,
  input: UpdateSubscriptionInput,
): Promise<{ subscription: SubscriptionDto }> {
  const response = await http.patch<{ subscription: SubscriptionDto }>(
    `/api/v1/subscriptions/${id}`,
    input,
  )
  return response.data
}

export async function deleteSubscription(id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(`/api/v1/subscriptions/${id}`)
  return response.data
}

export async function fetchNotifications(
  params: {
    realm?: 'global' | 'cn'
    page?: number
    status?: 'all' | 'unread'
  } = {},
): Promise<NotificationListDto> {
  const response = await http.get<NotificationListDto>('/api/v1/notifications', {
    params: {
      realm: params.realm ?? getActiveRealm(),
      page: params.page ?? 1,
      status: params.status ?? 'all',
    },
  })
  return response.data
}

export async function fetchUnreadNotificationCount(
  realm = getActiveRealm(),
): Promise<{ unreadCount: number }> {
  const response = await http.get<{ unreadCount: number }>('/api/v1/notifications/unread-count', {
    params: { realm },
  })
  return response.data
}

export async function markNotificationRead(
  id: string,
  read = true,
): Promise<{ notification: NotificationItemDto }> {
  const response = await http.post<{ notification: NotificationItemDto }>(
    `/api/v1/notifications/${id}/read`,
    { read },
  )
  return response.data
}

export async function markAllNotificationsRead(
  realm = getActiveRealm(),
): Promise<{ ok: true; updated: number }> {
  const response = await http.post<{ ok: true; updated: number }>(
    '/api/v1/notifications/read-all',
    { realm },
  )
  return response.data
}

export async function deleteNotification(id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(`/api/v1/notifications/${id}`)
  return response.data
}

export async function fetchNotificationConfig(): Promise<WebPushConfigDto> {
  const response = await http.get<WebPushConfigDto>('/api/v1/notifications/config')
  return response.data
}

export async function fetchNotificationDevices(): Promise<{ items: NotificationDeviceDto[] }> {
  const response = await http.get<{ items: NotificationDeviceDto[] }>(
    '/api/v1/notification-devices',
  )
  return response.data
}

export async function registerNotificationDevice(
  input: RegisterDeviceInput,
): Promise<{ device: NotificationDeviceDto }> {
  const response = await http.post<{ device: NotificationDeviceDto }>(
    '/api/v1/notification-devices',
    input,
  )
  return response.data
}

export async function deleteNotificationDevice(id: string): Promise<{ ok: true }> {
  const response = await http.delete<{ ok: true }>(`/api/v1/notification-devices/${id}`)
  return response.data
}

export async function fetchNotificationSettings(): Promise<NotificationSettingsDto> {
  const response = await http.get<NotificationSettingsDto>('/api/v1/notification-settings')
  return response.data
}

export async function updateNotificationSettings(
  input: Partial<NotificationSettingsDto>,
): Promise<NotificationSettingsDto> {
  const response = await http.patch<NotificationSettingsDto>('/api/v1/notification-settings', input)
  return response.data
}

export async function sendTestNotification(
  input: {
    realm?: 'global' | 'cn'
    deviceIds?: string[]
  } = {},
): Promise<{ notification: NotificationItemDto; deliveryCount: number }> {
  const response = await http.post<{ notification: NotificationItemDto; deliveryCount: number }>(
    '/api/v1/notifications/test',
    {
      realm: input.realm ?? getActiveRealm(),
      ...(input.deviceIds ? { deviceIds: input.deviceIds } : {}),
    },
  )
  return response.data
}

export interface LocalScheduleItem {
  key: string
  triggerAt: string
  type: NotificationType
  title: string
  body: string
  link: string | null
  data: Record<string, unknown>
}

export interface LocalScheduleDto {
  realm: 'global' | 'cn'
  generatedAt: string
  items: LocalScheduleItem[]
}

export async function fetchLocalSchedule(
  realm: 'global' | 'cn' = getActiveRealm(),
  deviceId?: string,
): Promise<LocalScheduleDto> {
  const response = await http.get<LocalScheduleDto>('/api/v1/notifications/local-schedule', {
    params: { realm, ...(deviceId ? { deviceId } : {}) },
  })
  return response.data
}
