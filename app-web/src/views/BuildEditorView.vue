<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  createCommunityBuild,
  deleteCommunityBuild,
  fetchCommunityBuild,
  fetchSimulatorConfig,
  fetchSimulatorTargets,
  getCommunityErrorInfo,
  updateCommunityBuild,
  type CommunityBuildStatus,
  type CommunityBuildValidationError,
  type CommunityLoadout,
  type CommunityLoadoutSlot,
  type CommunityRealm,
  type SimulatorArcaneDto,
  type SimulatorCategory,
  type SimulatorConfigDto,
  type SimulatorModDto,
  type SimulatorSlotDto,
  type SimulatorTargetDto,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityBuildStatsPanel from '@/components/CommunityBuildStatsPanel.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import {
  SELECTABLE_POLARITIES,
  calculateLoadoutStats,
  communityErrorMessage,
  findArcane,
  findMod,
  getModsForSlot,
  normalizeAndValidateLoadout,
  normalizeLoadout,
  polarityColor,
  polarityMatches,
  summarizeLoadout,
  validationErrorMessage,
} from '@/lib/community'
import { normalizeOptionalQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

type SaveStatus = 'draft' | 'published'

interface PickerItem {
  id: string
  name: string
  nameEn: string
  imageUrl: string | null
  polarity: string | null
  polarityName: string | null
  drain: number | null
  maxRank: number
  typeName: string
  effects: string
}

interface EditorSlotView {
  slot: SimulatorSlotDto
  label: string
  state: CommunityLoadoutSlot
  mod: SimulatorModDto | null
  arcane: SimulatorArcaneDto | null
  cost: string
  costKind: 'bonus' | 'used' | 'over' | null
  hasError: boolean
}

const CATEGORY_OPTIONS: { value: SimulatorCategory; key: string }[] = [
  { value: 'warframes', key: 'warframes' },
  { value: 'primary', key: 'primary' },
  { value: 'secondary', key: 'secondary' },
  { value: 'melee', key: 'melee' },
  { value: 'companions', key: 'companions' },
]

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const translate = (key: string, params?: Record<string, string | number>) =>
  params ? t(key, params) : t(key)

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const isEdit = computed(() => route.name === 'community-build-edit')
const editId = computed(() => {
  const value = route.params.id
  return typeof value === 'string' ? value.trim() : ''
})
const selectedTargetId = ref<string | null>(
  isEdit.value ? null : normalizeOptionalQuery(route.query.target),
)
const sourceId = computed(() =>
  isEdit.value ? '' : (normalizeOptionalQuery(route.query.source) ?? ''),
)

watch(
  () => [route.query.target, route.query.source],
  ([value, source]) => {
    if (isEdit.value) return
    const nextSource = normalizeOptionalQuery(source) ?? ''
    if (!nextSource) {
      selectedTargetId.value = normalizeOptionalQuery(value)
    }
  },
)

const buildQuery = useQuery({
  queryKey: computed(() => communityKeys.build(realm.value, apiLang.value, editId.value)),
  queryFn: () => fetchCommunityBuild(editId.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(user.value) && isEdit.value && Boolean(editId.value)),
  retry: 1,
})
const build = computed(() => buildQuery.data.value ?? null)

const sourceQuery = useQuery({
  queryKey: computed(() => communityKeys.build(realm.value, apiLang.value, sourceId.value)),
  queryFn: () => fetchCommunityBuild(sourceId.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(user.value) && !isEdit.value && Boolean(sourceId.value)),
  retry: 1,
})
const sourceBuild = computed(() => sourceQuery.data.value ?? null)
const copyMode = computed(
  () => !isEdit.value && Boolean(sourceId.value) && !selectedTargetId.value,
)

const configTargetId = computed(() => {
  if (isEdit.value) return build.value?.targetId ?? ''
  if (copyMode.value) return sourceBuild.value?.targetId ?? ''
  return selectedTargetId.value ?? ''
})

const configQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.simulatorConfig(realm.value, apiLang.value, configTargetId.value),
  ),
  queryFn: () =>
    fetchSimulatorConfig({ realm: realm.value, lang: apiLang.value, itemId: configTargetId.value }),
  enabled: computed(
    () =>
      Boolean(user.value) &&
      Boolean(configTargetId.value) &&
      (isEdit.value ? Boolean(build.value) : copyMode.value ? Boolean(sourceBuild.value) : true),
  ),
  retry: 1,
})
const config = computed<SimulatorConfigDto | null>(() => configQuery.data.value ?? null)
const target = computed<SimulatorTargetDto | null>(() => config.value?.target ?? null)

const showTargetPicker = computed(
  () => !isEdit.value && !selectedTargetId.value && !sourceId.value,
)

const targetSearchInput = ref('')
const targetSearchQuery = ref('')
let targetSearchTimer: number | undefined
watch(targetSearchInput, (value) => {
  if (targetSearchTimer !== undefined) window.clearTimeout(targetSearchTimer)
  targetSearchTimer = window.setTimeout(() => {
    targetSearchQuery.value = value.trim()
    targetPage.value = 1
  }, 250)
})
onBeforeUnmount(() => {
  if (targetSearchTimer !== undefined) window.clearTimeout(targetSearchTimer)
})
const targetCategory = ref<SimulatorCategory | null>(null)
const targetPage = ref(1)

const targetsQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.simulatorTargets(
      realm.value,
      apiLang.value,
      targetSearchQuery.value,
      targetCategory.value,
      targetPage.value,
    ),
  ),
  queryFn: () =>
    fetchSimulatorTargets({
      realm: realm.value,
      lang: apiLang.value,
      q: targetSearchQuery.value || undefined,
      category: targetCategory.value,
      page: targetPage.value,
    }),
  enabled: computed(() => Boolean(user.value) && showTargetPicker.value),
  placeholderData: keepPreviousData,
  retry: 1,
})
const targetItems = computed(() => targetsQuery.data.value?.items ?? [])

