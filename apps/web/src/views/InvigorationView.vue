<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import {
  deleteInvigorationRecord,
  fetchInvigoration,
  fetchInvigorationOptions,
  fetchInvigorationRecords,
  putInvigorationRecord,
  type InvigorationRecord,
  type InvigorationResult,
} from '@/api/invigoration'
import { getApiErrorCode } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import { usePreferencesStore } from '@/stores/preferences'
import {
  LastDataParseError,
  isDesktopWeb,
  isInvigorationNameValid,
  loadGuestInvigorationRecords,
  normalizeInvigorationPlayerName,
  parseLastDataInvigoration,
  removeGuestInvigorationRecord,
  saveGuestInvigorationRecords,
  upsertGuestInvigorationRecord,
} from '@/lib/invigoration'

interface ComputeRequest {
  name: string
  prev?: string[]
  observed?: string[]
  peek?: boolean
}

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const supported = computed(() => preferences.realm === 'global')

useHead({ title: computed(() => t('meta.invigorationTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const {
  data: optionsData,
  isPending: optionsPending,
  isError: optionsError,
  refetch: refetchOptions,
} = useQuery({
  queryKey: computed(() => ['invigoration', 'options', preferences.realm, apiLang.value]),
  queryFn: () => fetchInvigorationOptions(apiLang.value),
  enabled: computed(() => supported.value),
  staleTime: 30 * 60_000,
  retry: 1,
})
const options = computed(() => optionsData.value ?? null)
const pool = computed(() => options.value?.pool ?? [])
const currentWeekIndex = computed(() => options.value?.meta.weekIndex ?? null)
const resetsAt = computed(() => options.value?.meta.resetsAt ?? null)

const appliedName = computed(() => normalizeInvigorationPlayerName(String(route.query.name ?? '')))
const appliedPrev = computed(() =>
  String(route.query.prev ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean),
)
const appliedPeek = computed(() => route.query.peek === '1')

const nameInput = ref('')
const prevSelections = ref<string[]>(['', '', ''])
const peekInput = ref(false)
const formError = ref('')

watch(
  [appliedName, appliedPrev, appliedPeek],
  () => {
    nameInput.value = appliedName.value
    prevSelections.value = [
      appliedPrev.value[0] ?? '',
      appliedPrev.value[1] ?? '',
      appliedPrev.value[2] ?? '',
    ]
    peekInput.value = appliedPeek.value
  },
  { immediate: true },
)

const guestRecords = ref<InvigorationRecord[]>([])
function reloadGuestRecords() {
  guestRecords.value = loadGuestInvigorationRecords(preferences.realm)
}
watch(() => preferences.realm, reloadGuestRecords, { immediate: true })

const {
  data: recordsData,
  isSuccess: recordsLoaded,
} = useQuery({
  queryKey: computed(() => [
    'invigoration',
    'records',
    preferences.realm,
    user.value?.id ?? 'guest',
    apiLang.value,
  ]),
  queryFn: () => fetchInvigorationRecords(apiLang.value),
  enabled: computed(() => Boolean(user.value) && supported.value),
  staleTime: 15_000,
  retry: 1,
})
const records = computed<InvigorationRecord[]>(() =>
  user.value ? (recordsData.value?.items ?? []) : guestRecords.value,
)

const mergeAttempted = ref(false)
watch(
  [user, recordsLoaded, () => preferences.realm],
  async () => {
    if (!user.value || !recordsLoaded.value || mergeAttempted.value || !supported.value) return
    mergeAttempted.value = true
    const guest = loadGuestInvigorationRecords(preferences.realm)
    if (guest.length === 0) return
    const serverByName = new Map(
      (recordsData.value?.items ?? []).map((item) => [item.playerName, item]),
    )
    let merged = 0
    for (const record of guest) {
      const existing = serverByName.get(record.playerName)
      if (existing && Date.parse(existing.updatedAt) >= Date.parse(record.updatedAt)) {
        merged += 1
        continue
      }
      try {
        await putInvigorationRecord({
          realm: preferences.realm,
          playerName: record.playerName,
          weekIndex: record.observedWeekIndex,
          suits: record.suits,
          source: record.source,
        })
        merged += 1
      } catch {
        // Keep the guest record so a later visit can retry the merge.
      }
    }
    if (merged === guest.length) {
      saveGuestInvigorationRecords([], preferences.realm)
      reloadGuestRecords()
      await queryClient.invalidateQueries({ queryKey: ['invigoration', 'records'] })
    }
  },
  { immediate: true },
)

const activeRecord = computed(() =>
  appliedName.value
    ? (records.value.find((record) => record.playerName === appliedName.value) ?? null)
    : null,
)
const activeRecordIsCurrent = computed(
  () =>
    Boolean(activeRecord.value) &&
    currentWeekIndex.value !== null &&
    activeRecord.value!.observedWeekIndex === currentWeekIndex.value,
)
const effectivePrev = computed<string[]>(() =>
  appliedPrev.value.length > 0 ? appliedPrev.value : (activeRecord.value?.suits ?? []),
)
const autoObserved = computed<string[]>(() =>
  activeRecordIsCurrent.value && !appliedPeek.value && appliedPrev.value.length === 0
    ? (activeRecord.value?.suits ?? [])
    : [],
)

const computeParams = computed<ComputeRequest | null>(() => {
  if (!supported.value || !isInvigorationNameValid(appliedName.value)) return null
  if (appliedPeek.value) return { name: appliedName.value, prev: effectivePrev.value, peek: true }
  if (autoObserved.value.length === 3) {
    return { name: appliedName.value, observed: autoObserved.value }
  }
  return {
    name: appliedName.value,
    prev: effectivePrev.value.length > 0 ? effectivePrev.value : undefined,
  }
})

const {
  data: resultData,
  isPending: resultPending,
  isError: resultError,
  error: resultErrorObj,
  refetch: refetchResult,
} = useQuery({
  queryKey: computed(() => [
    'invigoration',
    'result',
    preferences.realm,
    apiLang.value,
    computeParams.value?.name ?? '',
    (computeParams.value?.prev ?? []).join(','),
    (computeParams.value?.observed ?? []).join(','),
    computeParams.value?.peek ?? false,
  ]),
  queryFn: () => fetchInvigoration(apiLang.value, computeParams.value as ComputeRequest),
  enabled: computed(() => computeParams.value !== null),
  staleTime: 60_000,
  retry: 1,
})
const result = computed<InvigorationResult | null>(() => resultData.value ?? null)
const resultErrorCode = computed(() => getApiErrorCode(resultErrorObj.value))

const poolNameByUniqueName = computed(
  () => new Map(pool.value.map((entry) => [entry.uniqueName, entry.name])),
)
const prevSelectItems = computed(() => [
  { value: '', label: t('invigoration.prevNone') },
  ...pool.value.map((entry) => ({
    value: entry.uniqueName,
    label: `${entry.name} (${entry.codename})`,
  })),
])

function setPrevSelection(index: number, value: string) {
  const next = [...prevSelections.value]
  next[index] = value
  prevSelections.value = next
}

function submitSearch() {
  const name = normalizeInvigorationPlayerName(nameInput.value)
  if (!isInvigorationNameValid(name)) {
    formError.value = t('invigoration.errorName')
    return
  }
  formError.value = ''
  const prev = prevSelections.value.map((suit) => suit.trim()).filter(Boolean)
  const query: Record<string, string> = { name }
  if (prev.length > 0) query.prev = prev.join(',')
  if (peekInput.value) query.peek = '1'
  void router.replace({ name: 'invigoration', query })
}

const observedSelections = ref<string[]>(['', '', ''])
function setObservedSelection(index: number, value: string) {
  const next = [...observedSelections.value]
  next[index] = value
  observedSelections.value = next
}
function fillObservedFromResult() {
  if (!result.value || result.value.meta.peek) return
  observedSelections.value = result.value.pairs.map((pair) => pair.warframe.uniqueName)
}

const saveBusy = ref(false)
const recordMessage = ref('')
const recordError = ref('')
const removeBusyName = ref('')

const saveTargetName = computed(() =>
  normalizeInvigorationPlayerName(appliedName.value || nameInput.value),
)
const canSaveObserved = computed(
  () => supported.value && isInvigorationNameValid(saveTargetName.value) && currentWeekIndex.value !== null,
)
const canFillFromResult = computed(
  () =>
    Boolean(result.value) &&
    !result.value!.meta.peek &&
    result.value!.meta.basis !== 'observed' &&
    currentWeekIndex.value !== null &&
    result.value!.meta.weekIndex === currentWeekIndex.value,
)

async function persistConfirmRecord(suits: string[]): Promise<boolean> {
  const name = saveTargetName.value
  if (!isInvigorationNameValid(name)) {
    recordError.value = t('invigoration.recordNameRequired')
    return false
  }
  if (currentWeekIndex.value === null) {
    recordError.value = t('invigoration.recordSaveError')
    return false
  }
  if (user.value) {
    try {
      await putInvigorationRecord({
        realm: preferences.realm,
        playerName: name,
        weekIndex: currentWeekIndex.value,
        suits,
        source: 'confirm',
      })
      await queryClient.invalidateQueries({ queryKey: ['invigoration', 'records'] })
    } catch {
      recordError.value = t('invigoration.recordSaveError')
      return false
    }
  } else {
    const next = upsertGuestInvigorationRecord(guestRecords.value, {
      realm: preferences.realm,
      playerName: name,
      suits,
      observedWeekIndex: currentWeekIndex.value,
      source: 'confirm',
    })
    saveGuestInvigorationRecords(next, preferences.realm)
    guestRecords.value = next
  }
  return true
}

async function saveObservedSelection() {
  recordMessage.value = ''
  recordError.value = ''
  const suits = observedSelections.value.map((suit) => suit.trim()).filter(Boolean)
  if (suits.length !== 3 || new Set(suits).size !== 3) {
    recordError.value = t('invigoration.recordManualIncomplete')
    return
  }
  saveBusy.value = true
  try {
    if (await persistConfirmRecord(suits)) {
      recordMessage.value = t('invigoration.recordSaved')
    }
  } finally {
    saveBusy.value = false
  }
}

async function saveCurrentResult() {
  if (!canFillFromResult.value || !result.value) return
  recordMessage.value = ''
  recordError.value = ''
  const suits = result.value.pairs.map((pair) => pair.warframe.uniqueName)
  observedSelections.value = suits
  saveBusy.value = true
  try {
    if (await persistConfirmRecord(suits)) {
      recordMessage.value = t('invigoration.recordSaved')
    }
  } finally {
    saveBusy.value = false
  }
}

async function removeRecord(record: InvigorationRecord) {
  recordMessage.value = ''
  recordError.value = ''
  removeBusyName.value = record.playerName
  try {
    if (user.value) {
      try {
        await deleteInvigorationRecord(record.playerName)
        await queryClient.invalidateQueries({ queryKey: ['invigoration', 'records'] })
      } catch {
        recordError.value = t('invigoration.recordRemoveError')
      }
    } else {
      const next = removeGuestInvigorationRecord(guestRecords.value, record.playerName)
      saveGuestInvigorationRecords(next, preferences.realm)
      guestRecords.value = next
    }
  } finally {
    removeBusyName.value = ''
  }
}

const canImport = computed(() => Boolean(user.value) && supported.value && isDesktopWeb())
const fileInputRef = ref<HTMLInputElement | null>(null)
const importBusy = ref(false)
const importMessage = ref('')
const importError = ref('')

function triggerImport() {
  importError.value = ''
  importMessage.value = ''
  fileInputRef.value?.click()
}

async function handleLastDataFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  importError.value = ''
  importMessage.value = ''
  const name = normalizeInvigorationPlayerName(appliedName.value || nameInput.value)
  if (!isInvigorationNameValid(name)) {
    importError.value = t('invigoration.import.errors.nameRequired')
    return
  }
  if (pool.value.length === 0) {
    importError.value = t('invigoration.import.errors.generic')
    return
  }
  importBusy.value = true
  try {
    const parsed = await parseLastDataInvigoration(
      await file.arrayBuffer(),
      pool.value.map((entry) => entry.uniqueName),
    )
    if (currentWeekIndex.value !== null && parsed.weekIndex > currentWeekIndex.value) {
      throw new LastDataParseError('invalid_week', 'InvigorationIndex is in the future.')
    }
    await putInvigorationRecord({
      realm: preferences.realm,
      playerName: name,
      weekIndex: parsed.weekIndex,
      suits: parsed.suits,
      source: 'import',
    })
    await queryClient.invalidateQueries({ queryKey: ['invigoration', 'records'] })
    importMessage.value = t('invigoration.import.success')
  } catch (error) {
    let key = 'generic'
    if (error instanceof LastDataParseError) {
      key = ['decrypt_failed', 'invalid_json', 'missing_data', 'invalid_suits', 'invalid_week'].includes(
        error.code,
      )
        ? error.code
        : 'generic'
    } else {
      const apiCode = getApiErrorCode(error)
      if (apiCode === 'INVALID_WEEK' || apiCode === 'INVALID_SUITS') key = 'invalid_suits'
    }
    importError.value = t(`invigoration.import.errors.${key}`)
  } finally {
    importBusy.value = false
  }
}

function formatTime(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  try {
    return new Intl.DateTimeFormat(preferences.locale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)
  } catch {
    return value
  }
}

const resetLabel = computed(() => formatTime(resetsAt.value))
const resultResetLabel = computed(() => formatTime(result.value?.meta.resetsAt ?? resetsAt.value))
const recordSuitNames = (record: InvigorationRecord) =>
  record.suits.map((suit) => poolNameByUniqueName.value.get(suit) ?? suit).join(' / ')
const recordIsCurrent = (record: InvigorationRecord) =>
  currentWeekIndex.value !== null && record.observedWeekIndex === currentWeekIndex.value
const basisColor = computed(() => {
  if (result.value?.meta.basis === 'observed') return 'success'
  if (result.value?.meta.basis === 'prev_provided') return 'info'
  return 'warning'
})
</script>

<template>
  <div class="space-y-6" data-testid="invigoration-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('invigoration.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('invigoration.badge') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">{{ t('invigoration.subtitle') }}</p>
    </div>

    <UAlert
      v-if="!supported"
      color="warning"
      variant="subtle"
      icon="i-tabler-alert-triangle"
      :title="t('invigoration.realmUnsupportedTitle')"
      :description="t('invigoration.realmUnsupportedDescription')"
      data-testid="invigoration-realm-unsupported"
    />

    <template v-else>
      <UCard v-if="optionsPending && !options">
        <p class="text-sm text-muted">{{ t('invigoration.optionsLoading') }}</p>
      </UCard>

      <UCard v-else-if="optionsError && !options">
        <div class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :title="t('invigoration.optionsErrorTitle')"
          />
          <UButton variant="outline" color="neutral" @click="refetchOptions()">
            {{ t('common.retry') }}
          </UButton>
        </div>
      </UCard>

      <template v-else-if="options">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('invigoration.formTitle') }}
              </h2>
              <span v-if="currentWeekIndex !== null" class="text-xs text-muted">
                {{ t('invigoration.weekLabel', { week: currentWeekIndex }) }}
                <template v-if="resetLabel"> · {{ t('invigoration.resetsAt', { time: resetLabel }) }}</template>
              </span>
            </div>
          </template>

          <form class="space-y-5" @submit.prevent="submitSearch">
            <div class="space-y-1">
              <label for="invigoration-name" class="block text-sm font-medium text-highlighted">
                {{ t('invigoration.nameLabel') }}
              </label>
              <UInput
                id="invigoration-name"
                v-model="nameInput"
                size="md"
                class="w-full"
                maxlength="48"
                :placeholder="t('invigoration.namePlaceholder')"
                data-testid="invigoration-name-input"
              />
              <p class="text-xs text-muted">{{ t('invigoration.nameHint') }}</p>
            </div>

            <div class="space-y-2">
              <p class="text-sm font-medium text-highlighted">{{ t('invigoration.prevLabel') }}</p>
              <div class="grid gap-3 sm:grid-cols-3">
                <USelect
                  v-for="index in 3"
                  :key="index"
                  :model-value="prevSelections[index - 1] ?? ''"
                  :items="prevSelectItems"
                  value-key="value"
                  label-key="label"
                  size="md"
                  class="w-full"
                  :aria-label="t('invigoration.prevSelectionLabel', { index })"
                  :data-testid="`invigoration-prev-${index}`"
                  @update:model-value="(value) => setPrevSelection(index - 1, String(value ?? ''))"
                />
              </div>
              <p class="text-xs text-muted">{{ t('invigoration.prevHint') }}</p>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3">
              <label class="flex cursor-pointer items-center gap-2 text-sm text-highlighted">
                <input v-model="peekInput" type="checkbox" class="size-4" data-testid="invigoration-peek" />
                {{ t('invigoration.peekLabel') }}
              </label>
              <UButton type="submit" color="primary" icon="i-tabler-search" data-testid="invigoration-submit">
                {{ t('invigoration.query') }}
              </UButton>
            </div>
            <p v-if="formError" class="text-sm text-error">{{ formError }}</p>
          </form>
        </UCard>

        <UCard v-if="appliedName && computeParams">
          <template #header>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 v-if="result" class="text-base font-semibold text-highlighted">
                {{ result.meta.peek ? t('invigoration.resultTitleNext') : t('invigoration.resultTitleCurrent') }}
                <span class="ml-2 text-xs font-normal text-muted">
                  {{ t('invigoration.weekLabel', { week: result.meta.weekIndex }) }}
                </span>
              </h2>
              <h2 v-else class="text-base font-semibold text-highlighted">
                {{ t('invigoration.resultTitleCurrent') }}
              </h2>
              <span v-if="resultResetLabel" class="text-xs text-muted">
                {{ t('invigoration.resetsAt', { time: resultResetLabel }) }}
              </span>
            </div>
          </template>

          <p v-if="resultPending" class="text-sm text-muted">{{ t('invigoration.querying') }}</p>

          <div v-else-if="resultError" class="space-y-4" data-testid="invigoration-result-error">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-tabler-alert-circle"
              :title="t('invigoration.resultErrorTitle')"
              :description="
                resultErrorCode === 'INVALID_NAME'
                  ? t('invigoration.errorName')
                  : resultErrorCode === 'INVALID_PREV'
                    ? t('invigoration.errorPrev')
                    : t('invigoration.resultErrorDescription')
              "
            />
            <UButton variant="outline" color="neutral" @click="refetchResult()">
              {{ t('common.retry') }}
            </UButton>
          </div>

          <div v-else-if="result" class="space-y-4" data-testid="invigoration-result">
            <UAlert
              :color="basisColor"
              variant="subtle"
              :icon="result.meta.basis === 'first_visit_assumed' ? 'i-tabler-help-circle' : 'i-tabler-circle-check'"
              :description="t(`invigoration.basis.${result.meta.basis}`)"
              data-testid="invigoration-basis"
            />

            <div class="grid gap-3 lg:grid-cols-3">
              <article
                v-for="(pair, index) in result.pairs"
                :key="pair.warframe.uniqueName + index"
                class="rounded-2xl border border-default bg-elevated/20 p-4"
                :data-testid="`invigoration-pair-${index}`"
              >
                <div class="flex items-center gap-3">
                  <CatalogImage
                    :src="pair.warframe.imageUrl"
                    :alt="pair.warframe.name"
                    class="size-14 shrink-0"
                    icon="i-tabler-user"
                  />
                  <div class="min-w-0">
                    <div class="break-words text-sm font-semibold text-highlighted">
                      {{ pair.warframe.name }}
                    </div>
                    <div class="text-xs text-muted">{{ pair.warframe.codename }}</div>
                  </div>
                </div>
                <div class="mt-4 space-y-2">
                  <div class="flex items-start gap-2">
                    <UBadge color="primary" variant="soft" size="sm">
                      {{ t('invigoration.offensive') }}
                    </UBadge>
                    <span class="text-sm text-highlighted">{{ pair.offensive.effect }}</span>
                  </div>
                  <div class="flex items-start gap-2">
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ t('invigoration.utility') }}
                    </UBadge>
                    <span class="text-sm text-highlighted">{{ pair.utility.effect }}</span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </UCard>

        <UCard data-testid="invigoration-record-card">
          <template #header>
            <h2 class="text-base font-semibold text-highlighted">{{ t('invigoration.recordTitle') }}</h2>
          </template>

          <div class="space-y-5">
            <div class="space-y-2">
              <p class="text-sm text-muted">{{ t('invigoration.recordHint') }}</p>
              <div class="grid gap-3 sm:grid-cols-3">
                <USelect
                  v-for="index in 3"
                  :key="index"
                  :model-value="observedSelections[index - 1] ?? ''"
                  :items="prevSelectItems"
                  value-key="value"
                  label-key="label"
                  size="md"
                  class="w-full"
                  :disabled="!canSaveObserved"
                  :aria-label="t('invigoration.observedSelectionLabel', { index })"
                  :data-testid="`invigoration-observed-${index}`"
                  @update:model-value="(value) => setObservedSelection(index - 1, String(value ?? ''))"
                />
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <UButton
                  v-if="canFillFromResult"
                  variant="outline"
                  color="neutral"
                  size="sm"
                  :disabled="saveBusy"
                  data-testid="invigoration-fill-observed"
                  @click="fillObservedFromResult()"
                >
                  {{ t('invigoration.recordUseResult') }}
                </UButton>
                <UButton
                  color="primary"
                  size="sm"
                  :loading="saveBusy"
                  :disabled="!canSaveObserved"
                  data-testid="invigoration-save-record"
                  @click="saveObservedSelection()"
                >
                  {{ saveBusy ? t('invigoration.recordSaving') : t('invigoration.recordSave') }}
                </UButton>
              </div>
              <p v-if="recordMessage" class="text-sm text-success" data-testid="invigoration-record-message">
                {{ recordMessage }}
              </p>
              <p v-if="recordError" class="text-sm text-error">{{ recordError }}</p>
            </div>

            <div v-if="canImport" class="space-y-2 rounded-xl border border-default p-3" data-testid="invigoration-import">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-sm font-medium text-highlighted">{{ t('invigoration.import.title') }}</p>
                  <p class="text-xs text-muted">{{ t('invigoration.import.hint') }}</p>
                </div>
                <UButton
                  variant="outline"
                  color="neutral"
                  size="sm"
                  icon="i-tabler-upload"
                  :loading="importBusy"
                  data-testid="invigoration-import-button"
                  @click="triggerImport()"
                >
                  {{ importBusy ? t('invigoration.import.importing') : t('invigoration.import.button') }}
                </UButton>
              </div>
              <input
                ref="fileInputRef"
                type="file"
                accept=".dat,application/octet-stream"
                class="hidden"
                data-testid="invigoration-import-input"
                @change="handleLastDataFile"
              />
              <p v-if="importMessage" class="text-sm text-success" data-testid="invigoration-import-message">
                {{ importMessage }}
              </p>
              <p v-if="importError" class="text-sm text-error" data-testid="invigoration-import-error">
                {{ importError }}
              </p>
            </div>

            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <p class="text-sm font-medium text-highlighted">{{ t('invigoration.recordListTitle') }}</p>
                <span class="text-xs text-muted" data-testid="invigoration-record-count">{{ records.length }}</span>
              </div>
              <p v-if="records.length === 0" class="text-sm text-muted">
                {{ t('invigoration.recordListEmpty') }}
              </p>
              <p v-else-if="!user" class="text-xs text-muted">
                {{ t('invigoration.recordsFromGuestHint') }}
              </p>
              <ul v-if="records.length > 0" class="space-y-2" data-testid="invigoration-record-list">
                <li
                  v-for="record in records"
                  :key="record.id"
                  class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default px-3 py-2"
                >
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2 text-sm text-highlighted">
                      <span class="font-medium">{{ record.playerName }}</span>
                      <UBadge
                        :color="recordIsCurrent(record) ? 'success' : 'neutral'"
                        variant="soft"
                        size="sm"
                      >
                        {{ t('invigoration.recordWeek', { week: record.observedWeekIndex }) }}
                      </UBadge>
                    </div>
                    <div class="text-xs text-muted">{{ recordSuitNames(record) }}</div>
                    <div class="text-xs text-muted">
                      {{ t('invigoration.recordUpdatedAt', { time: formatTime(record.updatedAt) }) }}
                    </div>
                  </div>
                  <UButton
                    variant="ghost"
                    color="error"
                    size="xs"
                    :loading="removeBusyName === record.playerName"
                    data-testid="invigoration-record-remove"
                    @click="removeRecord(record)"
                  >
                    {{ t('invigoration.recordRemove') }}
                  </UButton>
                </li>
              </ul>
            </div>
          </div>
        </UCard>
      </template>
    </template>
  </div>
</template>
