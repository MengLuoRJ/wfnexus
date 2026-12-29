<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  createSubscription,
  fetchNotificationDevices,
  updateSubscription,
  type NotificationDeviceDto,
  type SubscriptionCatalogDto,
  type SubscriptionDto,
  type SubscriptionType,
} from '@/api/notifications'
import { fetchItems } from '@/api/database'
import { toWorldStateLang } from '@/api/worldstate'
import { getActiveRealm } from '@/lib/app-context'
import { conciseDeviceName } from '@/lib/deviceName'
import { usePreferencesStore } from '@/stores/preferences'
import { useNotificationsStore } from '@/stores/notifications'
import OptionChipGroup from '@/components/OptionChipGroup.vue'
import OptionChipSelect from '@/components/OptionChipSelect.vue'

const props = withDefaults(
  defineProps<{
    catalog: SubscriptionCatalogDto | null
    subscription?: SubscriptionDto | null
    devices: NotificationDeviceDto[]
    currentDeviceId?: string | null
    defaultTimezone?: string
  }>(),
  {
    subscription: null,
    devices: () => [],
    currentDeviceId: null,
    defaultTimezone: 'Asia/Shanghai',
  },
)

const emit = defineEmits<{
  saved: []
  'devices-changed': []
}>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const toast = useToast()
const preferences = usePreferencesStore()
const notificationsStore = useNotificationsStore()