watch(
  () => targetsQuery.data.value,
  (value) => {
    if (value && targetPage.value > value.totalPages) targetPage.value = value.totalPages
  },
)

function setTargetCategory(value: SimulatorCategory | null) {
  targetCategory.value = value
  targetPage.value = 1
}

function replaceQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) next[key] = value
    else delete next[key]
  }
  void router.replace({ query: next })
}

function chooseTarget(id: string) {
  selectedTargetId.value = id
  replaceQuery({ target: id, source: undefined })
}

function clearTarget() {
  selectedTargetId.value = null
  replaceQuery({ target: undefined, source: undefined })
}

const buildTitle = ref('')
const description = ref('')
const loadout = ref<CommunityLoadout>({ slots: [] })
const initializedKey = ref<string | null>(null)
const submitAttempted = ref(false)
const savingStatus = ref<SaveStatus | null>(null)
const saveError = ref('')
const deleting = ref(false)

const serverStatus = computed<CommunityBuildStatus | null>(() =>
  isEdit.value ? (build.value?.status ?? null) : null,
)
const locked = computed(() => serverStatus.value === 'hidden')
const isDraftMode = computed(
  () => !isEdit.value || serverStatus.value === 'draft' || serverStatus.value === null,
)

watch(
  [target, () => (isEdit.value ? build.value : sourceBuild.value), isEdit, editId, copyMode],
  () => {
    const current = target.value
    if (!current) return
    if (isEdit.value) {
      const loaded = build.value
      if (!loaded) return
      const key = `edit:${loaded.id}:${loaded.updatedAt}`
      if (initializedKey.value === key) return
      initializedKey.value = key
      buildTitle.value = loaded.title
      description.value = loaded.description
      loadout.value = normalizeLoadout(current, loaded.loadout)
    } else if (copyMode.value) {
      const source = sourceBuild.value
      if (!source) return
      const key = `copy:${source.id}:${source.updatedAt}`
      if (initializedKey.value === key) return
      initializedKey.value = key
      buildTitle.value = source.title.slice(0, 80)
      description.value = source.description
      loadout.value = normalizeLoadout(current, source.loadout)
    } else {
      const key = `new:${current.id}`
      if (initializedKey.value === key) return
      initializedKey.value = key
      buildTitle.value = ''
      description.value = ''
      loadout.value = normalizeLoadout(current, undefined)
    }
    submitAttempted.value = false
    saveError.value = ''
  },
  { immediate: true },
)

const validation = computed(() =>
  target.value ? normalizeAndValidateLoadout(target.value, loadout.value) : null,
)
const errors = computed<CommunityBuildValidationError[]>(
  () => validation.value?.errors ?? [],
)
const summary = computed(() =>
  target.value ? summarizeLoadout(target.value, loadout.value) : null,
)
const stats = computed(() =>
  target.value ? calculateLoadoutStats(target.value, loadout.value) : null,
)

const polarityOptions = SELECTABLE_POLARITIES
const polaritySelectItems = computed<Array<{ value: string; label: string }>>(() =>
  polarityOptions.map((polarity) => ({ value: polarity, label: polarityLabel(polarity) })),
)

function polarityLabel(polarity: string): string {
  return t(`community.polarities.${polarity}`)
}

function slotLabel(slot: SimulatorSlotDto): string {
  if (slot.kind === 'normal') return `${t('community.slots.normal')} ${slot.index + 1}`
  if (slot.kind === 'arcane') return `${t('community.slots.arcane')} ${slot.index + 1}`
  return t(`community.slots.${slot.kind}`)
}

function slotLabelByKey(slotKey: string | null): string {
  if (!slotKey || !target.value) return ''
  const slot = target.value.slots.find((entry) => entry.key === slotKey)
  return slot ? slotLabel(slot) : ''
}

function slotState(slotKey: string): CommunityLoadoutSlot {
  return (
    loadout.value.slots.find((entry) => entry.slotKey === slotKey) ?? {
      slotKey,
      modId: null,
      rank: 0,
      polarity: 'none',
    }
  )
}

function updateSlot(slotKey: string, patch: Partial<CommunityLoadoutSlot>) {
  loadout.value = {
    slots: loadout.value.slots.map((entry) =>
      entry.slotKey === slotKey ? { ...entry, ...patch } : entry,
    ),
  }
}

function setSlotPolarity(slotKey: string, polarity: string) {
  updateSlot(slotKey, { polarity })
}

function onPolaritySelect(slotKey: string, value: unknown) {
  if (typeof value !== 'string' || !value) return
  setSlotPolarity(slotKey, value)
}

function setSlotRank(slotKey: string, rank: number) {
  const current = target.value
  if (!current) return
  const slot = current.slots.find((entry) => entry.key === slotKey)
  if (!slot) return
  const state = slotState(slotKey)
  if (slot.kind === 'arcane') {
    const arcane = findArcane(current, state.modId)
    if (!arcane) return
    const clamped = Math.min(Math.max(0, Math.trunc(rank)), arcane.maxRank)
    updateSlot(slotKey, { rank: clamped })
  } else {
    const mod = findMod(current, state.modId)
    if (!mod) return
    const clamped = Math.min(Math.max(0, Math.trunc(rank)), mod.fusionLimit)
    updateSlot(slotKey, { rank: clamped })
  }
}

function stepRank(slotKey: string, delta: number) {
  setSlotRank(slotKey, slotState(slotKey).rank + delta)
}

function unequip(slotKey: string) {
  updateSlot(slotKey, { modId: null, rank: 0 })
}

