<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  deleteNotification,
  deleteNotificationDevice,
  deleteSubscription,
  fetchNotificationDevices,
  fetchNotifications,
  fetchSubscriptionCatalog,
  fetchSubscriptions,
  markAllNotificationsRead,
  markNotificationRead,
  sendTestNotification,
  updateSubscription,
  type NotificationDeviceDto,
  type NotificationItemDto,
  type SubscriptionCatalogDto,
  type SubscriptionDto,
  type SubscriptionType,
} from '@/api/notifications'
import { getApiErrorMessage } from '@/api/http'
import { conciseDeviceName } from '@/lib/deviceName'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import { useNotificationsStore } from '@/stores/notifications'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import SubscriptionEditorModal from '@/components/SubscriptionEditorModal.vue'

type SubTab = 'manage' | 'records' | 'devices'
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()
const notificationStore = useNotificationsStore()

const tab = computed<SubTab>(() => {
  const value = route.query.tab
  return value === 'records' || value === 'devices' ? value : 'manage'
})
function setTab(next: SubTab) {
  void router.replace({ path: '/subscriptions', query: next === 'manage' ? {} : { tab: next } })
}

const realm = computed(() => preferences.realm)
const enabled = computed(() => session.signedIn)

const devicesQuery = useQuery({
  queryKey: computed(() => ['notification-devices', session.user?.id]),
  queryFn: fetchNotificationDevices,
  enabled,
})
const subscriptionsQuery = useQuery({
  queryKey: computed(() => ['subscriptions', realm.value, session.user?.id]),
  queryFn: () => fetchSubscriptions(realm.value),
  enabled,
})
const catalogQuery = useQuery({
  queryKey: computed(() => ['subscription-catalog', realm.value, preferences.locale]),
  queryFn: () =>
    fetchSubscriptionCatalog(realm.value, preferences.locale === 'en-US' ? 'en' : 'zh-CN'),
  enabled,
})
const recordStatus = ref<'all' | 'unread'>('all')
const recordPage = ref(1)
const recordsQuery = useQuery({
  queryKey: computed(() => [
    'notifications',
    realm.value,
    session.user?.id,
    recordStatus.value,
    recordPage.value,
  ]),
  queryFn: () =>
    fetchNotifications({ realm: realm.value, page: recordPage.value, status: recordStatus.value }),
  enabled,
})
watch(
  () => notificationStore.liveItems.length,
  () => {
    if (session.signedIn) void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  },
)