const SUBSCRIPTION_TYPE_KEYS: SubscriptionType[] = [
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

const VOID_LEAVE_PRESETS = [1440, 120, 60, 30] as const
const VOID_LEAVE_LABEL_KEYS: Record<number, string> = {
  1440: 'leaveDay1',
  120: 'leaveHours2',
  60: 'leaveHours1',
  30: 'leaveMinutes30',
}
const TASK_BEFORE_PRESETS = [60, 120, 360, 720, 1440] as const
const CALENDAR_BEFORE_PRESETS = [43200, 10080, 4320, 1440, 720, 60] as const

interface SelectedItem {
  uniqueName: string
  name: string
}

const saving = ref(false)
const error = ref('')
const darvoSearching = ref(false)
const invasionRewardSearching = ref(false)
const enablingDevice = ref(false)
const deviceList = ref<NotificationDeviceDto[]>([...props.devices])

const form = reactive({
  type: 'cycle' as SubscriptionType,
  cycleId: 'cetus',
  cycleMode: 'next' as 'next' | 'each' | 'change',
  cycleStates: ['day'] as string[],
  taskSource: 'sortie',
  taskNewCycle: true,
  taskDaily: false,
  taskDailyTime: '21:00',
  taskBefore: false,
  taskBeforeMinutes: 60,
  taskLast: false,
  taskLastTime: '21:00',
  calendarRefresh: true,
  calendarBefore: [] as string[],
  voidArrival: true,
  voidLeave: [] as number[],
  weaponShopId: 'ergoGlast',
  weaponMode: 'refresh' as 'refresh' | 'offer',
  weaponKeys: [] as string[],
  weaponElements: [] as string[],
  weaponMinBonus: '',
  darvoMode: 'any' as 'any' | 'items',
  darvoItems: [] as SelectedItem[],
  darvoQuery: '',
  darvoResults: [] as SelectedItem[],
  arbiMissionTypes: [] as string[],
  arbiFactions: [] as string[],
  arbiStart: true,
  arbiBefore: [] as number[],
  fissureEras: [] as string[],
  fissureKinds: [] as string[],
  fissureMissionTypes: [] as string[],
  fissureFactions: [] as string[],
  bountyHubIds: ['cetus'] as string[],
  alertMissionTypes: [] as string[],
  alertFactions: [] as string[],
  invasionMissionTypes: [] as string[],
  invasionAttackers: [] as string[],
  invasionDefenders: [] as string[],
  invasionRewardItems: [] as SelectedItem[],
  invasionRewardQuery: '',
  invasionRewardResults: [] as SelectedItem[],
  eventMode: 'any' as 'any' | 'specific',
  eventIds: [] as string[],
  deviceIds: [] as string[],
  timezone: 'Asia/Shanghai',
  enabled: true,
})

function strList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

function applyDefaults() {
  Object.assign(form, {
    type: 'cycle',
    cycleId: 'cetus',
    cycleMode: 'next',
    cycleStates: ['day'],
    taskSource: 'sortie',
    taskNewCycle: true,
    taskDaily: false,
    taskDailyTime: '21:00',
    taskBefore: false,
    taskBeforeMinutes: 60,
    taskLast: false,
    taskLastTime: '21:00',
    calendarRefresh: true,
    calendarBefore: [],
    voidArrival: true,
    voidLeave: [],
    weaponShopId: 'ergoGlast',
    weaponMode: 'refresh',
    weaponKeys: [],
    weaponElements: [],
    weaponMinBonus: '',
    darvoMode: 'any',
    darvoItems: [],
    darvoQuery: '',
    darvoResults: [],
    arbiMissionTypes: [],
    arbiFactions: [],
    arbiStart: true,
    arbiBefore: [],
    fissureEras: [],
    fissureKinds: [],
    fissureMissionTypes: [],
    fissureFactions: [],
    bountyHubIds: ['cetus'],
    alertMissionTypes: [],
    alertFactions: [],
    invasionMissionTypes: [],
    invasionAttackers: [],
    invasionDefenders: [],
    invasionRewardItems: [],
    invasionRewardQuery: '',
    invasionRewardResults: [],
    eventMode: 'any',
    eventIds: [],
    deviceIds:
      props.currentDeviceId && props.devices.some((device) => device.id === props.currentDeviceId)
        ? [props.currentDeviceId]
        : [],
    timezone: props.defaultTimezone,
    enabled: true,
  })
}

function applySubscription(subscription: SubscriptionDto) {
  form.type = subscription.type
  form.deviceIds = subscription.deviceIds.filter((id) =>
    props.devices.some((device) => device.id === id),
  )
  form.timezone = subscription.timezone
  form.enabled = subscription.enabled
  const params = subscription.params ?? {}
  switch (subscription.type) {
    case 'cycle': {
      form.cycleId = typeof params.cycleId === 'string' ? params.cycleId : 'cetus'
      form.cycleMode = params.mode === 'each' || params.mode === 'change' ? params.mode : 'next'
      form.cycleStates = strList(params.states)
      if (form.cycleMode !== 'change' && form.cycleStates.length === 0) form.cycleStates = ['day']
      break
    }
    case 'task': {
      form.taskSource = typeof params.sourceKey === 'string' ? params.sourceKey : 'sortie'
      const triggers = Array.isArray(params.triggers)
        ? (params.triggers as Array<Record<string, unknown>>)
        : []
      form.taskNewCycle = false
      form.taskDaily = false
      form.taskBefore = false
      form.taskLast = false
      for (const trigger of triggers) {
        if (trigger.type === 'new-cycle') form.taskNewCycle = true
        if (trigger.type === 'daily') {
          form.taskDaily = true
          if (typeof trigger.time === 'string') form.taskDailyTime = trigger.time
        }
        if (trigger.type === 'before-expiry') {
          form.taskBefore = true
          if (typeof trigger.minutes === 'number') form.taskBeforeMinutes = trigger.minutes
        }
        if (trigger.type === 'last-before-expiry') {
          form.taskLast = true
          if (typeof trigger.time === 'string') form.taskLastTime = trigger.time
        }
      }
      break
    }
    case 'calendarSeason': {
      const triggers = Array.isArray(params.triggers)
        ? (params.triggers as Array<Record<string, unknown>>)
        : []
      form.calendarRefresh = false
      form.calendarBefore = []
      for (const trigger of triggers) {
        if (trigger.type === 'refresh') form.calendarRefresh = true
        if (trigger.type === 'before-expiry' && typeof trigger.minutes === 'number') {
          form.calendarBefore.push(String(trigger.minutes))
        }
      }
      break
    }
    case 'voidTrader': {
      const triggers = Array.isArray(params.triggers)
        ? (params.triggers as Array<Record<string, unknown>>)
        : []
      form.voidArrival = false
      form.voidLeave = []
      for (const trigger of triggers) {
        if (trigger.type === 'arrival') form.voidArrival = true
        if (trigger.type === 'before-expiry' && typeof trigger.minutes === 'number') {
          form.voidLeave.push(trigger.minutes)
        }
      }
      break
    }
    case 'weaponShop': {
      form.weaponShopId = typeof params.shopId === 'string' ? params.shopId : 'ergoGlast'
      form.weaponMode = params.mode === 'offer' ? 'offer' : 'refresh'
      form.weaponKeys = strList(params.weaponKeys)
      form.weaponElements = strList(params.elements)
      form.weaponMinBonus = typeof params.minBonus === 'number' ? String(params.minBonus) : ''
      break
    }
    case 'darvo': {
      form.darvoMode = params.mode === 'items' ? 'items' : 'any'
      form.darvoItems = strList(params.itemKeys).map((uniqueName) => ({
        uniqueName,
        name: uniqueName.split('/').filter(Boolean).at(-1) ?? uniqueName,
      }))
      break
    }
    case 'arbitration': {
      form.arbiMissionTypes = strList(params.missionTypes)
      form.arbiFactions = strList(params.factions)
      const timings = Array.isArray(params.timings)
        ? (params.timings as Array<Record<string, unknown>>)
        : []
      form.arbiStart = false
      form.arbiBefore = []
      for (const timing of timings) {
        if (timing.type === 'start') form.arbiStart = true
        if (timing.type === 'before-start' && typeof timing.minutes === 'number') {
          form.arbiBefore.push(timing.minutes)
        }
      }
      break
    }
    case 'fissure': {
      form.fissureEras = strList(params.eras)
      form.fissureKinds = strList(params.kinds)
      form.fissureMissionTypes = strList(params.missionTypes)
      form.fissureFactions = strList(params.factions)
      break
    }
    case 'bountyRotation': {
      form.bountyHubIds = strList(params.hubIds)
      break
    }
    case 'alert': {
      form.alertMissionTypes = strList(params.missionTypes)
      form.alertFactions = strList(params.factions)
      break
    }
    case 'invasion': {
      form.invasionMissionTypes = strList(params.missionTypes)
      form.invasionAttackers = strList(params.attackerFactions)
      form.invasionDefenders = strList(params.defenderFactions)
      form.invasionRewardItems = strList(params.rewardKeys).map((uniqueName) => ({
        uniqueName,
        name: uniqueName.split('/').filter(Boolean).at(-1) ?? uniqueName,
      }))
      break
    }
    case 'event': {
      form.eventMode = params.mode === 'specific' ? 'specific' : 'any'
      form.eventIds = strList(params.eventIds)
      break
    }
    case 'sentientOutpost':
      break
  }
}

function resetForm() {
  error.value = ''
  applyDefaults()
  if (props.subscription) applySubscription(props.subscription)
}

watch(
  () => [open.value, props.subscription?.id, props.defaultTimezone],
  ([isOpen]) => {
    if (isOpen) resetForm()
  },
  { immediate: true },
)

watch(
  () => form.cycleId,
  () => {
    const states = props.catalog?.cycles.find((cycle) => cycle.id === form.cycleId)?.states ?? []
    if (states.length === 0) return
    const valid = new Set(states.map((state) => state.key))
    form.cycleStates = form.cycleStates.filter((state) => valid.has(state))
    if (form.cycleMode !== 'change' && form.cycleStates.length === 0 && states[0]) {
      form.cycleStates = [states[0].key]
    }
  },
)

watch(
  () => form.weaponShopId,
  () => {
    const weapons = new Set(shopWeapons.value.map((weapon) => weapon.uniqueName))
    form.weaponKeys = form.weaponKeys.filter((key) => weapons.has(key))
  },
)

const typeOptions = computed(() =>
  SUBSCRIPTION_TYPE_KEYS.map((key) => ({
    key,
    label: t(`subscriptions.types.${key}`),
    description: t(`subscriptions.typeDescriptions.${key}`),
    icon: TYPE_ICONS[key],
  })),
)

const cycleOptions = computed(() =>
  (props.catalog?.cycles ?? []).map((cycle) => ({ key: cycle.id, label: cycle.label })),
)
const cycleModeOptions = computed(() => [
  { key: 'next', label: t('subscriptions.editor.cycleModes.next') },
  { key: 'each', label: t('subscriptions.editor.cycleModes.each') },
  { key: 'change', label: t('subscriptions.editor.cycleModes.change') },
])
const weaponModeOptions = computed(() => [
  { key: 'refresh', label: t('subscriptions.editor.weaponModes.refresh') },
  { key: 'offer', label: t('subscriptions.editor.weaponModes.offer') },
])
const darvoModeOptions = computed(() => [
  { key: 'any', label: t('subscriptions.editor.darvoModes.any') },
  { key: 'items', label: t('subscriptions.editor.darvoModes.items') },
])
const eventModeOptions = computed(() => [
  { key: 'any', label: t('subscriptions.editor.eventModes.any') },
  { key: 'specific', label: t('subscriptions.editor.eventModes.specific') },
])
const cycleStateOptions = computed(
  () => props.catalog?.cycles.find((cycle) => cycle.id === form.cycleId)?.states ?? [],
)
const taskSourceOptions = computed(() =>
  (props.catalog?.taskSources ?? []).map((source) => ({
    key: source.key,
    label: source.label,
  })),
)
const missionOptions = computed(() =>
  (props.catalog?.missionTypes ?? []).map((entry) => ({ key: entry.key, label: entry.label })),
)
const factionOptions = computed(() =>
  (props.catalog?.factions ?? []).map((entry) => ({ key: entry.key, label: entry.label })),
)
const eraOptions = computed(() =>
  (props.catalog?.fissureEras ?? []).map((entry) => ({ key: entry.key, label: entry.label })),
)
const kindOptions = computed(() =>
  (props.catalog?.fissureKinds ?? []).map((entry) => ({ key: entry.key, label: entry.label })),
)
const hubOptions = computed(() =>
  (props.catalog?.bountyHubs ?? []).map((entry) => ({ key: entry.key, label: entry.label })),
)
const elementOptions = computed(() =>
  (props.catalog?.elements ?? []).map((entry) => ({ key: entry.key, label: entry.label })),
)
const shopOptions = computed(() =>
  (props.catalog?.weaponShops ?? []).map((shop) => ({ key: shop.id, label: shop.label })),
)
const shopWeapons = computed(
  () => props.catalog?.weaponShops.find((shop) => shop.id === form.weaponShopId)?.weapons ?? [],
)

function durationLabel(minutes: number): string {
  const isEn = preferences.locale === 'en-US'
  if (minutes % 1440 === 0) {
    const days = minutes / 1440
    return isEn ? `${days} ${days === 1 ? 'day' : 'days'}` : `${days} 天`
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60
    return isEn ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : `${hours} 小时`
  }
  return isEn ? `${minutes} min` : `${minutes} 分钟`
}

const calendarBeforeOptions = computed(() => {
  const values = new Set<number>(CALENDAR_BEFORE_PRESETS)
  for (const value of form.calendarBefore) {
    const parsed = Number(value)
    if (Number.isFinite(parsed) && parsed > 0) values.add(parsed)
  }
  return [...values]
    .sort((a, b) => b - a)
    .map((minutes) => ({
      key: String(minutes),
      label: t('subscriptions.editor.beforeBy', { duration: durationLabel(minutes) }),
    }))
})

function taskBeforePresetLabel(minutes: number): string {
  return t('subscriptions.editor.beforeBy', { duration: durationLabel(minutes) })
}

function selectTaskBeforePreset(minutes: number) {
  form.taskBefore = true
  form.taskBeforeMinutes = minutes
}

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
    'America/Chicago',
    'America/Los_Angeles',
    'Australia/Sydney',
  ]
  let zones: string[] = fallback
  try {
    const supported = Intl.supportedValuesOf('timeZone')
    if (supported.length > 0) zones = supported
  } catch {
    zones = fallback
  }
  const set = new Set<string>(['Asia/Shanghai', form.timezone, ...zones])
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b))
})