const slotViews = computed<EditorSlotView[]>(() => {
  const current = target.value
  if (!current) return []
  const errorSlots = new Set(
    errors.value.map((entry) => entry.slotKey).filter((entry): entry is string => Boolean(entry)),
  )
  return current.slots.map((slot) => {
    const state = slotState(slot.key)
    const mod = slot.kind === 'arcane' ? null : findMod(current, state.modId)
    const arcane = slot.kind === 'arcane' ? findArcane(current, state.modId) : null
    let cost = ''
    let costKind: EditorSlotView['costKind'] = null
    if (mod) {
      const matched = polarityMatches(state.polarity, mod.polarity)
      if (slot.kind === 'aura' || slot.kind === 'stance') {
        cost = `+${(Math.abs(mod.baseDrain) + state.rank) * (matched ? 2 : 1)}`
        costKind = 'bonus'
      } else {
        const used = (Math.max(0, mod.baseDrain) + state.rank) * (matched ? 1 : 2)
        cost = `-${used}`
        costKind = matched ? 'used' : 'over'
      }
    }
    return {
      slot,
      label: slotLabel(slot),
      state,
      mod,
      arcane,
      cost,
      costKind,
      hasError: errorSlots.has(slot.key),
    }
  })
})

function errorText(error: CommunityBuildValidationError): string {
  return validationErrorMessage(error, translate, slotLabelByKey(error.slotKey), summary.value)
}

function describeBuildError(error: unknown): string {
  const info = getCommunityErrorInfo(error)
  if (info.errors && info.errors.length > 0) {
    const first = info.errors[0]!
    return validationErrorMessage(first, translate, slotLabelByKey(first.slotKey), summary.value)
  }
  return communityErrorMessage(error, (key) => t(key))
}

const pickerSlotKey = ref<string | null>(null)
const pickerSearch = ref('')

const pickerSlot = computed<SimulatorSlotDto | null>(() => {
  if (!pickerSlotKey.value || !target.value) return null
  return target.value.slots.find((slot) => slot.key === pickerSlotKey.value) ?? null
})
const pickerIsArcane = computed(() => pickerSlot.value?.kind === 'arcane')
const pickerCurrentId = computed(() =>
  pickerSlotKey.value ? slotState(pickerSlotKey.value).modId : null,
)

const pickerItems = computed<PickerItem[]>(() => {
  const slot = pickerSlot.value
  const current = target.value
  if (!slot || !current) return []
  if (slot.kind === 'arcane') {
    return current.arcanes.map((arcane) => ({
      id: arcane.id,
      name: arcane.name,
      nameEn: arcane.nameEn,
      imageUrl: arcane.imageUrl,
      polarity: null,
      polarityName: null,
      drain: null,
      maxRank: arcane.maxRank,
      typeName: arcane.typeName,
      effects: arcane.effects[0] ?? '',
    }))
  }
  return getModsForSlot(current, slot).map((mod) => ({
    id: mod.id,
    name: mod.name,
    nameEn: mod.nameEn,
    imageUrl: mod.imageUrl,
    polarity: mod.polarity,
    polarityName: mod.polarityName,
    drain: mod.baseDrain,
    maxRank: mod.fusionLimit,
    typeName: mod.typeName,
    effects: mod.effects[0] ?? '',
  }))
})

const filteredPickerItems = computed(() => {
  const queryText = pickerSearch.value.trim().toLowerCase()
  if (!queryText) return pickerItems.value
  return pickerItems.value.filter((item) =>
    `${item.name} ${item.nameEn}`.toLowerCase().includes(queryText),
  )
})

function openPicker(slotKey: string) {
  if (locked.value) return
  pickerSlotKey.value = slotKey
  pickerSearch.value = ''
}

function closePicker() {
  pickerSlotKey.value = null
  pickerSearch.value = ''
}

function isEquippedElsewhere(itemId: string): boolean {
  if (!pickerSlotKey.value) return false
  return loadout.value.slots.some(
    (entry) => entry.slotKey !== pickerSlotKey.value && entry.modId === itemId,
  )
}

function equipFromPicker(item: PickerItem) {
  const slotKey = pickerSlotKey.value
  if (!slotKey || isEquippedElsewhere(item.id)) return
  updateSlot(slotKey, {
    modId: item.id,
    rank: 0,
    polarity: pickerIsArcane.value ? 'none' : slotState(slotKey).polarity,
  })
  closePicker()
}

const titleError = computed(() =>
  submitAttempted.value && !buildTitle.value.trim()
    ? t('community.editor.titleRequired')
    : '',
)

const canSaveDraft = computed(
  () =>
    Boolean(target.value) &&
    !locked.value &&
    savingStatus.value === null &&
    !deleting.value,
)
const canPublish = computed(
  () => canSaveDraft.value && errors.value.length === 0 && Boolean(buildTitle.value.trim()),
)

const headerTitle = computed(() =>
  isEdit.value
    ? t('community.editor.buildEditTitle')
    : t('community.editor.buildCreateTitle'),
)

const backLink = computed(() =>
  isEdit.value
    ? { name: 'community-build-detail', params: { id: editId.value } }
    : copyMode.value && sourceId.value
      ? { name: 'community-build-detail', params: { id: sourceId.value } }
      : { name: 'community', query: { tab: 'builds' } },
)

useHead({ title: headerTitle })

function describeLoadError(): { title: string; message: string } {
  const info = getCommunityErrorInfo(buildQuery.error.value)
  if (info.code === 'BUILD_NOT_FOUND') {
    return {
      title: t('community.detail.notFoundTitle'),
      message: t('community.detail.notFoundDescription'),
    }
  }
  if (info.status === 403) {
    return {
      title: t('community.detail.noPermission'),
      message: t('community.detail.noPermission'),
    }
  }
  return {
    title: t('community.loadError'),
    message: communityErrorMessage(buildQuery.error.value, (key) => t(key)),
  }
}

