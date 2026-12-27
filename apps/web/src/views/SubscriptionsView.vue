<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  deleteNotificationDevice,
  deleteSubscription,
  fetchNotificationDevices,
  fetchNotificationSettings,
  fetchSubscriptions,
  fetchSubscriptionCatalog,
  notificationDevicesQueryKey,
  notificationSettingsQueryKey,
  sendTestNotification,
  subscriptionCatalogQueryKey,
  subscriptionsQueryKey,
  updateNotificationSettings,
  updateSubscription,
  type NotificationDeviceDto,
  type SubscriptionCatalogDto,
  type SubscriptionDto,
  type SubscriptionType,
} from '@/api/notifications'
import NotificationsView from '@/views/NotificationsView.vue'
import SubscriptionEditorModal from '@/components/SubscriptionEditorModal.vue'
import { conciseDeviceName } from '@/lib/deviceName'
import {
  disableBrowserPush,
  enableBrowserNotifications,
  getWebPushStatus,
  type WebPushStatus,
} from '@/lib/webPush'
import { useNotificationsStore } from '@/stores/notifications'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const notificationsStore = useNotificationsStore()
const activeTab = computed<'subscriptions' | 'notifications'>(() =>
  route.query.tab === 'notifications' ? 'notifications' : 'subscriptions',
)
function setTab(tab: 'subscriptions' | 'notifications') {
  void router.replace({ name: 'subscriptions', query: tab === 'notifications' ? { tab: 'notifications' } : {} })
}

useHead({ title: computed(() => t('subscriptions.title')) })

const { data: session } = useQuery(sessionQueryOptions)
const userId = computed(() => session.value?.user?.id ?? null)
const catalogLang = computed<'zh-CN' | 'en'>(() =>
  preferences.locale === 'en-US' ? 'en' : 'zh-CN',
)
const editorLocale = computed<'zh-CN' | 'en-US'>(() =>
  preferences.locale === 'en-US' ? 'en-US' : 'zh-CN',
)

const subscriptionsQuery = useQuery({
  queryKey: computed(() =>
    subscriptionsQueryKey(preferences.realm, userId.value ?? 'anonymous'),
  ),
  queryFn: () => fetchSubscriptions(preferences.realm),
  enabled: computed(() => Boolean(userId.value)),
  retry: 1,
})

const catalogQuery = useQuery({
  queryKey: computed(() =>
    subscriptionCatalogQueryKey(preferences.realm, catalogLang.value),
  ),
  queryFn: () => fetchSubscriptionCatalog(preferences.realm, catalogLang.value),
  enabled: computed(() => Boolean(userId.value)),
  retry: 1,
})

const devicesQuery = useQuery({
  queryKey: computed(() => notificationDevicesQueryKey(userId.value ?? 'anonymous')),
  queryFn: fetchNotificationDevices,
  enabled: computed(() => Boolean(userId.value)),
  retry: 1,
})

const settingsQuery = useQuery({
  queryKey: computed(() => notificationSettingsQueryKey(userId.value ?? 'anonymous')),
  queryFn: fetchNotificationSettings,
  enabled: computed(() => Boolean(userId.value)),
  retry: 1,
})

const subscriptions = computed(() => subscriptionsQuery.data.value?.items ?? [])
const catalog = computed<SubscriptionCatalogDto | null>(() => catalogQuery.data.value ?? null)
const devices = computed(() => devicesQuery.data.value?.items ?? [])
const deviceMap = computed(() => new Map(devices.value.map((device) => [device.id, device])))
const currentWebDeviceId = computed(() => webPushStatus.value?.deviceId ?? null)
const settings = computed(
  () => settingsQuery.data.value ?? subscriptionsQuery.data.value?.settings ?? null,
)

const editorOpen = ref(false)
const editingSubscription = ref<SubscriptionDto | null>(null)
const webPushStatus = ref<WebPushStatus | null>(null)
const enablingBrowser = ref(false)
const testingNotification = ref(false)
const busyIds = ref<Set<string>>(new Set())
const savingSettings = ref(false)
const settingsTimezone = ref('Asia/Shanghai')
const settingsLocale = ref<'zh-CN' | 'en-US'>('zh-CN')
let autoSyncedBrowserPush = false