const orderedDevices = computed(() => {
  const list = deviceList.value.filter((device) => device.active)
  return [...list].sort((a, b) => {
    if (a.id === props.currentDeviceId) return -1
    if (b.id === props.currentDeviceId) return 1
    return Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt)
  })
})

const currentDeviceRegistered = computed(
  () =>
    Boolean(props.currentDeviceId) &&
    deviceList.value.some((device) => device.id === props.currentDeviceId),
)

const allDevicesSelected = computed(
  () =>
    orderedDevices.value.length > 0 &&
    orderedDevices.value.every((device) => form.deviceIds.includes(device.id)),
)

watch(
  () => props.devices,
  (value) => {
    deviceList.value = [...value]
    if (!props.subscription) {
      const valid = new Set(value.filter((device) => device.active).map((device) => device.id))
      form.deviceIds = form.deviceIds.filter((id) => valid.has(id))
      if (
        form.deviceIds.length === 0 &&
        props.currentDeviceId &&
        valid.has(props.currentDeviceId)
      ) {
        form.deviceIds = [props.currentDeviceId]
      }
    }
  },
  { deep: true },
)

function toggleDevice(deviceId: string) {
  form.deviceIds = form.deviceIds.includes(deviceId)
    ? form.deviceIds.filter((item) => item !== deviceId)
    : [...form.deviceIds, deviceId]
}

function toggleAllDevices() {
  form.deviceIds = allDevicesSelected.value ? [] : orderedDevices.value.map((device) => device.id)
}

function deviceTitle(device: NotificationDeviceDto): string {
  return conciseDeviceName(device, preferences.locale === 'en-US' ? 'en' : 'zh')
}

async function handleEnableCurrentDevice() {
  if (enablingDevice.value) return
  error.value = ''
  enablingDevice.value = true
  try {
    const deviceId = await notificationsStore.ensureDevice()
    const refreshed = await fetchNotificationDevices()
    deviceList.value = refreshed.items
    form.deviceIds = [...new Set([...form.deviceIds, deviceId])]
    emit('devices-changed')
  } catch {
    error.value = t('subscriptions.deviceAddFailed')
  } finally {
    enablingDevice.value = false
  }
}