async function submit(status: SaveStatus) {
  submitAttempted.value = true
  saveError.value = ''
  const current = target.value
  if (!current) return
  if (!buildTitle.value.trim()) return
  if (status === 'published' && errors.value.length > 0) {
    saveError.value = t('community.editor.publishBlocked')
    return
  }
  if (savingStatus.value !== null) return
  savingStatus.value = status
  try {
    const payload = {
      title: buildTitle.value.trim(),
      description: description.value.trim(),
      loadout: loadout.value,
      status,
    }
    let savedId: string
    if (isEdit.value) {
      const updated = await updateCommunityBuild(editId.value, payload, {
        lang: apiLang.value,
      })
      savedId = updated.id
    } else {
      const created = await createCommunityBuild(
        { realm: realm.value, targetId: current.id, ...payload },
        { lang: apiLang.value },
      )
      savedId = created.id
    }
    const toastKey = isEdit.value
      ? status === 'published'
        ? 'community.editor.toast.buildUpdated'
        : 'community.editor.toast.buildDraftSaved'
      : status === 'published'
        ? 'community.editor.toast.buildPublished'
        : 'community.editor.toast.buildDraftSaved'
    toast.add({ title: t(toastKey), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community-build-detail', params: { id: savedId } })
  } catch (error) {
    saveError.value = describeBuildError(error)
  } finally {
    savingStatus.value = null
  }
}

async function removeBuild() {
  if (!isEdit.value || deleting.value || savingStatus.value !== null) return
  deleting.value = true
  saveError.value = ''
  try {
    await deleteCommunityBuild(editId.value)
    toast.add({ title: t('community.editor.toast.buildDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community' })
  } catch (error) {
    saveError.value = describeBuildError(error)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="space-y-6" data-testid="build-editor-page">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <RouterLink
          :to="backLink"
          class="inline-flex items-center gap-1 text-sm text-muted transition hover:text-highlighted"
        >
          <UIcon name="i-tabler-arrow-left" class="size-4" />
          {{ t('community.back') }}
        </RouterLink>
        <h1 class="mt-1 text-2xl font-semibold text-highlighted">{{ headerTitle }}</h1>
      </div>
    </div>

    <div v-if="sessionPending" class="space-y-4" data-testid="build-editor-loading">
      <div class="h-28 animate-pulse rounded-2xl bg-elevated/60" />
      <div class="h-64 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="!user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid="build-editor-guest"
    >
      <div class="flex items-start gap-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"
        >
          <UIcon name="i-tabler-lock" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('community.guestTitle') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ t('community.guestDescription') }}</p>
        </div>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <UButton
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          size="sm"
          icon="i-tabler-login"
        >
          {{ t('community.login') }}
        </UButton>
        <UButton
          :to="{ name: 'register', query: { redirect: route.fullPath } }"
          size="sm"
          variant="outline"
          color="neutral"
        >
          {{ t('community.register') }}
        </UButton>
      </div>
    </div>

    <template v-else>
      <div v-if="isEdit && buildQuery.isPending.value" class="space-y-4">
        <div class="h-28 animate-pulse rounded-2xl bg-elevated/60" />
        <div class="h-64 animate-pulse rounded-2xl bg-elevated/60" />
      </div>

      <div
        v-else-if="isEdit && buildQuery.isError.value"
        class="rounded-2xl border border-error/40 bg-error/5 p-5"
        data-testid="build-editor-load-error"
      >
        <p class="font-medium text-highlighted">{{ describeLoadError().title }}</p>
        <p class="mt-1 text-sm text-muted">{{ describeLoadError().message }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton
            v-if="buildQuery.error.value"
            size="sm"
            variant="outline"
            color="neutral"
            @click="buildQuery.refetch()"
          >
            {{ t('common.retry') }}
          </UButton>
          <UButton :to="{ name: 'community' }" size="sm" variant="outline" color="neutral">
            {{ t('community.backToCommunity') }}
          </UButton>
        </div>
      </div>

      <div
        v-else-if="copyMode && sourceQuery.isPending.value"
        class="space-y-4"
        data-testid="build-editor-source-loading"
      >
        <div class="h-24 animate-pulse rounded-2xl bg-elevated/60" />
        <div class="h-72 animate-pulse rounded-2xl bg-elevated/60" />
      </div>

      <div
        v-else-if="copyMode && sourceQuery.isError.value"
        class="rounded-2xl border border-error/40 bg-error/5 p-5"
        data-testid="build-editor-source-error"
      >
        <p class="font-medium text-highlighted">{{ t('community.loadError') }}</p>
        <p class="mt-1 text-sm text-muted">
          {{ communityErrorMessage(sourceQuery.error.value, (key) => t(key)) }}
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton size="sm" variant="outline" color="neutral" @click="sourceQuery.refetch()">
            {{ t('common.retry') }}
          </UButton>
          <UButton :to="{ name: 'community', query: { tab: 'builds' } }" size="sm" variant="outline" color="neutral">
            {{ t('community.backToCommunity') }}
          </UButton>
        </div>
      </div>

      <section
        v-else-if="showTargetPicker"
        class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
        data-testid="build-target-picker"
      >
        <div>
          <h2 class="text-lg font-semibold text-highlighted">
            {{ t('community.editor.selectTargetTitle') }}
          </h2>
          <p class="mt-0.5 text-sm text-muted">
            {{ t('community.editor.selectTargetDescription') }}
          </p>
        </div>

        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <UInput
            v-model="targetSearchInput"
            icon="i-tabler-search"
            :placeholder="t('community.editor.targetSearchPlaceholder')"
            class="w-full lg:max-w-sm"
            autocomplete="off"
            data-testid="build-target-search"
          />
          <div class="flex flex-wrap gap-1.5">
            <UButton
              size="sm"
              :variant="targetCategory === null ? 'solid' : 'outline'"
              :color="targetCategory === null ? 'primary' : 'neutral'"
              :data-testid="`build-target-category-all`"
              @click="setTargetCategory(null)"
            >
              {{ t('community.filterAll') }}
            </UButton>
            <UButton
              v-for="option in CATEGORY_OPTIONS"
              :key="option.value"
              size="sm"
              :variant="targetCategory === option.value ? 'solid' : 'outline'"
              :color="targetCategory === option.value ? 'primary' : 'neutral'"
              :data-testid="`build-target-category-${option.value}`"
              @click="setTargetCategory(option.value)"
            >
              {{ t(`community.categories.${option.key}`) }}
            </UButton>
          </div>
        </div>

        <div v-if="targetsQuery.isPending.value" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="n in 6" :key="n" class="h-20 animate-pulse rounded-xl bg-elevated/60" />
        </div>
        <div
          v-else-if="targetsQuery.isError.value"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3"
        >
          <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
          <UButton size="xs" variant="outline" color="neutral" @click="targetsQuery.refetch()">
            {{ t('common.retry') }}
          </UButton>
        </div>
        <p
          v-else-if="targetItems.length === 0"
          class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
          data-testid="build-target-empty"
        >
          {{ t('community.empty.noTargetSearch') }}
        </p>
        <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="build-target-list">
          <button
            v-for="item in targetItems"
            :key="item.id"
            type="button"
            class="flex items-center gap-3 rounded-xl border border-default bg-default/60 p-3 text-left transition hover:border-primary/50"
            :data-testid="`build-target-${item.id}`"
            @click="chooseTarget(item.id)"
          >
            <CatalogImage
              :src="item.imageUrl"
              :alt="item.name"
              class="size-12 shrink-0"
              icon="i-tabler-shield"
            />
            <div class="min-w-0">
              <p class="truncate font-medium text-highlighted">{{ item.name }}</p>
              <p class="truncate text-xs text-muted">
                {{ item.categoryName }} · {{ item.typeName }}
              </p>
            </div>
          </button>
        </div>
        <DatabasePagination
          v-if="targetsQuery.data.value"
          :page="targetsQuery.data.value.page"
          :total-pages="targetsQuery.data.value.totalPages"
          @update:page="targetPage = $event"
        />
      </section>

      <div
        v-else-if="configQuery.isPending.value || (isEdit && !build)"
        class="space-y-4"
        data-testid="build-editor-config-loading"
      >
        <div class="h-24 animate-pulse rounded-2xl bg-elevated/60" />
        <div class="h-72 animate-pulse rounded-2xl bg-elevated/60" />
      </div>

      <div
        v-else-if="configQuery.isError.value"
        class="rounded-2xl border border-error/40 bg-error/5 p-5"
        data-testid="build-editor-config-error"
      >
        <p class="font-medium text-highlighted">{{ t('community.loadError') }}</p>
        <p class="mt-1 text-sm text-muted">
          {{ communityErrorMessage(configQuery.error.value, (key) => t(key)) }}
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            @click="configQuery.refetch()"
          >
            {{ t('common.retry') }}
          </UButton>
          <UButton
            v-if="!isEdit"
            size="sm"
            variant="outline"
            color="neutral"
            @click="clearTarget"
          >
            {{ t('community.editor.changeTarget') }}
          </UButton>
        </div>
      </div>

      <template v-else-if="target && summary && stats">
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/20 p-4"
          data-testid="build-target-header"
        >
          <div class="flex items-center gap-3">
            <CatalogImage
              :src="target.imageUrl"
              :alt="target.name"
              class="size-14 shrink-0"
              icon="i-tabler-shield"
            />
            <div>
              <p class="text-xs text-muted">{{ target.categoryName }} · {{ target.typeName }}</p>
              <h2 class="text-lg font-semibold text-highlighted">{{ target.name }}</h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <UButton
              v-if="!isEdit"
              size="sm"
              variant="outline"
              color="neutral"
              icon="i-tabler-repeat"
              data-testid="build-change-target"
              @click="clearTarget"
            >
              {{ t('community.editor.changeTarget') }}
            </UButton>
            <span v-else class="text-xs text-muted">
              {{ t('community.editor.targetLockedNote') }}
            </span>
          </div>
        </div>

        <div
          v-if="copyMode && sourceBuild"
          class="rounded-2xl border border-info/30 bg-info/5 p-4 text-sm text-info"
          data-testid="build-editor-copy-notice"
        >
          {{ t('community.editor.copyNotice', { name: sourceBuild.author.name }) }}
        </div>

        <div
          v-if="serverStatus && serverStatus !== 'draft' && serverStatus !== 'hidden'"
          class="rounded-2xl border p-4 text-sm"
          :class="
            serverStatus === 'approved'
              ? 'border-success/40 bg-success/10 text-success'
              : serverStatus === 'pending'
                ? 'border-warning/40 bg-warning/10 text-warning'
                : 'border-error/40 bg-error/10 text-error'
          "
          data-testid="build-editor-status"
        >
          <p class="font-medium">{{ t(`community.status.${serverStatus}`) }}</p>
          <p v-if="serverStatus === 'pending'" class="mt-0.5">{{ t('community.builds.pendingNotice') }}</p>
          <p v-else-if="serverStatus === 'approved'" class="mt-0.5">{{ t('community.editor.publishedNote') }}</p>
          <p v-else-if="serverStatus === 'rejected'" class="mt-0.5">{{ t('community.builds.rejectedNotice') }}</p>
          <p v-if="build?.reviewNote" class="mt-1 text-xs">
            {{ t('community.builds.reviewNote') }}：{{ build.reviewNote }}
          </p>
        </div>

        <div
          v-if="locked"
          class="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning"
          data-testid="build-editor-hidden-notice"
        >
          {{ t('community.editor.hiddenNotice') }}
        </div>

        <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div class="min-w-0 space-y-6">
            <section class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5">
              <div>
                <label
                  for="build-title"
                  class="mb-1 block text-sm font-medium text-highlighted"
                >
                  {{ t('community.editor.titleLabel') }}
                </label>
                <UInput
                  id="build-title"
                  v-model="buildTitle"
                  :placeholder="t('community.editor.titlePlaceholder')"
                  maxlength="80"
                  class="w-full"
                  :disabled="locked"
                  autocomplete="off"
                  data-testid="build-title"
                />
                <p
                  v-if="titleError"
                  class="mt-1 text-xs text-error"
                  data-testid="build-title-error"
                >
                  {{ titleError }}
                </p>
              </div>

              <div>
                <label
                  for="build-description"
                  class="mb-1 block text-sm font-medium text-highlighted"
                >
                  {{ t('community.editor.descriptionLabel') }}
                </label>
                <textarea
                  id="build-description"
                  v-model="description"
                  rows="4"
                  maxlength="2000"
                  :placeholder="t('community.editor.descriptionPlaceholder')"
                  :disabled="locked"
                  class="w-full rounded-lg border border-default bg-default px-3 py-2 text-sm text-highlighted outline-none transition placeholder:text-muted focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
                  data-testid="build-description"
                />
                <p class="mt-1 text-right text-xs text-muted">
                  {{ t('community.editor.characters', { count: description.length, max: 2000 }) }}
                </p>
              </div>
            </section>

            <section class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5">
              <div>
                <h2 class="text-base font-semibold text-highlighted">
                  {{ t('community.editor.loadoutTitle') }}
                </h2>
                <p class="mt-0.5 text-sm text-muted">{{ t('community.editor.loadoutHint') }}</p>
              </div>

              <div class="grid gap-3 md:grid-cols-2" data-testid="build-loadout-editor">
                <div
                  v-for="view in slotViews"
                  :key="view.slot.key"
                  class="flex flex-col gap-2 rounded-xl border p-3 transition"
                  :class="view.hasError ? 'border-error/60 bg-error/5' : 'border-default bg-default/60'"
                  :data-testid="`build-slot-${view.slot.key}`"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex min-w-0 items-center gap-1.5">
                      <span
                        v-if="view.slot.kind !== 'arcane'"
                        class="size-2.5 shrink-0 rounded-full"
                        :style="{ backgroundColor: polarityColor(view.state.polarity) }"
                      />
                      <span class="truncate text-sm font-medium text-highlighted">
                        {{ view.label }}
                      </span>
                    </div>
                    <span
                      v-if="view.cost"
                      class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
                      :class="
                        view.costKind === 'over'
                          ? 'bg-error/15 text-error'
                          : view.costKind === 'bonus'
                            ? 'bg-success/15 text-success'
                            : 'bg-primary/10 text-primary'
                      "
                      :data-testid="`build-slot-cost-${view.slot.key}`"
                    >
                      {{ view.cost }}
                    </span>
                  </div>

                  <div v-if="view.slot.kind !== 'arcane'">
                    <label class="sr-only" :for="`slot-polarity-${view.slot.key}`">
                      {{ t('community.editor.polarityLabel') }}
                    </label>
                    <USelect
                      :id="`slot-polarity-${view.slot.key}`"
                      :model-value="view.state.polarity"
                      :items="polaritySelectItems"
                      value-key="value"
                      label-key="label"
                      size="xs"
                      :disabled="locked"
                      :aria-label="t('community.editor.polarityLabel')"
                      class="w-full"
                      :data-testid="`build-slot-polarity-${view.slot.key}`"
                      @update:model-value="(value) => onPolaritySelect(view.slot.key, value)"
                    />
                  </div>

                  <template v-if="view.mod">
                    <div class="flex items-start gap-2">
                      <CatalogImage
                        :src="view.mod.imageUrl"
                        :alt="view.mod.name"
                        class="size-10 shrink-0"
                        icon="i-tabler-sparkles"
                      />
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <span
                            class="size-2 shrink-0 rounded-full"
                            :style="{ backgroundColor: polarityColor(view.mod.polarity) }"
                          />
                          <p
                            class="truncate text-sm font-medium text-highlighted"
                            :data-testid="`build-slot-mod-name-${view.slot.key}`"
                          >
                            {{ view.mod.name }}
                          </p>
                        </div>
                        <div class="mt-1 flex items-center gap-1">
                          <UButton
                            size="xs"
                            variant="ghost"
                            color="neutral"
                            icon="i-tabler-minus"
                            :disabled="locked || view.state.rank <= 0"
                            :aria-label="t('community.editor.rankLabel')"
                            :data-testid="`build-slot-rank-down-${view.slot.key}`"
                            @click="stepRank(view.slot.key, -1)"
                          />
                          <span
                            class="min-w-14 text-center text-xs tabular-nums text-muted"
                            :data-testid="`build-slot-rank-${view.slot.key}`"
                          >
                            {{
                              t('community.editor.rankValue', {
                                rank: view.state.rank,
                                max: view.mod.fusionLimit,
                              })
                            }}
                          </span>
                          <UButton
                            size="xs"
                            variant="ghost"
                            color="neutral"
                            icon="i-tabler-plus"
                            :disabled="locked || view.state.rank >= view.mod.fusionLimit"
                            :aria-label="t('community.editor.rankLabel')"
                            :data-testid="`build-slot-rank-up-${view.slot.key}`"
                            @click="stepRank(view.slot.key, 1)"
                          />
                        </div>
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      <UButton
                        size="xs"
                        variant="outline"
                        color="neutral"
                        icon="i-tabler-repeat"
                        :disabled="locked"
                        :data-testid="`build-slot-replace-${view.slot.key}`"
                        @click="openPicker(view.slot.key)"
                      >
                        {{ t('community.editor.replace') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="ghost"
                        color="error"
                        icon="i-tabler-x"
                        :disabled="locked"
                        :data-testid="`build-slot-remove-${view.slot.key}`"
                        @click="unequip(view.slot.key)"
                      >
                        {{ t('community.editor.remove') }}
                      </UButton>
                    </div>
                  </template>

                  <template v-else-if="view.arcane">
                    <div class="flex items-start gap-2">
                      <CatalogImage
                        :src="view.arcane.imageUrl"
                        :alt="view.arcane.name"
                        class="size-10 shrink-0"
                        icon="i-tabler-diamond"
                      />
                      <div class="min-w-0 flex-1">
                        <p
                          class="truncate text-sm font-medium text-highlighted"
                          :data-testid="`build-slot-mod-name-${view.slot.key}`"
                        >
                          {{ view.arcane.name }}
                        </p>
                        <div class="mt-1 flex items-center gap-1">
                          <UButton
                            size="xs"
                            variant="ghost"
                            color="neutral"
                            icon="i-tabler-minus"
                            :disabled="locked || view.state.rank <= 0"
                            :aria-label="t('community.editor.rankLabel')"
                            :data-testid="`build-slot-rank-down-${view.slot.key}`"
                            @click="stepRank(view.slot.key, -1)"
                          />
                          <span
                            class="min-w-14 text-center text-xs tabular-nums text-muted"
                            :data-testid="`build-slot-rank-${view.slot.key}`"
                          >
                            {{
                              t('community.editor.rankValue', {
                                rank: view.state.rank,
                                max: view.arcane.maxRank,
                              })
                            }}
                          </span>
                          <UButton
                            size="xs"
                            variant="ghost"
                            color="neutral"
                            icon="i-tabler-plus"
                            :disabled="locked || view.state.rank >= view.arcane.maxRank"
                            :aria-label="t('community.editor.rankLabel')"
                            :data-testid="`build-slot-rank-up-${view.slot.key}`"
                            @click="stepRank(view.slot.key, 1)"
                          />
                        </div>
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      <UButton
                        size="xs"
                        variant="outline"
                        color="neutral"
                        icon="i-tabler-repeat"
                        :disabled="locked"
                        :data-testid="`build-slot-replace-${view.slot.key}`"
                        @click="openPicker(view.slot.key)"
                      >
                        {{ t('community.editor.replace') }}
                      </UButton>
                      <UButton
                        size="xs"
                        variant="ghost"
                        color="error"
                        icon="i-tabler-x"
                        :disabled="locked"
                        :data-testid="`build-slot-remove-${view.slot.key}`"
                        @click="unequip(view.slot.key)"
                      >
                        {{ t('community.editor.remove') }}
                      </UButton>
                    </div>
                  </template>

                  <button
                    v-else
                    type="button"
                    :disabled="locked"
                    class="flex min-h-20 items-center justify-center gap-2 rounded-lg border border-dashed border-default px-3 py-3 text-sm text-muted transition hover:border-primary/60 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                    :data-testid="`build-slot-equip-${view.slot.key}`"
                    @click="openPicker(view.slot.key)"
                  >
                    <UIcon name="i-tabler-plus" class="size-4" />
                    {{ t('community.editor.equip') }}
                  </button>
                </div>
              </div>
            </section>
          </div>

          <aside class="min-w-0 space-y-4 xl:sticky xl:top-24 xl:self-start">
            <section
              class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4"
              data-testid="build-summary"
            >
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('community.editor.summaryTitle') }}
              </h2>

              <div class="space-y-3">
                <div>
                  <div class="flex items-center justify-between gap-2 text-sm">
                    <span class="text-muted">{{ t('community.editor.capacityLabel') }}</span>
                    <span
                      class="font-semibold tabular-nums"
                      :class="
                        summary.capacityUsed > summary.capacityMax
                          ? 'text-error'
                          : 'text-highlighted'
                      "
                      data-testid="build-summary-capacity"
                    >
                      {{
                        t('community.editor.capacityValue', {
                          used: summary.capacityUsed,
                          max: summary.capacityMax,
                        })
                      }}
                    </span>
                  </div>
                  <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-elevated">
                    <div
                      class="h-full rounded-full transition-all"
                      :class="
                        summary.capacityUsed > summary.capacityMax ? 'bg-error' : 'bg-primary'
                      "
                      :style="{
                        width: `${Math.min(
                          100,
                          summary.capacityMax > 0
                            ? (summary.capacityUsed / summary.capacityMax) * 100
                            : 100,
                        )}%`,
                      }"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-3 gap-2 text-center">
                  <div class="rounded-lg bg-default/60 px-2 py-1.5">
                    <p class="text-[11px] text-muted">
                      {{ t('community.editor.modCountLabel') }}
                    </p>
                    <p
                      class="font-semibold text-highlighted"
                      data-testid="build-summary-mod-count"
                    >
                      {{ summary.modCount }}
                    </p>
                  </div>
                  <div class="rounded-lg bg-default/60 px-2 py-1.5">
                    <p class="text-[11px] text-muted">
                      {{ t('community.editor.arcaneCountLabel') }}
                    </p>
                    <p
                      class="font-semibold text-highlighted"
                      data-testid="build-summary-arcane-count"
                    >
                      {{ summary.arcaneCount }}
                    </p>
                  </div>
                  <div class="rounded-lg bg-default/60 px-2 py-1.5">
                    <p class="text-[11px] text-muted">{{ t('community.editor.formaLabel') }}</p>
                    <p
                      class="font-semibold text-highlighted"
                      data-testid="build-summary-forma"
                    >
                      {{ summary.formaCount }}
                    </p>
                  </div>
                </div>
              </div>

              <div
                v-if="errors.length > 0"
                class="space-y-1 rounded-xl border border-error/40 bg-error/5 p-3"
                data-testid="build-errors"
              >
                <p class="text-xs font-medium text-error">
                  {{ t('community.editor.errorsTitle') }}
                </p>
                <ul class="list-inside list-disc space-y-0.5 text-xs text-error">
                  <li
                    v-for="(error, index) in errors"
                    :key="`${error.code}-${index}`"
                    :data-testid="`build-error-${error.code}`"
                  >
                    {{ errorText(error) }}
                  </li>
                </ul>
              </div>

              <p v-if="saveError" class="text-xs text-error" data-testid="build-save-error">
                {{ saveError }}
              </p>

              <p class="text-xs text-muted">
                {{
                  serverStatus === 'approved'
                    ? t('community.editor.publishedNote')
                    : serverStatus === 'pending'
                      ? t('community.editor.pendingNote')
                      : serverStatus === 'rejected'
                        ? t('community.editor.rejectedNote')
                        : t('community.editor.draftNote')
                }}
              </p>

              <div class="flex flex-col gap-2">
                <template v-if="isDraftMode">
                  <UButton
                    :loading="savingStatus === 'published'"
                    :disabled="!canPublish"
                    icon="i-tabler-world"
                    data-testid="build-publish"
                    @click="submit('published')"
                  >
                    {{
                      savingStatus === 'published'
                        ? t('community.editor.publishing')
                        : t('community.editor.publish')
                    }}
                  </UButton>
                  <UButton
                    variant="outline"
                    color="neutral"
                    :loading="savingStatus === 'draft'"
                    :disabled="!canSaveDraft"
                    icon="i-tabler-device-floppy"
                    data-testid="build-save-draft"
                    @click="submit('draft')"
                  >
                    {{
                      savingStatus === 'draft'
                        ? t('community.editor.saving')
                        : t('community.editor.saveDraft')
                    }}
                  </UButton>
                </template>
                <template v-else>
                  <UButton
                    :loading="savingStatus === 'published'"
                    :disabled="!canPublish"
                    icon="i-tabler-device-floppy"
                    data-testid="build-update"
                    @click="submit('published')"
                  >
                    {{
                      savingStatus === 'published'
                        ? t('community.editor.updating')
                        : t('community.editor.update')
                    }}
                  </UButton>
                  <UButton
                    variant="outline"
                    color="neutral"
                    :loading="savingStatus === 'draft'"
                    :disabled="!canSaveDraft"
                    icon="i-tabler-file-pencil"
                    data-testid="build-revert-draft"
                    @click="submit('draft')"
                  >
                    {{
                      savingStatus === 'draft'
                        ? t('community.editor.saving')
                        : t('community.editor.revertDraft')
                    }}
                  </UButton>
                </template>
                <UButton
                  v-if="isEdit"
                  variant="outline"
                  color="error"
                  icon="i-tabler-trash"
                  :loading="deleting"
                  :disabled="savingStatus !== null || deleting"
                  data-testid="build-delete"
                  @click="removeBuild"
                >
                  {{ t('community.detail.delete') }}
                </UButton>
              </div>
            </section>

            <section
              class="space-y-3 rounded-2xl border border-default bg-elevated/20 p-4"
              data-testid="build-stats-panel"
            >
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('community.editor.statsTitle') }}
              </h2>
              <CommunityBuildStatsPanel :stats="stats" />
            </section>
          </aside>
        </div>
      </template>
    </template>

    <Teleport to="body">
      <div
        v-if="pickerSlotKey && pickerSlot"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        data-testid="build-picker"
        @click.self="closePicker"
      >
        <div
          class="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-default bg-default shadow-xl"
          role="dialog"
          aria-modal="true"
        >
          <div class="flex items-center justify-between gap-3 border-b border-default px-4 py-3">
            <h2 class="text-base font-semibold text-highlighted">
              {{ t('community.editor.pickerTitle', { slot: slotLabel(pickerSlot) }) }}
            </h2>
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-tabler-x"
              :aria-label="t('community.editor.pickerClose')"
              data-testid="build-picker-close"
              @click="closePicker"
            />
          </div>
          <div class="border-b border-default px-4 py-3">
            <UInput
              v-model="pickerSearch"
              icon="i-tabler-search"
              :placeholder="t('community.editor.pickerSearchPlaceholder')"
              class="w-full"
              autocomplete="off"
              data-testid="build-picker-search"
            />
          </div>
          <div class="min-h-0 flex-1 overflow-y-auto">
            <div
              v-if="filteredPickerItems.length === 0"
              class="p-6 text-center text-sm text-muted"
              data-testid="build-picker-empty"
            >
              {{ t('community.empty.picker') }}
            </div>
            <div v-else class="divide-y divide-default">
              <button
                v-for="item in filteredPickerItems"
                :key="item.id"
                type="button"
                class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-45"
                :disabled="isEquippedElsewhere(item.id)"
                :data-testid="`build-picker-item-${item.id}`"
                @click="equipFromPicker(item)"
              >
                <CatalogImage
                  :src="item.imageUrl"
                  :alt="item.name"
                  class="size-10 shrink-0"
                  icon="i-tabler-sparkles"
                />
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      v-if="item.polarity"
                      class="size-2 shrink-0 rounded-full"
                      :style="{ backgroundColor: polarityColor(item.polarity) }"
                    />
                    <span class="truncate text-sm font-medium text-highlighted">
                      {{ item.name }}
                    </span>
                    <span class="text-xs text-muted">
                      {{ item.polarityName ?? (item.polarity ? polarityLabel(item.polarity) : '') }}
                    </span>
                    <span
                      v-if="item.id === pickerCurrentId"
                      class="rounded bg-primary/15 px-1.5 py-0.5 text-[11px] text-primary"
                    >
                      {{ t('community.editor.pickerCurrent') }}
                    </span>
                    <span
                      v-if="isEquippedElsewhere(item.id)"
                      class="rounded bg-warning/15 px-1.5 py-0.5 text-[11px] text-warning"
                    >
                      {{ t('community.editor.pickerEquipped') }}
                    </span>
                  </div>
                  <p class="mt-0.5 truncate text-xs text-muted">
                    {{ item.typeName }}
                    <template v-if="item.drain !== null">
                      · {{ t('community.editor.drainLabel', { value: item.drain }) }}
                    </template>
                    · {{ t('community.editor.maxRankLabel', { max: item.maxRank }) }}
                  </p>
                  <p v-if="item.effects" class="mt-0.5 truncate text-xs text-muted">
                    {{ item.effects }}
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