const timezoneOptions = computed(() => {
  const fallback = [
    'UTC',
    'Asia/Shanghai',
    'Asia/Hong_Kong',
    'Asia/Tokyo',
    'Asia/Singapore',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'America/New_York',
    'America/Los_Angeles',
    'Australia/Sydney',
  ]
  let zones = fallback
  try {
    const supported = Intl.supportedValuesOf('timeZone')
    if (supported.length > 0) zones = supported
  } catch {
    zones = fallback
  }
  return [...new Set<string>(['Asia/Shanghai', settingsTimezone.value, ...zones])].sort((a, b) =>
    a.localeCompare(b),
  )
})

watch(
  settings,
  (value) => {
    if (!value) return
    settingsTimezone.value = value.timezone
    settingsLocale.value = value.locale
  },
  { immediate: true },
)

const localeOptions = computed(() => [
  { value: 'zh-CN', label: t('subscriptions.settings.localeZh') },
  { value: 'en-US', label: t('subscriptions.settings.localeEn') },
])

const TYPE_ICONS: Record<SubscriptionType, string> = {
  cycle: 'i-tabler-sun-moon',
  task: 'i-tabler-checklist',
  calendarSeason: 'i-tabler-calendar-event',
  voidTrader: 'i-tabler-shopping-cart',
  weaponShop: 'i-tabler-sword',
  darvo: 'i-tabler-discount',
  arbitration: 'i-tabler-gavel',
  fissure: 'i-tabler-sparkles',
  bountyRotation: 'i-tabler-target-arrow',
  alert: 'i-tabler-alert-triangle',
  invasion: 'i-tabler-swords',
  event: 'i-tabler-flag',
  sentientOutpost: 'i-tabler-radar',
}

function setBusy(id: string, busy: boolean) {
  const next = new Set(busyIds.value)
  if (busy) next.add(id)
  else next.delete(id)
  busyIds.value = next
}

async function refreshAll() {
  if (!userId.value) return
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: subscriptionsQueryKey(preferences.realm, userId.value),
    }),
    queryClient.invalidateQueries({
      queryKey: notificationDevicesQueryKey(userId.value),
    }),
    queryClient.invalidateQueries({
      queryKey: notificationSettingsQueryKey(userId.value),
    }),
  ])
}

async function refreshWebPushStatus() {
  try {
    webPushStatus.value = await getWebPushStatus()
  } catch {
    webPushStatus.value = null
  }
}

onMounted(async () => {
  await refreshWebPushStatus()
  if (
    webPushStatus.value &&
    webPushStatus.value.permission === 'granted' &&
    !webPushStatus.value.deviceId &&
    !autoSyncedBrowserPush
  ) {
    autoSyncedBrowserPush = true
    await enableBrowserNotifications({ locale: editorLocale.value })
    await refreshWebPushStatus()
    await refreshAll()
  }
})

watch(
  () => preferences.realm,
  () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  },
)

function openCreate() {
  editingSubscription.value = null
  editorOpen.value = true
}

function openEdit(subscription: SubscriptionDto) {
  editingSubscription.value = subscription
  editorOpen.value = true
}

async function handleSaved() {
  await refreshAll()
  await refreshWebPushStatus()
}

async function handleDevicesChanged() {
  await refreshAll()
  await refreshWebPushStatus()
}

async function toggleEnabled(subscription: SubscriptionDto) {
  setBusy(subscription.id, true)
  try {
    await updateSubscription(subscription.id, { enabled: !subscription.enabled })
    await refreshAll()
  } catch {
    toast.add({ title: t('subscriptions.errors.saveFailed'), color: 'error' })
  } finally {
    setBusy(subscription.id, false)
  }
}

async function rearm(subscription: SubscriptionDto) {
  setBusy(subscription.id, true)
  try {
    await updateSubscription(subscription.id, { enabled: true })
    await refreshAll()
    toast.add({ title: t('subscriptions.rearmed'), color: 'success' })
  } catch {
    toast.add({ title: t('subscriptions.errors.saveFailed'), color: 'error' })
  } finally {
    setBusy(subscription.id, false)
  }
}

async function removeSubscription(subscription: SubscriptionDto) {
  if (!window.confirm(t('subscriptions.deleteConfirm'))) return
  setBusy(subscription.id, true)
  try {
    await deleteSubscription(subscription.id)
    await refreshAll()
    toast.add({ title: t('subscriptions.deleted'), color: 'success' })
  } catch {
    toast.add({ title: t('subscriptions.errors.saveFailed'), color: 'error' })
  } finally {
    setBusy(subscription.id, false)
  }
}