function toggleTaskTime(key: 'taskDaily' | 'taskLast') {
  form[key] = !form[key]
}

function normalizeTime(value: string): string {
  return /^\d{2}:\d{2}/.test(value) ? value.slice(0, 5) : value
}

function buildParams(): Record<string, unknown> | null {
  switch (form.type) {
    case 'cycle': {
      const states = form.cycleMode === 'change' ? [] : form.cycleStates
      if (form.cycleMode !== 'change' && states.length === 0) {
        error.value = t('subscriptions.errors.cycleStateRequired')
        return null
      }
      return { cycleId: form.cycleId, mode: form.cycleMode, states }
    }
    case 'task': {
      const triggers: Array<Record<string, unknown>> = []
      if (form.taskNewCycle) triggers.push({ type: 'new-cycle' })
      if (form.taskDaily) triggers.push({ type: 'daily', time: normalizeTime(form.taskDailyTime) })
      if (form.taskBefore) {
        const minutes = Math.floor(Number(form.taskBeforeMinutes))
        if (!Number.isFinite(minutes) || minutes < 5 || minutes > 10080) {
          error.value = t('subscriptions.errors.invalidMinutes')
          return null
        }
        triggers.push({ type: 'before-expiry', minutes })
      }
      if (form.taskLast) {
        triggers.push({ type: 'last-before-expiry', time: normalizeTime(form.taskLastTime) })
      }
      if (triggers.length === 0) {
        error.value = t('subscriptions.errors.triggerRequired')
        return null
      }
      return { sourceKey: form.taskSource, triggers }
    }
    case 'calendarSeason': {
      const triggers: Array<Record<string, unknown>> = []
      if (form.calendarRefresh) triggers.push({ type: 'refresh' })
      const minutesList = [...new Set(form.calendarBefore.map((value) => Number(value)))]
        .filter((minutes) => Number.isFinite(minutes) && minutes >= 5 && minutes <= 129600)
        .sort((a, b) => b - a)
      for (const minutes of minutesList) triggers.push({ type: 'before-expiry', minutes })
      if (triggers.length === 0) {
        error.value = t('subscriptions.errors.triggerRequired')
        return null
      }
      return { triggers }
    }
    case 'voidTrader': {
      const triggers: Array<Record<string, unknown>> = []
      if (form.voidArrival) triggers.push({ type: 'arrival' })
      for (const minutes of form.voidLeave) triggers.push({ type: 'before-expiry', minutes })
      if (triggers.length === 0) {
        error.value = t('subscriptions.errors.triggerRequired')
        return null
      }
      return { triggers }
    }
    case 'weaponShop': {
      if (form.weaponMode === 'refresh') {
        return { shopId: form.weaponShopId, mode: 'refresh', weaponKeys: [], elements: [] }
      }
      let minBonus: number | undefined
      if (String(form.weaponMinBonus).trim() !== '') {
        const parsed = Math.floor(Number(form.weaponMinBonus))
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
          error.value = t('subscriptions.errors.invalidBonus')
          return null
        }
        minBonus = parsed
      }
      if (
        form.weaponKeys.length === 0 &&
        form.weaponElements.length === 0 &&
        minBonus === undefined
      ) {
        error.value = t('subscriptions.errors.weaponFilterRequired')
        return null
      }
      return {
        shopId: form.weaponShopId,
        mode: 'offer',
        weaponKeys: form.weaponKeys,
        elements: form.weaponElements,
        ...(minBonus !== undefined ? { minBonus } : {}),
      }
    }
    case 'darvo': {
      if (form.darvoMode === 'any') return { mode: 'any', itemKeys: [] }
      if (form.darvoItems.length === 0) {
        error.value = t('subscriptions.errors.itemRequired')
        return null
      }
      return { mode: 'items', itemKeys: form.darvoItems.map((item) => item.uniqueName) }
    }
    case 'arbitration': {
      const timings: Array<Record<string, unknown>> = []
      if (form.arbiStart) timings.push({ type: 'start' })
      for (const minutes of form.arbiBefore) timings.push({ type: 'before-start', minutes })
      if (timings.length === 0) {
        error.value = t('subscriptions.errors.timingRequired')
        return null
      }
      return {
        missionTypes: form.arbiMissionTypes,
        factions: form.arbiFactions,
        timings,
      }
    }
    case 'fissure':
      return {
        eras: form.fissureEras,
        kinds: form.fissureKinds,
        missionTypes: form.fissureMissionTypes,
        factions: form.fissureFactions,
      }
    case 'bountyRotation': {
      if (form.bountyHubIds.length === 0) {
        error.value = t('subscriptions.errors.hubRequired')
        return null
      }
      return { hubIds: form.bountyHubIds }
    }
    case 'alert':
      return { missionTypes: form.alertMissionTypes, factions: form.alertFactions }
    case 'invasion':
      return {
        missionTypes: form.invasionMissionTypes,
        attackerFactions: form.invasionAttackers,
        defenderFactions: form.invasionDefenders,
        rewardKeys: form.invasionRewardItems.map((item) => item.uniqueName),
      }
    case 'event': {
      if (form.eventMode === 'any') return { mode: 'any', eventIds: [] }
      if (form.eventIds.length === 0) {
        error.value = t('subscriptions.errors.eventRequired')
        return null
      }
      return { mode: 'specific', eventIds: form.eventIds }
    }
    case 'sentientOutpost':
      return {}
    default:
      return null
  }
}

const supportedDarvoKeys = computed(() => new Set(form.darvoItems.map((item) => item.uniqueName)))

function toggleDarvoItem(item: SelectedItem) {
  if (supportedDarvoKeys.value.has(item.uniqueName)) {
    form.darvoItems = form.darvoItems.filter((entry) => entry.uniqueName !== item.uniqueName)
  } else {
    form.darvoItems = [...form.darvoItems, item]
  }
}

async function searchDarvoItems() {
  const query = form.darvoQuery.trim()
  if (!query) {
    form.darvoResults = []
    return
  }
  darvoSearching.value = true
  try {
    const result = await fetchItems(toWorldStateLang(preferences.locale), { q: query, page: 1 })
    form.darvoResults = result.items.slice(0, 20).map((item) => ({
      uniqueName: item.uniqueName,
      name: item.name,
    }))
  } catch {
    form.darvoResults = []
    error.value = t('subscriptions.errors.itemSearchFailed')
  } finally {
    darvoSearching.value = false
  }
}

