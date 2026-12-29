<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  createSubscription,
  deleteNotification,
  deleteNotificationDevice,
  deleteSubscription,
  fetchNotificationDevices,
  fetchNotifications,
  fetchSubscriptions,
  markAllNotificationsRead,
  markNotificationRead,
  sendTestNotification,
  updateSubscription,
  type NotificationDeviceDto,
  type NotificationItemDto,
  type SubscriptionDto,
  type SubscriptionType,
} from '@/api/notifications'
import { getApiErrorMessage } from '@/api/http'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import { useNotificationsStore } from '@/stores/notifications'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'

type SubTab = 'manage' | 'records' | 'devices'
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()
const notificationStore = useNotificationsStore()

const SUB_TYPES: SubscriptionType[] = [
  'cycle',
  'task',
  'calendarSeason',
  'voidTrader',
  'weaponShop',
  'darvo',
  'arbitration',
  'fissure',
  'bountyRotation',
  'alert',
  'invasion',
  'event',
  'sentientOutpost',
]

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
const records = computed<NotificationItemDto[]>(() => recordsQuery.data.value?.items ?? [])

function typeLabel(type: SubscriptionType): string {
  return t(`subscriptions.types.${type}`)
}
function deviceLabel(device: NotificationDeviceDto): string {
  const base = device.name || device.model || device.osName || device.platform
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
const editing = ref<SubscriptionDto | null>(null)
const editorType = ref<SubscriptionType>('voidTrader')
const editorParams = ref('{}')
const editorDeviceIds = ref<string[]>([])
const editorEnabled = ref(true)
const editorSaving = ref(false)
const editorError = ref('')
const typeItems = computed(() => SUB_TYPES.map((type) => ({ value: type, label: typeLabel(type) })))

function openCreate() {
  editing.value = null
  editorType.value = 'voidTrader'
  editorParams.value = '{}'
  editorDeviceIds.value = notificationStore.deviceId ? [notificationStore.deviceId] : []
  editorEnabled.value = true
  editorError.value = ''
  editorOpen.value = true
}
function openEdit(sub: SubscriptionDto) {
  editing.value = sub
  editorType.value = sub.type
  editorParams.value = JSON.stringify(sub.params ?? {}, null, 2)
  editorDeviceIds.value = [...sub.deviceIds]
  editorEnabled.value = sub.enabled
  editorError.value = ''
  editorOpen.value = true
}
function toggleEditorDevice(id: string) {
  editorDeviceIds.value = editorDeviceIds.value.includes(id)
    ? editorDeviceIds.value.filter((entry) => entry !== id)
    : [...editorDeviceIds.value, id]
}
async function saveSubscription() {
  editorError.value = ''
  let params: Record<string, unknown>
  try {
    const parsed = JSON.parse(editorParams.value || '{}') as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      throw new Error('not object')
    params = parsed as Record<string, unknown>
  } catch {
    editorError.value = t('subscriptions.paramsInvalid')
    return
  }
  if (editorEnabled.value && editorDeviceIds.value.length === 0) {
    editorError.value = t('subscriptions.noTargetDevice')
    return
  }
  editorSaving.value = true
  try {
    if (editing.value) {
      await updateSubscription(editing.value.id, {
        params,
        deviceIds: editorDeviceIds.value,
        enabled: editorEnabled.value,
      })
    } else {
      await createSubscription({
        realm: realm.value,
        type: editorType.value,
        params,
        deviceIds: editorDeviceIds.value,
        enabled: editorEnabled.value,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      })
    }
    await queryClient.invalidateQueries({ queryKey: ['subscriptions'] })
    await notificationStore.refreshSchedule(realm.value)
    editorOpen.value = false
    toast.add({ color: 'success', title: t('subscriptions.saved') })
  } catch (error) {
    editorError.value = getApiErrorMessage(error)
  } finally {
    editorSaving.value = false
  }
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

watch(
  () => notificationStore.deviceId,
  (id) => {
    if (id && editorOpen.value && !editing.value && editorDeviceIds.value.length === 0)
      editorDeviceIds.value = [id]
  },
)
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
            <pre
              class="wf-selectable max-h-24 overflow-auto whitespace-pre-wrap break-words rounded-md bg-default/50 px-2 py-1.5 font-mono text-[10px] leading-relaxed text-muted"
              >{{ JSON.stringify(sub.params) }}</pre>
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

    <UModal
      v-model:open="editorOpen"
      :title="
        editing ? t('subscriptions.subscriptionEditor') : t('subscriptions.subscriptionEditor')
      "
      :ui="{ content: 'max-w-lg' }">
      <template #body>
        <div class="flex flex-col gap-3">
          <UFormField :label="t('subscriptions.type')">
            <USelect
              v-model="editorType"
              :items="typeItems"
              size="sm"
              class="w-full"
              :disabled="Boolean(editing)" />
          </UFormField>
          <UFormField
            :label="t('subscriptions.advancedTitle')"
            :description="t('subscriptions.advancedHint')">
            <UTextarea
              v-model="editorParams"
              :rows="7"
              class="w-full font-mono text-xs"
              :placeholder="t('subscriptions.paramsHint')" />
          </UFormField>
          <div>
            <div class="mb-1.5 text-[11px] font-medium text-muted">
              {{ t('subscriptions.deviceTargets') }}
            </div>
            <div v-if="devices.length" class="flex flex-wrap gap-1.5">
              <button
                v-for="device in devices"
                :key="device.id"
                type="button"
                class="rounded-full border px-2.5 py-1 text-[11px] transition-colors"
                :class="
                  editorDeviceIds.includes(device.id)
                    ? 'border-primary/50 bg-primary/12 text-primary'
                    : 'border-default bg-default/40 text-muted hover:text-default'
                "
                @click="toggleEditorDevice(device.id)">
                {{ deviceLabel(device) }}
              </button>
            </div>
            <div v-else class="flex items-center gap-2 text-[11px] text-muted">
              <span>{{ t('subscriptions.noDevices') }}</span>
              <UButton size="xs" :loading="addingDevice" @click="addThisDevice">
                {{ t('subscriptions.addDevice') }}
              </UButton>
            </div>
          </div>
          <label class="flex items-center gap-2 text-xs text-default">
            <USwitch v-model="editorEnabled" size="sm" />
            {{ t('subscriptions.enabled') }}
          </label>
          <p
            v-if="editorError"
            class="rounded-md bg-error/10 px-2.5 py-1.5 text-xs leading-relaxed text-error">
            {{ editorError }}
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            :disabled="editorSaving"
            @click="editorOpen = false">
            {{ t('subscriptions.cancel') }}
          </UButton>
          <UButton size="sm" :loading="editorSaving" @click="saveSubscription">
            {{ t('subscriptions.save') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