async function handleEnableBrowser() {
  if (enablingBrowser.value) return
  enablingBrowser.value = true
  try {
    const result = await enableBrowserNotifications({ locale: editorLocale.value })
    await refreshWebPushStatus()
    await refreshAll()
    if (result.permission === 'denied') {
      toast.add({
        title: t('subscriptions.browser.permissionDenied'),
        color: 'warning',
        icon: 'i-tabler-bell-off',
      })
    } else if (!result.pushSubscribed && webPushStatus.value?.vapidEnabled) {
      toast.add({
        title: t('subscriptions.browser.enabledPageOnly'),
        color: 'success',
        icon: 'i-tabler-bell',
      })
    } else {
      toast.add({
        title: t('subscriptions.browser.enabled'),
        color: 'success',
        icon: 'i-tabler-bell-check',
      })
    }
  } catch {
    toast.add({ title: t('subscriptions.browser.enableFailed'), color: 'error' })
  } finally {
    enablingBrowser.value = false
  }
}

async function handleDisableBrowser() {
  enablingBrowser.value = true
  try {
    await disableBrowserPush()
    await refreshWebPushStatus()
    await refreshAll()
    toast.add({ title: t('subscriptions.browser.disabled'), color: 'success' })
  } catch {
    toast.add({ title: t('subscriptions.browser.enableFailed'), color: 'error' })
  } finally {
    enablingBrowser.value = false
  }
}

async function removeDevice(device: NotificationDeviceDto) {
  try {
    await deleteNotificationDevice(device.id)
    await refreshWebPushStatus()
    await refreshAll()
    toast.add({ title: t('subscriptions.devices.removed'), color: 'success' })
  } catch {
    toast.add({ title: t('subscriptions.errors.saveFailed'), color: 'error' })
  }
}

async function saveSettings() {
  if (savingSettings.value) return
  savingSettings.value = true
  try {
    await updateNotificationSettings({
      timezone: settingsTimezone.value,
      locale: settingsLocale.value,
    })
    await refreshAll()
    toast.add({ title: t('subscriptions.settings.saved'), color: 'success' })
  } catch {
    toast.add({ title: t('subscriptions.errors.saveFailed'), color: 'error' })
  } finally {
    savingSettings.value = false
  }
}

async function sendTest() {
  if (testingNotification.value) return
  testingNotification.value = true
  try {
    const result = await sendTestNotification({ realm: preferences.realm })
    toast.add({
      title: t('subscriptions.test.sent'),
      description:
        result.deliveryCount > 0
          ? t('subscriptions.test.deliveryCount', { count: result.deliveryCount })
          : t('subscriptions.test.noDevices'),
      color: 'success',
      icon: 'i-tabler-bell-ringing',
    })
    await refreshAll()
  } catch {
    toast.add({ title: t('subscriptions.test.failed'), color: 'error' })
  } finally {
    testingNotification.value = false
  }
}

function labelOf(entries: Array<{ key: string; label: string }> | undefined, key: string): string {
  return entries?.find((entry) => entry.key === key)?.label ?? key
}

function selectedLabels(entries: Array<{ key: string; label: string }> | undefined, keys: string[]): string {
  return keys.map((key) => labelOf(entries, key)).join(locale.value === 'en-US' ? ', ' : '、')
}

function leaveLabel(minutes: number): string {
  if (minutes === 1440) return t('subscriptions.editor.voidTriggers.leaveDay1')
  if (minutes === 120) return t('subscriptions.editor.voidTriggers.leaveHours2')
  if (minutes === 60) return t('subscriptions.editor.voidTriggers.leaveHours1')
  if (minutes === 30) return t('subscriptions.editor.voidTriggers.leaveMinutes30')
  return t('subscriptions.minutesValue', { minutes })
}