const selectedInvasionRewardKeys = computed(
  () => new Set(form.invasionRewardItems.map((item) => item.uniqueName)),
)

function toggleInvasionReward(item: SelectedItem) {
  if (selectedInvasionRewardKeys.value.has(item.uniqueName)) {
    form.invasionRewardItems = form.invasionRewardItems.filter(
      (entry) => entry.uniqueName !== item.uniqueName,
    )
  } else {
    form.invasionRewardItems = [...form.invasionRewardItems, item]
  }
}

async function searchInvasionRewards() {
  const query = form.invasionRewardQuery.trim()
  if (!query) {
    form.invasionRewardResults = []
    return
  }
  invasionRewardSearching.value = true
  try {
    const result = await fetchItems(toWorldStateLang(preferences.locale), { q: query, page: 1 })
    form.invasionRewardResults = result.items.slice(0, 20).map((item) => ({
      uniqueName: item.uniqueName,
      name: item.name,
    }))
  } catch {
    form.invasionRewardResults = []
    error.value = t('subscriptions.errors.itemSearchFailed')
  } finally {
    invasionRewardSearching.value = false
  }
}

async function handleSave() {
  if (saving.value) return
  error.value = ''
  if (form.enabled && form.deviceIds.length === 0) {
    error.value = t('subscriptions.errors.devicesRequiredWhenEnabled')
    return
  }
  const params = buildParams()
  if (!params) return
  saving.value = true
  try {
    if (props.subscription) {
      await updateSubscription(props.subscription.id, {
        params,
        deviceIds: form.deviceIds,
        timezone: form.timezone,
        enabled: form.enabled,
      })
    } else {
      await createSubscription({
        realm: getActiveRealm(),
        type: form.type,
        params,
        deviceIds: form.deviceIds,
        timezone: form.timezone,
        enabled: form.enabled,
      })
    }
    toast.add({
      title: t('subscriptions.saved'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    emit('saved')
    open.value = false
  } catch {
    error.value = t('subscriptions.errors.saveFailed')
  } finally {
    saving.value = false
  }
}

const editing = computed(() => Boolean(props.subscription))
</script>

<template>
  <UModal
    v-model:open="open"
    :title="editing ? t('subscriptions.editor.editTitle') : t('subscriptions.editor.createTitle')"
    :description="t('subscriptions.editor.description')"
    :ui="{ content: 'sm:max-w-3xl' }">
    <template #body>
      <div class="max-h-[72vh] space-y-5 overflow-y-auto px-1" data-testid="subscription-editor">
        <section v-if="!editing" class="space-y-2">
          <p class="text-xs font-semibold tracking-wide text-muted uppercase">
            {{ t('subscriptions.editor.type') }}
          </p>
          <div class="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            <UButton
              v-for="option in typeOptions"
              :key="option.key"
              type="button"
              :color="form.type === option.key ? 'primary' : 'neutral'"
              :variant="form.type === option.key ? 'soft' : 'outline'"
              class="h-auto w-full items-start justify-start gap-2 rounded-xl p-2.5 text-left"
              :aria-pressed="form.type === option.key"
              :data-testid="`subscription-type-${option.key}`"
              @click="form.type = option.key">
              <UIcon
                :name="option.icon"
                class="mt-0.5 size-4 shrink-0"
                :class="form.type === option.key ? 'text-primary' : 'text-muted'" />
              <span class="min-w-0 whitespace-normal">
                <span class="block text-xs font-semibold text-highlighted">{{ option.label }}</span>
                <span class="mt-0.5 block text-[11px] leading-4 text-muted">
                  {{ option.description }}
                </span>
              </span>
            </UButton>
          </div>
        </section>
        <section
          v-else
          class="flex items-center gap-2 rounded-xl border border-default bg-elevated/30 px-3 py-2 text-sm">
          <UIcon :name="TYPE_ICONS[form.type]" class="size-4 text-primary" />
          <span class="font-medium text-highlighted">
            {{ t(`subscriptions.types.${form.type}`) }}
          </span>
        </section>

        <!-- Cycle -->
        <section v-if="form.type === 'cycle'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.cycle') }}</p>
            <OptionChipSelect
              v-model="form.cycleId"
              :options="cycleOptions"
              test-id-prefix="cycle-option" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.mode') }}</p>
            <OptionChipSelect
              v-model="form.cycleMode"
              :options="cycleModeOptions"
              test-id-prefix="cycle-mode" />
          </div>
          <div v-if="form.cycleMode !== 'change'" class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.states') }}</p>
            <OptionChipGroup
              v-model="form.cycleStates"
              :options="cycleStateOptions"
              test-id-prefix="cycle-state" />
          </div>
        </section>

        <!-- Task -->
        <section v-if="form.type === 'task'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.taskSource') }}</p>
            <OptionChipSelect
              v-model="form.taskSource"
              :options="taskSourceOptions"
              test-id-prefix="task-source" />
          </div>
          <div class="space-y-2">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.triggers') }}</p>
            <div class="space-y-3 rounded-xl border border-default bg-elevated/20 p-3">
              <UCheckbox
                v-model="form.taskNewCycle"
                :label="t('subscriptions.editor.taskTriggers.newCycle')" />
              <div class="flex flex-wrap items-center gap-2">
                <UCheckbox
                  v-model="form.taskDaily"
                  :label="t('subscriptions.editor.taskTriggers.daily')" />
                <UInput
                  v-model="form.taskDailyTime"
                  type="time"
                  class="w-32"
                  :disabled="!form.taskDaily"
                  @click="!form.taskDaily && toggleTaskTime('taskDaily')" />
              </div>
              <div class="space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <UCheckbox
                    v-model="form.taskBefore"
                    :label="t('subscriptions.editor.taskTriggers.beforeExpiry')" />
                  <UInputNumber
                    v-model="form.taskBeforeMinutes"
                    :min="5"
                    :max="10080"
                    :increment="false"
                    :decrement="false"
                    class="w-32"
                    :disabled="!form.taskBefore" />
                  <span class="text-xs text-muted">{{ t('subscriptions.editor.minutes') }}</span>
                </div>
                <div class="flex flex-wrap items-center gap-1.5 pl-6">
                  <UButton
                    v-for="minutes in TASK_BEFORE_PRESETS"
                    :key="minutes"
                    type="button"
                    size="xs"
                    class="rounded-full"
                    :color="
                      form.taskBefore && Number(form.taskBeforeMinutes) === minutes
                        ? 'primary'
                        : 'neutral'
                    "
                    :variant="
                      form.taskBefore && Number(form.taskBeforeMinutes) === minutes
                        ? 'solid'
                        : 'outline'
                    "
                    :data-testid="`task-before-preset-${minutes}`"
                    @click="selectTaskBeforePreset(minutes)">
                    {{ taskBeforePresetLabel(minutes) }}
                  </UButton>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <UCheckbox
                  v-model="form.taskLast"
                  :label="t('subscriptions.editor.taskTriggers.lastBeforeExpiry')" />
                <UInput
                  v-model="form.taskLastTime"
                  type="time"
                  class="w-32"
                  :disabled="!form.taskLast" />
              </div>
            </div>
            <p class="text-xs text-muted">{{ t('subscriptions.editor.taskHint') }}</p>
          </div>
        </section>

        <!-- 1999 calendar season -->
        <section v-if="form.type === 'calendarSeason'" class="space-y-3">
          <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.triggers') }}</p>
          <div class="space-y-3 rounded-xl border border-default bg-elevated/20 p-3">
            <UCheckbox
              v-model="form.calendarRefresh"
              :label="t('subscriptions.editor.calendarTriggers.refresh')"
              data-testid="calendar-refresh-trigger" />
            <div class="space-y-1.5">
              <p class="text-xs text-muted">
                {{ t('subscriptions.editor.calendarTriggers.beforeExpiry') }}
              </p>
              <OptionChipGroup
                v-model="form.calendarBefore"
                :options="calendarBeforeOptions"
                test-id-prefix="calendar-before" />
            </div>
            <p class="text-xs text-muted">{{ t('subscriptions.editor.calendarHint') }}</p>
          </div>
        </section>

        <!-- Void trader -->
        <section v-if="form.type === 'voidTrader'" class="space-y-3">
          <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.triggers') }}</p>
          <div class="space-y-3 rounded-xl border border-default bg-elevated/20 p-3">
            <UCheckbox
              v-model="form.voidArrival"
              :label="t('subscriptions.editor.voidTriggers.arrival')" />
            <div class="space-y-1.5">
              <p class="text-xs text-muted">
                {{ t('subscriptions.editor.voidTriggers.beforeExpiry') }}
              </p>
              <div class="flex flex-wrap gap-1.5">
                <UButton
                  v-for="minutes in VOID_LEAVE_PRESETS"
                  :key="minutes"
                  type="button"
                  size="xs"
                  class="rounded-full"
                  :color="form.voidLeave.includes(minutes) ? 'primary' : 'neutral'"
                  :variant="form.voidLeave.includes(minutes) ? 'solid' : 'outline'"
                  :aria-pressed="form.voidLeave.includes(minutes)"
                  :data-testid="`void-leave-${minutes}`"
                  @click="
                    form.voidLeave = form.voidLeave.includes(minutes)
                      ? form.voidLeave.filter((value) => value !== minutes)
                      : [...form.voidLeave, minutes]
                  ">
                  {{ t(`subscriptions.editor.voidTriggers.${VOID_LEAVE_LABEL_KEYS[minutes]}`) }}
                </UButton>
              </div>
            </div>
          </div>
        </section>

        <!-- Weapon shop -->
        <section v-if="form.type === 'weaponShop'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.shop') }}</p>
            <OptionChipSelect
              v-model="form.weaponShopId"
              :options="shopOptions"
              test-id-prefix="weapon-shop" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.mode') }}</p>
            <OptionChipSelect
              v-model="form.weaponMode"
              :options="weaponModeOptions"
              test-id-prefix="weapon-mode" />
          </div>
          <template v-if="form.weaponMode === 'offer'">
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.weapons') }}</p>
              <OptionChipGroup
                v-model="form.weaponKeys"
                :options="
                  shopWeapons.map((weapon) => ({ key: weapon.uniqueName, label: weapon.name }))
                "
                test-id-prefix="weapon-option" />
            </div>
            <div class="space-y-1.5">
              <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.elements') }}</p>
              <OptionChipGroup
                v-model="form.weaponElements"
                :options="elementOptions"
                test-id-prefix="element-option" />
            </div>
            <label class="block max-w-52 space-y-1">
              <span class="text-xs font-medium text-muted">
                {{ t('subscriptions.editor.minBonus') }}
              </span>
              <UInput
                v-model="form.weaponMinBonus"
                type="number"
                :min="0"
                :max="100"
                class="w-full"
                :placeholder="t('subscriptions.editor.minBonusPlaceholder')" />
            </label>
            <p class="text-xs text-muted">{{ t('subscriptions.editor.weaponHint') }}</p>
          </template>
        </section>

        <!-- Darvo -->
        <section v-if="form.type === 'darvo'" class="space-y-3">
          <OptionChipSelect
            v-model="form.darvoMode"
            :options="darvoModeOptions"
            test-id-prefix="darvo-mode" />
          <template v-if="form.darvoMode === 'items'">
            <div class="flex gap-2">
              <UInput
                v-model="form.darvoQuery"
                icon="i-tabler-search"
                class="min-w-0 flex-1"
                :placeholder="t('subscriptions.editor.itemSearchPlaceholder')"
                data-testid="darvo-item-search"
                @keydown.enter.prevent="searchDarvoItems" />
              <UButton
                type="button"
                variant="outline"
                color="neutral"
                :loading="darvoSearching"
                data-testid="darvo-item-search-button"
                @click="searchDarvoItems">
                {{ t('subscriptions.editor.search') }}
              </UButton>
            </div>
            <div
              v-if="form.darvoResults.length > 0"
              class="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-default p-2">
              <UButton
                v-for="item in form.darvoResults"
                :key="item.uniqueName"
                type="button"
                variant="ghost"
                color="neutral"
                block
                class="justify-between"
                @click="toggleDarvoItem(item)">
                <span class="truncate">{{ item.name }}</span>
                <UIcon
                  :name="
                    supportedDarvoKeys.has(item.uniqueName) ? 'i-tabler-check' : 'i-tabler-plus'
                  "
                  class="size-4 shrink-0"
                  :class="
                    supportedDarvoKeys.has(item.uniqueName) ? 'text-primary' : 'text-muted'
                  " />
              </UButton>
            </div>
            <div v-if="form.darvoItems.length > 0" class="flex flex-wrap gap-1.5">
              <UButton
                v-for="item in form.darvoItems"
                :key="item.uniqueName"
                type="button"
                size="xs"
                color="primary"
                variant="soft"
                class="rounded-full"
                trailing-icon="i-tabler-x"
                @click="toggleDarvoItem(item)">
                {{ item.name }}
              </UButton>
            </div>
          </template>
        </section>

        <!-- Arbitration -->
        <section v-if="form.type === 'arbitration'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('subscriptions.editor.missionTypes') }}
            </p>
            <OptionChipGroup
              v-model="form.arbiMissionTypes"
              :options="missionOptions"
              test-id-prefix="arbi-mission" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.factions') }}</p>
            <OptionChipGroup
              v-model="form.arbiFactions"
              :options="factionOptions"
              test-id-prefix="arbi-faction" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.timings') }}</p>
            <div class="flex flex-wrap gap-1.5">
              <UButton
                type="button"
                size="xs"
                class="rounded-full"
                :color="form.arbiStart ? 'primary' : 'neutral'"
                :variant="form.arbiStart ? 'solid' : 'outline'"
                :aria-pressed="form.arbiStart"
                data-testid="arbi-start"
                @click="form.arbiStart = !form.arbiStart">
                {{ t('subscriptions.editor.timingStart') }}
              </UButton>
              <UButton
                v-for="minutes in [30, 60]"
                :key="minutes"
                type="button"
                size="xs"
                class="rounded-full"
                :color="form.arbiBefore.includes(minutes) ? 'primary' : 'neutral'"
                :variant="form.arbiBefore.includes(minutes) ? 'solid' : 'outline'"
                :aria-pressed="form.arbiBefore.includes(minutes)"
                :data-testid="`arbi-before-${minutes}`"
                @click="
                  form.arbiBefore = form.arbiBefore.includes(minutes)
                    ? form.arbiBefore.filter((value) => value !== minutes)
                    : [...form.arbiBefore, minutes]
                ">
                {{ t('subscriptions.editor.beforeStart', { minutes }) }}
              </UButton>
            </div>
          </div>
        </section>

        <!-- Fissure -->
        <section v-if="form.type === 'fissure'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.eras') }}</p>
            <OptionChipGroup
              v-model="form.fissureEras"
              :options="eraOptions"
              test-id-prefix="fissure-era" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.kinds') }}</p>
            <OptionChipGroup
              v-model="form.fissureKinds"
              :options="kindOptions"
              test-id-prefix="fissure-kind" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('subscriptions.editor.missionTypes') }}
            </p>
            <OptionChipGroup
              v-model="form.fissureMissionTypes"
              :options="missionOptions"
              test-id-prefix="fissure-mission" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.factions') }}</p>
            <OptionChipGroup
              v-model="form.fissureFactions"
              :options="factionOptions"
              test-id-prefix="fissure-faction" />
          </div>
          <p class="text-xs text-muted">{{ t('subscriptions.editor.anyHint') }}</p>
        </section>

        <!-- Bounty rotation -->
        <section v-if="form.type === 'bountyRotation'" class="space-y-1.5">
          <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.hubs') }}</p>
          <OptionChipGroup
            v-model="form.bountyHubIds"
            :options="hubOptions"
            test-id-prefix="bounty-hub" />
        </section>

        <!-- Alert -->
        <section v-if="form.type === 'alert'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('subscriptions.editor.missionTypes') }}
            </p>
            <OptionChipGroup
              v-model="form.alertMissionTypes"
              :options="missionOptions"
              test-id-prefix="alert-mission" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.factions') }}</p>
            <OptionChipGroup
              v-model="form.alertFactions"
              :options="factionOptions"
              test-id-prefix="alert-faction" />
          </div>
          <p class="text-xs text-muted">{{ t('subscriptions.editor.anyHint') }}</p>
        </section>

        <!-- Invasion -->
        <section v-if="form.type === 'invasion'" class="space-y-3">
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('subscriptions.editor.missionTypes') }}
            </p>
            <OptionChipGroup
              v-model="form.invasionMissionTypes"
              :options="missionOptions"
              test-id-prefix="invasion-mission" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('subscriptions.editor.attackerFactions') }}
            </p>
            <OptionChipGroup
              v-model="form.invasionAttackers"
              :options="factionOptions"
              test-id-prefix="invasion-attacker" />
          </div>
          <div class="space-y-1.5">
            <p class="text-xs font-medium text-muted">
              {{ t('subscriptions.editor.invasionRewards') }}
            </p>
            <div class="flex gap-2">
              <UInput
                v-model="form.invasionRewardQuery"
                icon="i-tabler-search"
                class="min-w-0 flex-1"
                :placeholder="t('subscriptions.editor.invasionRewardSearchPlaceholder')"
                data-testid="invasion-reward-search"
                @keydown.enter.prevent="searchInvasionRewards" />
              <UButton
                type="button"
                variant="outline"
                color="neutral"
                :loading="invasionRewardSearching"
                data-testid="invasion-reward-search-button"
                @click="searchInvasionRewards">
                {{ t('subscriptions.editor.search') }}
              </UButton>
            </div>
            <div
              v-if="form.invasionRewardResults.length > 0"
              class="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-default p-2">
              <UButton
                v-for="item in form.invasionRewardResults"
                :key="item.uniqueName"
                type="button"
                variant="ghost"
                color="neutral"
                block
                class="justify-between"
                @click="toggleInvasionReward(item)">
                <span class="truncate">{{ item.name }}</span>
                <UIcon
                  :name="
                    selectedInvasionRewardKeys.has(item.uniqueName)
                      ? 'i-tabler-check'
                      : 'i-tabler-plus'
                  "
                  class="size-4 shrink-0"
                  :class="
                    selectedInvasionRewardKeys.has(item.uniqueName) ? 'text-primary' : 'text-muted'
                  " />
              </UButton>
            </div>
            <div v-if="form.invasionRewardItems.length > 0" class="flex flex-wrap gap-1.5">
              <UButton
                v-for="item in form.invasionRewardItems"
                :key="item.uniqueName"
                type="button"
                size="xs"
                color="primary"
                variant="soft"
                class="rounded-full"
                trailing-icon="i-tabler-x"
                @click="toggleInvasionReward(item)">
                {{ item.name }}
              </UButton>
            </div>
          </div>
          <p class="text-xs text-muted">{{ t('subscriptions.editor.anyHint') }}</p>
        </section>

        <!-- Event -->
        <section v-if="form.type === 'event'" class="space-y-3">
          <OptionChipSelect
            v-model="form.eventMode"
            :options="eventModeOptions"
            test-id-prefix="event-mode" />
          <template v-if="form.eventMode === 'specific'">
            <div
              v-if="(catalog?.currentEvents ?? []).length > 0"
              class="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-default p-2">
              <UCheckbox
                v-for="event in catalog?.currentEvents ?? []"
                :key="event.id"
                :model-value="form.eventIds.includes(event.id)"
                :label="event.label"
                class="items-start px-2 py-1.5"
                @update:model-value="
                  (checked: boolean) =>
                    (form.eventIds = checked
                      ? [...form.eventIds, event.id]
                      : form.eventIds.filter((id) => id !== event.id))
                " />
            </div>
            <p v-else class="text-xs text-muted">{{ t('subscriptions.editor.noCurrentEvents') }}</p>
          </template>
        </section>

        <!-- Sentient -->
        <section v-if="form.type === 'sentientOutpost'">
          <p class="text-sm text-muted">{{ t('subscriptions.editor.sentientHint') }}</p>
        </section>

        <!-- Delivery -->
        <section class="space-y-3 border-t border-default pt-4">
          <div class="space-y-2">
            <p class="text-xs font-semibold tracking-wide text-muted uppercase">
              {{ t('subscriptions.editor.devices') }}
            </p>
            <p class="text-xs text-muted">{{ t('subscriptions.editor.devicesHint') }}</p>

            <div
              v-if="!currentDeviceRegistered"
              class="rounded-xl border border-dashed border-default bg-elevated/20 p-3"
              data-testid="current-device-consent">
              <p class="text-sm font-medium text-highlighted">
                {{ t('subscriptions.editor.currentDeviceTitle') }}
              </p>
              <p class="mt-1 text-xs text-muted">
                {{ t('subscriptions.editor.currentDeviceHint') }}
              </p>
              <UButton
                class="mt-2"
                size="sm"
                icon="i-tabler-bell-plus"
                :loading="enablingDevice"
                data-testid="subscription-enable-current-device"
                @click="handleEnableCurrentDevice">
                {{ t('subscriptions.editor.enableCurrentDevice') }}
              </UButton>
            </div>

            <div
              v-if="orderedDevices.length > 0"
              class="flex flex-wrap items-center gap-1.5"
              data-testid="subscription-device-list">
              <UButton
                type="button"
                size="xs"
                class="rounded-full"
                :color="allDevicesSelected ? 'primary' : 'neutral'"
                :variant="allDevicesSelected ? 'solid' : 'soft'"
                :aria-pressed="allDevicesSelected"
                data-testid="subscription-device-all"
                @click="toggleAllDevices">
                {{ t('subscriptions.editor.allDevices') }}
              </UButton>
              <UButton
                v-for="device in orderedDevices"
                :key="device.id"
                type="button"
                size="xs"
                class="rounded-full"
                :color="form.deviceIds.includes(device.id) ? 'primary' : 'neutral'"
                :variant="form.deviceIds.includes(device.id) ? 'solid' : 'soft'"
                :aria-pressed="form.deviceIds.includes(device.id)"
                :data-testid="`subscription-device-${device.id}`"
                @click="toggleDevice(device.id)">
                {{ deviceTitle(device) }}
                <span v-if="device.id === currentDeviceId">
                  （{{ t('subscriptions.currentDevice') }}）
                </span>
              </UButton>
            </div>
          </div>
          <div class="block max-w-md space-y-1">
            <p class="text-xs font-medium text-muted">{{ t('subscriptions.editor.timezone') }}</p>
            <USelectMenu
              v-model="form.timezone"
              :items="timezoneOptions"
              :search-input="{ placeholder: t('subscriptions.editor.timezoneSearchPlaceholder') }"
              class="w-full"
              data-testid="subscription-timezone" />
            <p class="text-xs text-muted">{{ t('subscriptions.editor.timezoneHint') }}</p>
          </div>
          <div
            class="flex items-center justify-between gap-3 rounded-xl border border-default bg-elevated/20 px-3 py-2.5">
            <div class="min-w-0">
              <p class="text-sm font-medium text-highlighted">
                {{ t('subscriptions.editor.enabled') }}
              </p>
              <p class="mt-0.5 text-xs text-muted">{{ t('subscriptions.editor.enabledHint') }}</p>
            </div>
            <USwitch
              v-model="form.enabled"
              color="primary"
              :aria-label="t('subscriptions.editor.enabled')"
              data-testid="subscription-enabled-switch" />
          </div>
        </section>

        <UAlert
          v-if="error"
          color="error"
          icon="i-tabler-alert-circle"
          :title="error"
          data-testid="subscription-editor-error" />

        <div class="flex flex-wrap justify-end gap-2 border-t border-default pt-4">
          <UButton variant="outline" color="neutral" :disabled="saving" @click="open = false">
            {{ t('subscriptions.cancel') }}
          </UButton>
          <UButton :loading="saving" data-testid="subscription-save" @click="handleSave">
            {{ t('subscriptions.save') }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