const devices = computed<NotificationDeviceDto[]>(() => devicesQuery.data.value?.items ?? [])
const deviceNameMap = computed(
  () =>
    new Map(
      devices.value.map((device) => [device.id, device.name || device.model || device.platform]),
    ),
)
const subscriptions = computed<SubscriptionDto[]>(() => subscriptionsQuery.data.value?.items ?? [])
const catalog = computed<SubscriptionCatalogDto | null>(() => catalogQuery.data.value ?? null)
const defaultTimezone = computed(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
const records = computed<NotificationItemDto[]>(() => recordsQuery.data.value?.items ?? [])

function typeLabel(type: SubscriptionType): string {
  return t(`subscriptions.types.${type}`)
}
function labelOf(entries: Array<{ key: string; label: string }> | undefined, key: string): string {
  return entries?.find((entry) => entry.key === key)?.label ?? key
}

function selectedLabels(
  entries: Array<{ key: string; label: string }> | undefined,
  keys: string[],
): string {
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
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function describeSubscription(subscription: SubscriptionDto): string {
  const params = subscription.params ?? {}
  const join = (items: string[]) =>
    items.filter(Boolean).join(locale.value === 'en-US' ? ' · ' : ' · ')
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
      return join([
        source?.label ?? String(params.sourceKey ?? ''),
        triggerTexts.join(locale.value === 'en-US' ? ', ' : '、'),
      ])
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
          return t('subscriptions.summary.leaveBefore', {
            label: leaveLabel(Number(trigger.minutes ?? 0)),
          })
        }
        return ''
      })
      return texts.filter(Boolean).join(locale.value === 'en-US' ? ', ' : '、')
    }
    case 'weaponShop': {
      const shop = catalog.value?.weaponShops.find((entry) => entry.id === params.shopId)
      const mode =
        params.mode === 'offer'
          ? t('subscriptions.editor.weaponModes.offer')
          : t('subscriptions.editor.weaponModes.refresh')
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
      const elementText =
        elements.length > 0 ? selectedLabels(catalog.value?.elements, elements) : any
      const bonus =
        typeof params.minBonus === 'number'
          ? t('subscriptions.summary.minBonus', { bonus: params.minBonus })
          : ''
      return join([
        shop?.label ?? String(params.shopId ?? ''),
        mode,
        weaponText,
        elementText,
        bonus,
      ])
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
          ? rewardKeys
              .map((key) => key.split('/').filter(Boolean).at(-1) ?? key)
              .join(locale.value === 'en-US' ? ', ' : '、')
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

function deviceLabel(device: NotificationDeviceDto): string {
  const base = conciseDeviceName(device, locale.value === 'en-US' ? 'en' : 'zh')
  return device.id === notificationStore.deviceId
    ? `${base} · ${t('subscriptions.currentDevice')}`
    : base
}
function channelLabel(device: NotificationDeviceDto): string {
  if (device.platform === 'desktop') return t('subscriptions.deviceDesktop')
  return device.channel
}

// ---------- Devices ----------
const addingDevice = ref(false)
async function addThisDevice() {
  addingDevice.value = true
  try {
    await notificationStore.ensureDevice()
    await queryClient.invalidateQueries({ queryKey: ['notification-devices'] })
    await notificationStore.refreshSchedule(realm.value)
    toast.add({ color: 'success', title: t('subscriptions.deviceAdded') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('subscriptions.deviceAddFailed'),
      description: getApiErrorMessage(error),
    })
  } finally {
    addingDevice.value = false
  }
}
async function removeDevice(device: NotificationDeviceDto) {
  if (!window.confirm(`${deviceLabel(device)}?`)) return
  try {
    await deleteNotificationDevice(device.id)
    if (device.id === notificationStore.deviceId) {
      notificationStore.deviceId = null
      try {
        localStorage.removeItem('wfnexus.desktop.deviceId')
      } catch {
        // Local cache is optional.
      }
      await notificationStore.refreshSchedule(realm.value)
    }
    await queryClient.invalidateQueries({ queryKey: ['notification-devices'] })
    await queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}

// ---------- Subscription editor ----------
const editorOpen = ref(false)
const editingSubscription = ref<SubscriptionDto | null>(null)

function openCreate() {
  editingSubscription.value = null
  editorOpen.value = true
}
function openEdit(sub: SubscriptionDto) {
  editingSubscription.value = sub
  editorOpen.value = true
}
async function handleEditorSaved() {
  await queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
  await queryClient.invalidateQueries({ queryKey: ['notification-devices'] })
  await notificationStore.refreshSchedule(realm.value)
}
async function handleDevicesChanged() {
  await queryClient.invalidateQueries({ queryKey: ['notification-devices'] })
  await notificationStore.refreshSchedule(realm.value)
}
async function toggleSubscription(sub: SubscriptionDto) {
  if (!sub.enabled && sub.deviceIds.length === 0) {
    toast.add({ color: 'warning', title: t('subscriptions.noTargetDevice') })
    return
  }
  try {
    await updateSubscription(sub.id, { enabled: !sub.enabled })
    await queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
    await notificationStore.refreshSchedule(realm.value)
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}
async function removeSubscription(sub: SubscriptionDto) {
  if (!window.confirm(t('subscriptions.deleteConfirm'))) return
  try {
    await deleteSubscription(sub.id)
    await queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
    await notificationStore.refreshSchedule(realm.value)
    toast.add({ color: 'success', title: t('subscriptions.deleted') })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}

// ---------- Records ----------
async function refreshRecords() {
  await queryClient.invalidateQueries({ queryKey: ['notifications'] })
  await notificationStore.refreshUnread(realm.value)
}
async function toggleRead(item: NotificationItemDto) {
  try {
    await markNotificationRead(item.id, !item.read)
    await refreshRecords()
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}
async function removeRecord(item: NotificationItemDto) {
  try {
    await deleteNotification(item.id)
    await refreshRecords()
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}
async function markAllRead() {
  try {
    await markAllNotificationsRead(realm.value)
    await refreshRecords()
    toast.add({ color: 'success', title: t('subscriptions.allRead') })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}
async function sendTest() {
  try {
    const result = await sendTestNotification({
      realm: realm.value,
      ...(notificationStore.deviceId ? { deviceIds: [notificationStore.deviceId] } : {}),
    })
    await refreshRecords()
    toast.add({
      color: 'success',
      title: t('subscriptions.testSent'),
      description: result.notification.title,
    })
  } catch (error) {
    toast.add({ color: 'error', title: getApiErrorMessage(error) })
  }
}
function openNotification(item: NotificationItemDto) {
  if (!item.link) return
  if (item.link.startsWith('/')) void router.push(item.link)
  else if (/^https?:\/\//i.test(item.link)) void window.wfnexus?.app.openExternal(item.link)
}
function formatTime(iso: string): string {
  return new Date(iso).toLocaleString()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('subscriptions.title')" :subtitle="t('subscriptions.subtitle')">
      <UButton
        v-if="tab === 'manage' && session.signedIn"
        size="sm"
        icon="i-tabler-plus"
        @click="openCreate">
        {{ t('subscriptions.addSubscription') }}
      </UButton>
      <UButton
        v-if="tab === 'records' && session.signedIn"
        size="sm"
        color="neutral"
        variant="subtle"
        icon="i-tabler-bell-ringing"
        @click="sendTest">
        {{ t('subscriptions.testNotification') }}
      </UButton>
      <UButton
        v-if="tab === 'devices' && session.signedIn"
        size="sm"
        icon="i-tabler-device-desktop-plus"
        :loading="addingDevice"
        @click="addThisDevice">
        {{ t('subscriptions.addDevice') }}
      </UButton>
    </PageHeader>

    <div class="mb-3 flex shrink-0 items-center gap-1 border-b border-default pb-2">
      <button
        v-for="item in [
          { key: 'manage', label: 'subscriptions.tabManage', icon: 'i-tabler-bell' },
          { key: 'records', label: 'subscriptions.tabRecords', icon: 'i-tabler-inbox' },
          { key: 'devices', label: 'subscriptions.tabDevices', icon: 'i-tabler-devices' },
        ]"
        :key="item.key"
        type="button"
        class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
        :class="
          tab === item.key
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default'
        "
        @click="setTab(item.key as SubTab)">
        <UIcon :name="item.icon" class="size-4" />
        {{ t(item.label) }}
        <span
          v-if="item.key === 'records' && notificationStore.unreadCount > 0"
          class="rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">
          {{ notificationStore.unreadCount }}
        </span>
      </button>
    </div>

    <div v-if="!session.signedIn" class="flex flex-1 items-center justify-center">
      <EmptyState icon="i-tabler-bell" :title="t('subscriptions.loginPrompt')">
        <UButton size="sm" to="/login">{{ t('common.goLogin') }}</UButton>
      </EmptyState>
    </div>

    <!-- Manage -->
    <div v-else-if="tab === 'manage'" class="flex min-h-0 flex-1 flex-col gap-2">
      <UAlert
        v-if="subscriptions.length && !devices.length"
        color="warning"
        variant="subtle"
        icon="i-tabler-device-mobile-off"
        :title="t('subscriptions.needDevice')" />
      <LoadingBlock
        v-if="subscriptionsQuery.isPending.value || devicesQuery.isPending.value"
        :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="subscriptionsQuery.isError.value"
        :message="getApiErrorMessage(subscriptionsQuery.error.value)"
        @retry="subscriptionsQuery.refetch()" />
      <EmptyState
        v-else-if="!subscriptions.length"
        icon="i-tabler-bell-off"
        :title="t('subscriptions.noSubscriptions')">
        <UButton size="sm" icon="i-tabler-plus" @click="openCreate">
          {{ t('subscriptions.addSubscription') }}
        </UButton>
      </EmptyState>
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid grid-cols-2 gap-2.5">
          <div
            v-for="sub in subscriptions"
            :key="sub.id"
            class="flex flex-col gap-2 rounded-xl border border-default bg-elevated/35 p-3"
            :class="!sub.enabled ? 'opacity-70' : ''">
            <div class="flex items-start gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-semibold text-default">{{ typeLabel(sub.type) }}</span>
                  <UBadge size="sm" :color="sub.enabled ? 'success' : 'neutral'" variant="subtle">
                    {{ sub.enabled ? t('subscriptions.enabled') : t('subscriptions.disable') }}
                  </UBadge>
                </div>
                <div class="mt-1 text-[11px] text-muted">
                  {{ sub.timezone || 'UTC' }} · {{ new Date(sub.updatedAt).toLocaleDateString() }}
                </div>
              </div>
              <USwitch
                :model-value="sub.enabled"
                size="sm"
                @update:model-value="toggleSubscription(sub)" />
            </div>
            <p class="text-xs leading-5 text-muted">{{ describeSubscription(sub) }}</p>
            <div class="flex flex-wrap gap-1">
              <UBadge
                v-for="id in sub.deviceIds"
                :key="id"
                size="sm"
                color="neutral"
                variant="subtle">
                {{ deviceNameMap.get(id) ?? id }}
              </UBadge>
              <span v-if="!sub.deviceIds.length" class="text-[10px] text-muted">
                {{ t('subscriptions.noTargetDevice') }}
              </span>
            </div>
            <div class="mt-auto flex items-center gap-1.5 border-t border-default pt-2">
              <UButton
                size="xs"
                color="neutral"
                variant="subtle"
                icon="i-tabler-edit"
                @click="openEdit(sub)">
                {{ t('common.edit') }}
              </UButton>
              <UButton
                size="xs"
                color="error"
                variant="ghost"
                icon="i-tabler-trash"
                @click="removeSubscription(sub)">
                {{ t('common.delete') }}
              </UButton>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Records -->
    <div v-else-if="tab === 'records'" class="flex min-h-0 flex-1 flex-col gap-2">
      <div class="flex shrink-0 items-center gap-2">
        <button
          v-for="opt in [
            { value: 'all', label: 'subscriptions.allFilter' },
            { value: 'unread', label: 'subscriptions.unreadFilter' },
          ]"
          :key="opt.value"
          type="button"
          class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
          :class="
            recordStatus === opt.value
              ? 'bg-primary/15 text-primary'
              : 'bg-elevated/50 text-muted hover:text-default'
          "
          @click="
            recordStatus = opt.value as 'all' | 'unread';
            recordPage = 1
          ">
          {{ t(opt.label) }}
        </button>
        <UButton
          class="ml-auto"
          size="xs"
          color="neutral"
          variant="subtle"
          :disabled="notificationStore.unreadCount === 0"
          @click="markAllRead">
          {{ t('subscriptions.markAllRead') }}
        </UButton>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-tabler-refresh"
          @click="refreshRecords">
          {{ t('common.refresh') }}
        </UButton>
      </div>
      <LoadingBlock v-if="recordsQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="recordsQuery.isError.value"
        :message="getApiErrorMessage(recordsQuery.error.value)"
        @retry="recordsQuery.refetch()" />
      <EmptyState
        v-else-if="!records.length"
        icon="i-tabler-inbox"
        :title="t('subscriptions.noNotifications')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="flex flex-col gap-1.5">
          <div
            v-for="item in records"
            :key="item.id"
            class="flex items-start gap-2.5 rounded-lg border px-3 py-2.5"
            :class="item.read ? 'border-default bg-elevated/25' : 'border-primary/25 bg-primary/6'">
            <button
              type="button"
              class="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors"
              :class="
                item.read
                  ? 'border-default text-transparent'
                  : 'border-primary bg-primary/20 text-primary'
              "
              :title="t('common.yes')"
              @click="toggleRead(item)">
              <span class="size-1.5 rounded-full bg-current" />
            </button>
            <div class="min-w-0 flex-1 cursor-pointer" @click="openNotification(item)">
              <div class="flex items-center gap-2">
                <span
                  class="truncate text-xs font-semibold"
                  :class="item.read ? 'text-muted' : 'text-default'">
                  {{ item.title }}
                </span>
                <UBadge size="sm" color="neutral" variant="subtle">{{ item.type }}</UBadge>
              </div>
              <p class="mt-0.5 text-[11px] leading-relaxed text-muted">{{ item.body }}</p>
              <div class="mt-1 text-[10px] text-muted">
                {{ formatTime(item.createdAt) }}
                <template v-if="item.link">· {{ item.link }}</template>
              </div>
            </div>
            <UButton
              icon="i-tabler-trash"
              size="xs"
              color="neutral"
              variant="ghost"
              :title="t('common.delete')"
              @click="removeRecord(item)" />
          </div>
        </div>
        <PaginationBar
          :page="recordsQuery.data.value?.page ?? 1"
          :total-pages="recordsQuery.data.value?.totalPages ?? 1"
          :total="recordsQuery.data.value?.total"
          @update:page="recordPage = $event" />
      </div>
    </div>

    <!-- Devices -->
    <div v-else class="flex min-h-0 flex-1 flex-col gap-2">
      <LoadingBlock v-if="devicesQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="devicesQuery.isError.value"
        :message="getApiErrorMessage(devicesQuery.error.value)"
        @retry="devicesQuery.refetch()" />
      <EmptyState
        v-else-if="!devices.length"
        icon="i-tabler-devices"
        :title="t('subscriptions.noDevices')">
        <UButton
          size="sm"
          icon="i-tabler-device-desktop-plus"
          :loading="addingDevice"
          @click="addThisDevice">
          {{ t('subscriptions.addDevice') }}
        </UButton>
      </EmptyState>
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="flex flex-col gap-1.5">
          <div
            v-for="device in devices"
            :key="device.id"
            class="flex items-center gap-3 rounded-lg border border-default bg-elevated/35 px-3 py-2.5">
            <div class="flex size-9 shrink-0 items-center justify-center rounded-md bg-default/60">
              <UIcon
                :name="
                  device.platform === 'desktop'
                    ? 'i-tabler-device-desktop'
                    : 'i-tabler-device-mobile'
                "
                class="size-5 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="truncate text-sm font-medium text-default">
                  {{ deviceLabel(device) }}
                </span>
                <UBadge size="sm" color="primary" variant="subtle">
                  {{ channelLabel(device) }}
                </UBadge>
                <UBadge
                  v-if="device.id === notificationStore.deviceId"
                  size="sm"
                  color="success"
                  variant="subtle">
                  {{ t('subscriptions.currentDevice') }}
                </UBadge>
              </div>
              <div class="mt-0.5 text-[11px] text-muted">
                {{ device.osName || device.platform }} {{ device.osVersion || '' }} ·
                {{ t('account.lastActive') }} {{ formatTime(device.lastSeenAt) }}
              </div>
            </div>
            <UButton
              icon="i-tabler-trash"
              size="xs"
              color="neutral"
              variant="ghost"
              :title="t('common.delete')"
              @click="removeDevice(device)" />
          </div>
        </div>
      </div>
    </div>

    <SubscriptionEditorModal
      v-model:open="editorOpen"
      :catalog="catalog"
      :subscription="editingSubscription"
      :devices="devices"
      :current-device-id="notificationStore.deviceId"
      :default-timezone="defaultTimezone"
      @saved="handleEditorSaved"
      @devices-changed="handleDevicesChanged" />
  </div>
</template>