function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function describeSubscription(subscription: SubscriptionDto): string {
  const params = subscription.params ?? {}
  const join = (items: string[]) => items.filter(Boolean).join(locale.value === 'en-US' ? ' · ' : ' · ')
  const any = t('subscriptions.summary.any')
  switch (subscription.type) {
    case 'cycle': {
      const cycle = catalog.value?.cycles.find((entry) => entry.id === params.cycleId)
      const mode = typeof params.mode === 'string' ? params.mode : 'each'
      const modeText =
        mode === 'next'
          ? t('subscriptions.editor.cycleModes.next')
          : mode === 'each'
            ? t('subscriptions.editor.cycleModes.each')
            : t('subscriptions.editor.cycleModes.change')
      const stateKeys = strList(params.states)
      const stateText =
        mode === 'change'
          ? t('subscriptions.summary.anyChange')
          : stateKeys
              .map((key) => cycle?.states.find((state) => state.key === key)?.label ?? key)
              .join(locale.value === 'en-US' ? ', ' : '、')
      return join([cycle?.label ?? String(params.cycleId ?? ''), modeText, stateText])
    }
    case 'task': {
      const source = catalog.value?.taskSources.find((entry) => entry.key === params.sourceKey)
      const triggers = Array.isArray(params.triggers)
        ? (params.triggers as Array<Record<string, unknown>>)
        : []
      const triggerTexts = triggers.map((trigger) => {
        if (trigger.type === 'new-cycle') return t('subscriptions.editor.taskTriggers.newCycle')
        if (trigger.type === 'daily') {
          return t('subscriptions.summary.dailyAt', { time: String(trigger.time ?? '') })
        }
        if (trigger.type === 'before-expiry') {
          return t('subscriptions.summary.beforeExpiry', { minutes: Number(trigger.minutes ?? 0) })
        }
        if (trigger.type === 'last-before-expiry') {
          return t('subscriptions.summary.lastBeforeExpiry', { time: String(trigger.time ?? '') })
        }
        return ''
      })
      return join([source?.label ?? String(params.sourceKey ?? ''), triggerTexts.join(locale.value === 'en-US' ? ', ' : '、')])
    }
    case 'calendarSeason': {
      const triggers = Array.isArray(params.triggers)
        ? (params.triggers as Array<Record<string, unknown>>)
        : []
      const texts = triggers.map((trigger) => {
        if (trigger.type === 'refresh') return t('subscriptions.editor.calendarTriggers.refresh')
        if (trigger.type === 'before-expiry') {
          const minutes = Number(trigger.minutes ?? 0)
          const days = minutes / 1440
          const isEn = locale.value === 'en-US'
          const duration =
            Number.isInteger(days) && days >= 1
              ? isEn
                ? `${days} ${days === 1 ? 'day' : 'days'}`
                : `${days} 天`
              : minutes % 60 === 0
                ? isEn
                  ? `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}`
                  : `${minutes / 60} 小时`
                : isEn
                  ? `${minutes} min`
                  : `${minutes} 分钟`
          return t('subscriptions.editor.beforeBy', { duration })
        }
        return ''
      })
      return texts.filter(Boolean).join(locale.value === 'en-US' ? ', ' : '、')
    }
    case 'voidTrader': {
      const triggers = Array.isArray(params.triggers)
        ? (params.triggers as Array<Record<string, unknown>>)
        : []
      const texts = triggers.map((trigger) => {
        if (trigger.type === 'arrival') return t('subscriptions.editor.voidTriggers.arrival')
        if (trigger.type === 'before-expiry') {
          return t('subscriptions.summary.leaveBefore', { label: leaveLabel(Number(trigger.minutes ?? 0)) })
        }
        return ''
      })
      return texts.filter(Boolean).join(locale.value === 'en-US' ? ', ' : '、')
    }
    case 'weaponShop': {
      const shop = catalog.value?.weaponShops.find((entry) => entry.id === params.shopId)
      const mode = params.mode === 'offer' ? t('subscriptions.editor.weaponModes.offer') : t('subscriptions.editor.weaponModes.refresh')
      if (params.mode !== 'offer') return join([shop?.label ?? String(params.shopId ?? ''), mode])
      const weaponKeys = strList(params.weaponKeys)
      const elements = strList(params.elements)
      const weaponText =
        weaponKeys.length > 0
          ? weaponKeys
              .map(
                (key) =>
                  shop?.weapons.find((weapon) => weapon.uniqueName === key)?.name ??
                  key.split('/').filter(Boolean).at(-1) ??
                  key,
              )
              .join(locale.value === 'en-US' ? ', ' : '、')
          : any
      const elementText = elements.length > 0 ? selectedLabels(catalog.value?.elements, elements) : any
      const bonus =
        typeof params.minBonus === 'number'
          ? t('subscriptions.summary.minBonus', { bonus: params.minBonus })
          : ''
      return join([shop?.label ?? String(params.shopId ?? ''), mode, weaponText, elementText, bonus])
    }
    case 'darvo': {
      if (params.mode !== 'items') return t('subscriptions.editor.darvoModes.any')
      return strList(params.itemKeys)
        .map((key) => key.split('/').filter(Boolean).at(-1) ?? key)
        .join(locale.value === 'en-US' ? ', ' : '、')
    }
    case 'arbitration': {
      const missions = strList(params.missionTypes)
      const factions = strList(params.factions)
      const timings = Array.isArray(params.timings)
        ? (params.timings as Array<Record<string, unknown>>)
        : []
      const timingText = timings
        .map((timing) =>
          timing.type === 'start'
            ? t('subscriptions.editor.timingStart')
            : t('subscriptions.editor.beforeStart', { minutes: Number(timing.minutes ?? 0) }),
        )
        .join(locale.value === 'en-US' ? ', ' : '、')
      return join([
        missions.length > 0 ? selectedLabels(catalog.value?.missionTypes, missions) : any,
        factions.length > 0 ? selectedLabels(catalog.value?.factions, factions) : any,
        timingText,
      ])
    }
    case 'fissure': {
      const parts: string[] = []
      const eras = strList(params.eras)
      const kinds = strList(params.kinds)
      const missions = strList(params.missionTypes)
      const factions = strList(params.factions)
      if (eras.length > 0) parts.push(selectedLabels(catalog.value?.fissureEras, eras))
      if (kinds.length > 0) parts.push(selectedLabels(catalog.value?.fissureKinds, kinds))
      if (missions.length > 0) parts.push(selectedLabels(catalog.value?.missionTypes, missions))
      if (factions.length > 0) parts.push(selectedLabels(catalog.value?.factions, factions))
      return parts.length > 0 ? parts.join(' · ') : t('subscriptions.summary.anyNewFissure')
    }
    case 'bountyRotation':
      return selectedLabels(catalog.value?.bountyHubs, strList(params.hubIds))
    case 'alert': {
      const missions = strList(params.missionTypes)
      const factions = strList(params.factions)
      if (missions.length === 0 && factions.length === 0) return any
      return join([
        missions.length > 0 ? selectedLabels(catalog.value?.missionTypes, missions) : any,
        factions.length > 0 ? selectedLabels(catalog.value?.factions, factions) : any,
      ])
    }
    case 'invasion': {
      const missions = strList(params.missionTypes)
      const attackers = strList(params.attackerFactions)
      const defenders = strList(params.defenderFactions)
      if (missions.length === 0 && attackers.length === 0 && defenders.length === 0) return any
      const rewardKeys = strList(params.rewardKeys)
      return join([
        missions.length > 0 ? selectedLabels(catalog.value?.missionTypes, missions) : any,
        attackers.length > 0 ? selectedLabels(catalog.value?.factions, attackers) : any,
        defenders.length > 0 ? selectedLabels(catalog.value?.factions, defenders) : any,
        rewardKeys.length > 0
          ? rewardKeys.map((key) => key.split('/').filter(Boolean).at(-1) ?? key).join(locale.value === 'en-US' ? ', ' : '、')
          : '',
      ])
    }
    case 'event':
      return params.mode === 'specific'
        ? strList(params.eventIds).join(locale.value === 'en-US' ? ', ' : '、')
        : t('subscriptions.editor.eventModes.any')
    case 'sentientOutpost':
      return t('subscriptions.typeDescriptions.sentientOutpost')
    default:
      return ''
  }
}

function deviceTitle(device: NotificationDeviceDto): string {
  return conciseDeviceName(device, locale.value === 'en-US' ? 'en' : 'zh')
}

function deviceLabelById(deviceId: string): string {
  const device = deviceMap.value.get(deviceId)
  return device ? deviceTitle(device) : t('subscriptions.devices.removedDevice')
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}
</script>

<template>
  <div class="space-y-5" data-testid="subscriptions-view">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold text-highlighted">{{ t('subscriptions.title') }}</h1>
        <p class="mt-1 max-w-3xl text-sm text-muted">{{ t('subscriptions.subtitle') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <UButton
          variant="outline"
          color="neutral"
          :loading="testingNotification"
          icon="i-tabler-bell-ringing"
          data-testid="subscriptions-test-notification"
          @click="sendTest"
        >
          {{ t('subscriptions.test.button') }}
        </UButton>
        <UButton icon="i-tabler-plus" data-testid="subscriptions-create" @click="openCreate">
          {{ t('subscriptions.create') }}
        </UButton>
      </div>
    </div>

    <div class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5" role="group" data-testid="subscriptions-tabs">
      <UButton
        type="button"
        size="xs"
        class="rounded-full"
        :color="activeTab === 'subscriptions' ? 'primary' : 'neutral'"
        :variant="activeTab === 'subscriptions' ? 'solid' : 'ghost'"
        :aria-pressed="activeTab === 'subscriptions'"
        data-testid="subscriptions-tab-manage"
        @click="setTab('subscriptions')"
      >
        {{ t('subscriptions.tabs.subscriptions') }}
      </UButton>
      <UButton
        type="button"
        size="xs"
        class="rounded-full"
        :color="activeTab === 'notifications' ? 'primary' : 'neutral'"
        :variant="activeTab === 'notifications' ? 'solid' : 'ghost'"
        :aria-pressed="activeTab === 'notifications'"
        data-testid="subscriptions-tab-notifications"
        @click="setTab('notifications')"
      >
        {{ t('subscriptions.tabs.notifications') }}
        <span
          v-if="notificationsStore.unreadCount > 0"
          class="rounded-full px-1.5 text-[10px] font-semibold"
          :class="activeTab === 'notifications' ? 'bg-white/20 text-inverted' : 'bg-error/10 text-error'"
        >
          {{ notificationsStore.unreadCount }}
        </span>
      </UButton>
    </div>

    <template v-if="activeTab === 'subscriptions'">
    <div class="grid gap-4 lg:grid-cols-2">
      <UCard data-testid="browser-notification-card">
        <div class="flex items-start gap-3">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UIcon name="i-tabler-world" class="size-5" />
          </span>
          <div class="min-w-0 flex-1 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-base font-semibold text-highlighted">{{ t('subscriptions.browser.title') }}</h2>
              <UBadge
                :color="
                  webPushStatus?.permission === 'granted'
                    ? webPushStatus.subscribed
                      ? 'success'
                      : 'info'
                    : webPushStatus?.permission === 'denied'
                      ? 'error'
                      : 'neutral'
                "
                variant="soft"
                size="sm"
              >
                {{
                  webPushStatus?.permission === 'granted'
                    ? webPushStatus.subscribed
                      ? t('subscriptions.browser.statusEnabled')
                      : t('subscriptions.browser.statusPageOnly')
                    : webPushStatus?.permission === 'denied'
                      ? t('subscriptions.browser.statusDenied')
                      : t('subscriptions.browser.statusDefault')
                }}
              </UBadge>
            </div>
            <p class="text-xs leading-5 text-muted">{{ t('subscriptions.browser.description') }}</p>
            <p v-if="webPushStatus && !webPushStatus.supported" class="text-xs text-warning">
              {{ t('subscriptions.browser.unsupported') }}
            </p>
            <p
              v-else-if="webPushStatus && webPushStatus.permission === 'granted' && !webPushStatus.vapidEnabled"
              class="text-xs text-muted"
            >
              {{ t('subscriptions.browser.webPushNotConfigured') }}
            </p>
            <div class="flex flex-wrap gap-2">
              <UButton
                v-if="webPushStatus?.permission !== 'granted' || !webPushStatus?.deviceId"
                size="sm"
                :loading="enablingBrowser"
                :icon="webPushStatus?.permission === 'denied' ? 'i-tabler-bell-off' : 'i-tabler-bell-plus'"
                data-testid="browser-notifications-enable"
                @click="handleEnableBrowser"
              >
                {{
                  webPushStatus?.permission === 'denied'
                    ? t('subscriptions.browser.retryEnable')
                    : webPushStatus?.permission === 'granted'
                      ? t('subscriptions.browser.enableWebPush')
                      : t('subscriptions.browser.enable')
                }}
              </UButton>
              <UButton
                v-if="webPushStatus?.permission === 'granted'"
                size="sm"
                variant="outline"
                color="neutral"
                :loading="enablingBrowser"
                icon="i-tabler-bell-off"
                data-testid="browser-notifications-disable"
                @click="handleDisableBrowser"
              >
                {{ t('subscriptions.browser.disable') }}
              </UButton>
            </div>
          </div>
        </div>
      </UCard>

      <UCard data-testid="notification-settings-card">
        <div class="flex items-start gap-3">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UIcon name="i-tabler-settings" class="size-5" />
          </span>
          <div class="min-w-0 flex-1 space-y-3">
            <h2 class="text-base font-semibold text-highlighted">{{ t('subscriptions.settings.title') }}</h2>
            <p class="text-xs leading-5 text-muted">{{ t('subscriptions.settings.description') }}</p>
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="space-y-1">
                <p class="text-xs font-medium text-muted">{{ t('subscriptions.settings.timezone') }}</p>
                <USelectMenu
                  v-model="settingsTimezone"
                  :items="timezoneOptions"
                  :search-input="{ placeholder: t('subscriptions.editor.timezoneSearchPlaceholder') }"
                  class="w-full"
                  data-testid="settings-timezone"
                />
              </div>
              <div class="space-y-1">
                <p class="text-xs font-medium text-muted">{{ t('subscriptions.settings.locale') }}</p>
                <USelect
                  v-model="settingsLocale"
                  :items="localeOptions"
                  value-key="value"
                  label-key="label"
                  class="w-full"
                  data-testid="settings-locale"
                />
              </div>
            </div>
            <div class="flex justify-end">
              <UButton
                size="sm"
                variant="outline"
                color="neutral"
                :loading="savingSettings"
                data-testid="settings-save"
                @click="saveSettings"
              >
                {{ t('subscriptions.save') }}
              </UButton>
            </div>
          </div>
        </div>
      </UCard>
    </div>

    <UCard data-testid="subscriptions-list-card">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-base font-semibold text-highlighted">{{ t('subscriptions.list.title') }}</h2>
            <p class="mt-0.5 text-xs text-muted">{{ t('subscriptions.list.description') }}</p>
          </div>
          <UBadge color="neutral" variant="soft" size="sm">
            {{ t('subscriptions.list.count', { count: subscriptions.length }) }}
          </UBadge>
        </div>
      </template>

      <UAlert
        v-if="subscriptionsQuery.isError.value"
        color="error"
        icon="i-tabler-alert-circle"
        :title="t('subscriptions.loadFailed')"
        :actions="[{ label: t('notifications.retry'), onClick: () => subscriptionsQuery.refetch() }]"
      />
      <div v-else-if="subscriptionsQuery.isPending.value" class="space-y-2">
        <div v-for="index in 3" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
      </div>
      <div
        v-else-if="subscriptions.length === 0"
        class="flex flex-col items-center gap-2 py-10 text-center"
        data-testid="subscriptions-empty"
      >
        <UIcon name="i-tabler-bell-plus" class="size-8 text-muted" />
        <p class="text-sm font-medium text-highlighted">{{ t('subscriptions.emptyTitle') }}</p>
        <p class="max-w-md text-xs text-muted">{{ t('subscriptions.emptyDescription') }}</p>
        <UButton class="mt-2" icon="i-tabler-plus" @click="openCreate">
          {{ t('subscriptions.create') }}
        </UButton>
      </div>
      <ul v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <li
          v-for="subscription in subscriptions"
          :key="subscription.id"
          class="h-full rounded-xl border border-default p-3 transition-colors sm:p-4"
          :class="subscription.enabled && subscription.status === 'active' ? '' : 'bg-elevated/20'"
          :data-testid="`subscription-item-${subscription.id}`"
        >
          <div class="flex items-start gap-3">
            <span
              class="flex size-9 shrink-0 items-center justify-center rounded-xl"
              :class="
                subscription.enabled && subscription.status === 'active'
                  ? 'bg-primary/10 text-primary'
                  : 'bg-elevated text-muted'
              "
            >
              <UIcon :name="TYPE_ICONS[subscription.type]" class="size-4" />
            </span>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-sm font-semibold text-highlighted">
                  {{ t(`subscriptions.types.${subscription.type}`) }}
                </span>
                <UBadge
                  v-if="subscription.status === 'completed'"
                  color="success"
                  variant="soft"
                  size="sm"
                >
                  {{ t('subscriptions.statusCompleted') }}
                </UBadge>
                <UBadge v-else-if="!subscription.enabled" color="neutral" variant="soft" size="sm">
                  {{ t('subscriptions.statusDisabled') }}
                </UBadge>
              </div>
              <p class="mt-1 text-xs leading-5 text-muted">{{ describeSubscription(subscription) }}</p>
              <div class="mt-2 flex flex-wrap items-center gap-1.5">
                <UBadge
                  v-for="deviceId in subscription.deviceIds"
                  :key="deviceId"
                  color="neutral"
                  variant="outline"
                  size="sm"
                >
                  {{ deviceLabelById(deviceId) }}
                </UBadge>
                <UBadge color="neutral" variant="soft" size="sm">{{ subscription.timezone }}</UBadge>
              </div>
            </div>
            <div class="flex shrink-0 flex-wrap items-center justify-end gap-1">
              <UButton
                v-if="subscription.status === 'completed'"
                variant="outline"
                color="primary"
                size="xs"
                icon="i-tabler-rotate-clockwise"
                :loading="busyIds.has(subscription.id)"
                :data-testid="`subscription-rearm-${subscription.id}`"
                @click="rearm(subscription)"
              >
                {{ t('subscriptions.rearm') }}
              </UButton>
              <UButton
                v-else
                variant="ghost"
                color="neutral"
                size="xs"
                :icon="subscription.enabled ? 'i-tabler-bell' : 'i-tabler-bell-off'"
                :aria-label="subscription.enabled ? t('subscriptions.disable') : t('subscriptions.enable')"
                :disabled="busyIds.has(subscription.id)"
                :data-testid="`subscription-toggle-${subscription.id}`"
                @click="toggleEnabled(subscription)"
              />
              <UButton
                variant="ghost"
                color="neutral"
                size="xs"
                icon="i-tabler-pencil"
                :aria-label="t('subscriptions.edit')"
                :disabled="busyIds.has(subscription.id)"
                :data-testid="`subscription-edit-${subscription.id}`"
                @click="openEdit(subscription)"
              />
              <UButton
                variant="ghost"
                color="error"
                size="xs"
                icon="i-tabler-trash"
                :aria-label="t('subscriptions.delete')"
                :disabled="busyIds.has(subscription.id)"
                :data-testid="`subscription-delete-${subscription.id}`"
                @click="removeSubscription(subscription)"
              />
            </div>
          </div>
        </li>
      </ul>
    </UCard>

    <UCard data-testid="notification-devices-card">
      <template #header>
        <div>
          <h2 class="text-base font-semibold text-highlighted">{{ t('subscriptions.devices.title') }}</h2>
          <p class="mt-0.5 text-xs text-muted">{{ t('subscriptions.devices.description') }}</p>
        </div>
      </template>
      <div
        v-if="devices.length === 0"
        class="flex flex-col items-center gap-1 py-6 text-center text-sm text-muted"
        data-testid="notification-devices-empty"
      >
        <UIcon name="i-tabler-devices" class="size-6" />
        <span>{{ t('subscriptions.devices.empty') }}</span>
      </div>
      <ul v-else class="divide-y divide-default">
        <li
          v-for="device in devices"
          :key="device.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2.5"
          :data-testid="`notification-device-${device.id}`"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-elevated text-muted">
              <UIcon
                :name="
                  device.endpoint === 'web'
                    ? 'i-tabler-world'
                    : device.endpoint === 'desktop'
                      ? 'i-tabler-device-desktop'
                      : device.platform === 'ios'
                        ? 'i-tabler-brand-apple'
                        : 'i-tabler-device-mobile'
                "
                class="size-4"
              />
            </span>
            <div class="min-w-0">
              <p class="flex flex-wrap items-center gap-1.5 text-sm font-medium text-highlighted">
                <span>{{ deviceTitle(device) }}</span>
                <UBadge v-if="device.id === currentWebDeviceId" color="primary" variant="soft" size="sm">
                  {{ t('subscriptions.devices.current') }}
                </UBadge>
                <UBadge v-if="!device.active" color="warning" variant="soft" size="sm">
                  {{ t('subscriptions.devices.inactive') }}
                </UBadge>
              </p>
              <p class="text-xs text-muted">
                {{ t('subscriptions.devices.lastSeen', { time: formatDate(device.lastSeenAt) }) }}
              </p>
            </div>
          </div>
          <UButton
            variant="ghost"
            color="error"
            size="xs"
            icon="i-tabler-trash"
            :aria-label="t('subscriptions.devices.remove')"
            :data-testid="`notification-device-remove-${device.id}`"
            @click="removeDevice(device)"
          >
            {{ t('subscriptions.devices.remove') }}
          </UButton>
        </li>
      </ul>
    </UCard>
    </template>

    <NotificationsView v-else embedded />

    <SubscriptionEditorModal
      v-model:open="editorOpen"
      :catalog="catalog"
      :subscription="editingSubscription"
      :devices="devices"
      :current-device-id="currentWebDeviceId"
      :default-timezone="settings?.timezone ?? 'Asia/Shanghai'"
      @saved="handleSaved"
      @devices-changed="handleDevicesChanged"
    />
  </div>
</template>
