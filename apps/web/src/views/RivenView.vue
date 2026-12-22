<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  fetchRivenOptions,
  fetchRivenRange,
  type RivenRangeParams,
  type RivenRangeValue,
  type RivenShapeKey,
  type RivenStat,
  type RivenWeapon,
} from '@/api/riven'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import {
  DEFAULT_RIVEN_RANK,
  RIVEN_SECTION_ICONS,
  availableStatsForSign,
  canStatRoll,
  filterRivenWeapons,
  groupRivenStats,
  groupRivenTable,
  parseRivenRank,
  parseRivenShape,
  parseRivenStatList,
  parseRivenText,
  rivenShapeLabelKey,
  splicedRecipeNames,
  statDisplayName,
  withPositiveAt,
} from '@/lib/riven'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.rivenTitle')) })

const {
  data: optionsData,
  isPending: optionsPending,
  isError: optionsError,
  refetch: refetchOptions,
} = useQuery({
  queryKey: computed(() => ['riven', 'options', 'global', apiLang.value]),
  queryFn: () => fetchRivenOptions(apiLang.value),
  staleTime: 30 * 60_000,
  retry: 1,
})

const options = computed(() => optionsData.value ?? null)
const stats = computed(() => options.value?.stats ?? [])
const statsById = computed(() => new Map(stats.value.map((stat) => [stat.id, stat])))
const maxRank = computed(() => options.value?.maxRank ?? DEFAULT_RIVEN_RANK)
const rankOptions = computed(() =>
  Array.from({ length: maxRank.value + 1 }, (_, index) => index),
)

const weaponSearch = ref('')
const filteredWeapons = computed(() =>
  filterRivenWeapons(options.value?.weapons ?? [], weaponSearch.value),
)

const weaponId = computed(() => parseRivenText(route.query.weapon))
const selectedWeapon = computed(
  () => options.value?.weapons.find((weapon) => weapon.id === weaponId.value) ?? null,
)

const selectedShapeKey = computed<RivenShapeKey>(() => parseRivenShape(route.query.shape))
const shapeMeta = computed(() => {
  const key = selectedShapeKey.value
  const found = options.value?.shapes.find((shape) => shape.key === key)
  if (found) return found
  return {
    key,
    positives: key.startsWith('+++') ? 3 : 2,
    negatives: key.endsWith('-') ? 1 : 0,
    bonus: 1,
    malus: null,
  }
})
const rank = computed(() =>
  parseRivenRank(route.query.rank, maxRank.value, Math.min(DEFAULT_RIVEN_RANK, maxRank.value)),
)

const rawPositives = computed(() =>
  parseRivenStatList(route.query.pos, shapeMeta.value.positives),
)
const effectivePositives = computed(() => {
  const weapon = selectedWeapon.value
  if (!options.value || !weapon) return rawPositives.value
  return rawPositives.value.filter((id) => {
    const stat = statsById.value.get(id)
    return Boolean(stat && canStatRoll(stat, weapon, '+'))
  })
})

const rawNegative = computed(() =>
  shapeMeta.value.negatives > 0 ? parseRivenText(route.query.neg) : null,
)
const effectiveNegative = computed(() => {
  const id = rawNegative.value
  if (!id) return null
  const weapon = selectedWeapon.value
  if (!options.value || !weapon) return id
  if (effectivePositives.value.includes(id)) return null
  const stat = statsById.value.get(id)
  return stat && canStatRoll(stat, weapon, '-') ? id : null
})

function updateQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) {
      next[key] = value
    } else {
      delete next[key]
    }
  }
  void router.replace({ query: next })
}

watch(
  [options, () => route.query.weapon],
  ([currentOptions, rawWeapon]) => {
    if (!currentOptions || parseRivenText(rawWeapon)) return
    const first = currentOptions.weapons[0]
    if (first) updateQuery({ weapon: first.id })
  },
  { immediate: true },
)

function selectWeapon(weapon: RivenWeapon) {
  weaponSearch.value = ''
  if (weapon.id === weaponId.value) return
  updateQuery({ weapon: weapon.id, pos: undefined, neg: undefined })
}

function setShape(key: RivenShapeKey) {
  const nextShape = options.value?.shapes.find((shape) => shape.key === key)
  const slots = nextShape?.positives ?? (key.startsWith('+++') ? 3 : 2)
  const nextPos = effectivePositives.value.slice(0, slots)
  updateQuery({
    shape: key,
    pos: nextPos.length ? nextPos.join(',') : undefined,
    neg: nextShape && nextShape.negatives === 0 ? undefined : (effectiveNegative.value ?? undefined),
  })
}

function setRank(next: number) {
  updateQuery({ rank: next === maxRank.value ? undefined : String(next) })
}

function onPositiveChange(index: number, event: Event) {
  const value = (event.target as HTMLSelectElement).value || null
  const next = withPositiveAt(
    effectivePositives.value,
    index,
    value,
    shapeMeta.value.positives,
  )
  updateQuery({ pos: next.length ? next.join(',') : undefined })
}

function onNegativeChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value || null
  if (!value) {
    updateQuery({ neg: undefined })
    return
  }
  const nextPos = effectivePositives.value.filter((id) => id !== value)
  updateQuery({
    neg: value,
    pos: nextPos.length ? nextPos.join(',') : undefined,
  })
}

function isPositiveTaken(statId: string, index: number): boolean {
  return (
    (effectivePositives.value.includes(statId) && effectivePositives.value[index] !== statId) ||
    effectiveNegative.value === statId
  )
}

const positiveOptions = computed(() => {
  const weapon = selectedWeapon.value
  if (!weapon) return []
  return groupRivenStats(availableStatsForSign(stats.value, weapon, '+'))
})

const negativeOptions = computed(() => {
  const weapon = selectedWeapon.value
  if (!weapon) return []
  return groupRivenStats(availableStatsForSign(stats.value, weapon, '-'))
})

const rangeParams = computed<RivenRangeParams | null>(() => {
  const weapon = selectedWeapon.value
  if (!weapon) return null
  return {
    weapon: weapon.id,
    shape: selectedShapeKey.value,
    rank: rank.value,
    pos: effectivePositives.value,
    neg: effectiveNegative.value,
  }
})

const {
  data: rangeData,
  isPending: rangePending,
  isError: rangeError,
  refetch: refetchRange,
} = useQuery({
  queryKey: computed(() => [
    'riven',
    'range',
    'global',
    apiLang.value,
    rangeParams.value?.weapon ?? '',
    rangeParams.value?.shape ?? '',
    rangeParams.value?.rank ?? 0,
    rangeParams.value?.pos.join(',') ?? '',
    rangeParams.value?.neg ?? '',
  ]),
  queryFn: () => {
    const params = rangeParams.value
    if (!params) throw new Error('Riven range requires a weapon.')
    return fetchRivenRange(apiLang.value, params)
  },
  enabled: computed(() => Boolean(options.value && selectedWeapon.value && rangeParams.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const currentRange = computed(() => rangeData.value ?? null)

const selectedEntries = computed(() => {
  const range = currentRange.value
  if (!range) return []
  const entries = range.positives.map((entry) => ({ entry, negative: false }))
  if (range.negative) entries.push({ entry: range.negative, negative: true })
  return entries
})

const selectedNotices = computed(() => {
  const range = currentRange.value
  if (!range) return []
  const notices: { key: string; text: string }[] = []
  const entries = [...range.positives, ...(range.negative ? [range.negative] : [])]
  for (const entry of entries) {
    const name = nameForStatId(entry.statId)
    for (const quirk of entry.quirks) {
      notices.push({
        key: `${entry.statId}-${quirk}`,
        text: `${name}: ${t(`riven.quirks.${quirk}`)}`,
      })
    }
    if (entry.eligibility !== 'ok') {
      notices.push({
        key: `${entry.statId}-${entry.eligibility}`,
        text: `${name}: ${t(`riven.eligibility.${entry.eligibility}`)}`,
      })
    }
  }
  return notices
})

const tableGroups = computed(() => {
  const range = currentRange.value
  if (!range) return []
  return groupRivenTable(range.table, stats.value)
})

function statName(stat: RivenStat): string {
  return statDisplayName(stat, selectedWeapon.value?.rivenClass ?? 'rifle')
}

function nameForStatId(id: string): string {
  const stat = statsById.value.get(id)
  return stat ? statName(stat) : id
}

function statOptionLabel(stat: RivenStat, taken: boolean): string {
  const name = statName(stat)
  return taken ? `${name} · ${t('riven.statTaken')}` : name
}

function recipesFor(stat: RivenStat | null | undefined): string {
  const weapon = selectedWeapon.value
  if (!weapon || !stat?.spliced) return ''
  const pairs = splicedRecipeNames(stat, weapon.rivenClass, statsById.value)
  if (!pairs.length) return ''
  const pieces = pairs.map(([a, b]) => t('riven.recipePiece', { a, b }))
  return t('riven.recipeLabel', { recipes: pieces.join(t('riven.recipeSeparator')) })
}

function statPrefix(stat: RivenStat | null | undefined): string {
  if (!stat) return ''
  return [stat.prefix, stat.suffix].filter(Boolean).join(' · ')
}

function formatRange(range: RivenRangeValue): string {
  return `${range.fromText} ~ ${range.toText}`
}

function shapeShort(key: RivenShapeKey): string {
  return t(`riven.shapes.${rivenShapeLabelKey(key)}.short`)
}
</script>

<template>
  <div class="space-y-6" data-testid="riven-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('riven.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('riven.badge') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">{{ t('riven.subtitle') }}</p>
    </div>

    <UCard v-if="optionsPending && !options">
      <div class="space-y-4" data-testid="riven-options-loading">
        <p class="text-sm text-muted">{{ t('riven.loadingOptions') }}</p>
        <div class="grid gap-4 lg:grid-cols-2">
          <div class="h-80 animate-pulse rounded-xl bg-elevated" />
          <div class="h-80 animate-pulse rounded-xl bg-elevated" />
        </div>
      </div>
    </UCard>

    <UCard v-else-if="optionsError && !options">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('riven.loadOptionsFailedTitle')"
          :description="t('riven.loadOptionsFailedDescription')"
          data-testid="riven-options-error"
        />
        <UButton variant="outline" color="neutral" @click="refetchOptions()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="options">
      <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <UCard>
          <template #header>
            <h2 class="text-base font-semibold text-highlighted">{{ t('riven.configTitle') }}</h2>
          </template>

          <div class="space-y-6">
            <section class="space-y-3">
              <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.weaponLabel') }}</h3>
                <span class="text-xs text-muted" data-testid="riven-weapon-count">
                  {{ options.weapons.length }}
                </span>
              </div>

              <div
                v-if="selectedWeapon"
                class="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3"
                data-testid="riven-selected-weapon"
              >
                <CatalogImage
                  :src="selectedWeapon.imageUrl"
                  :alt="selectedWeapon.name"
                  class="size-14 shrink-0"
                  icon="i-lucide-swords"
                />
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="break-words text-sm font-semibold text-highlighted">
                      {{ selectedWeapon.name }}
                    </span>
                    <UBadge color="primary" variant="soft" size="sm">
                      {{ t(`riven.classes.${selectedWeapon.rivenClass}`) }}
                    </UBadge>
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ t(`riven.categories.${selectedWeapon.category}`) }}
                    </UBadge>
                    <UBadge v-if="selectedWeapon.isBow" color="info" variant="soft" size="sm">
                      {{ t('riven.bowBadge') }}
                    </UBadge>
                  </div>
                  <p
                    v-if="selectedWeapon.nameEn !== selectedWeapon.name"
                    class="text-xs text-muted"
                  >
                    {{ selectedWeapon.nameEn }}
                  </p>
                </div>
              </div>

              <div class="w-full">
                <label for="riven-weapon-search" class="mb-1 block text-xs font-medium text-muted">
                  {{ t('riven.weaponSearchLabel') }}
                </label>
                <UInput
                  id="riven-weapon-search"
                  v-model="weaponSearch"
                  type="search"
                  size="md"
                  class="w-full"
                  maxlength="100"
                  :placeholder="t('riven.weaponSearchPlaceholder')"
                  :aria-label="t('riven.weaponSearchLabel')"
                  data-testid="riven-weapon-search"
                />
                <p class="mt-1 text-xs text-muted">
                  {{ t('riven.weaponSearchHint', { total: options.weapons.length }) }}
                </p>
              </div>

              <div
                class="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-default p-1.5"
                data-testid="riven-weapon-list"
              >
                <p
                  v-if="filteredWeapons.items.length === 0"
                  class="px-2 py-3 text-center text-xs text-muted"
                >
                  {{ t('riven.weaponEmpty') }}
                </p>
                <button
                  v-for="weapon in filteredWeapons.items"
                  :key="weapon.id"
                  type="button"
                  class="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors"
                  :class="
                    weapon.id === selectedWeapon?.id
                      ? 'bg-primary/10 text-primary'
                      : 'text-toned hover:bg-elevated'
                  "
                  :aria-pressed="weapon.id === selectedWeapon?.id"
                  :data-testid="`riven-weapon-${weapon.id}`"
                  @click="selectWeapon(weapon)"
                >
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-medium">{{ weapon.name }}</span>
                    <span
                      v-if="weapon.nameEn !== weapon.name"
                      class="block truncate text-[11px] text-muted"
                    >
                      {{ weapon.nameEn }}
                    </span>
                  </span>
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                    {{ t(`riven.classes.${weapon.rivenClass}`) }}
                  </UBadge>
                </button>
              </div>
              <p v-if="filteredWeapons.total > filteredWeapons.items.length" class="text-xs text-muted">
                {{ t('riven.weaponSearchTruncated', { shown: filteredWeapons.items.length }) }}
              </p>
            </section>

            <section class="space-y-3 border-t border-default pt-5">
              <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.shapeLabel') }}</h3>
              <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <UButton
                  v-for="shape in options.shapes"
                  :key="shape.key"
                  :variant="selectedShapeKey === shape.key ? 'solid' : 'outline'"
                  :color="selectedShapeKey === shape.key ? 'primary' : 'neutral'"
                  class="h-auto w-full flex-col gap-0.5 py-2"
                  :aria-pressed="selectedShapeKey === shape.key"
                  :data-testid="`riven-shape-${shape.key}`"
                  @click="setShape(shape.key)"
                >
                  <span class="font-mono text-sm leading-5">{{ shape.key }}</span>
                  <span class="text-[11px] font-normal leading-4 opacity-80">
                    {{ shapeShort(shape.key) }}
                  </span>
                </UButton>
              </div>
            </section>

            <section class="space-y-3 border-t border-default pt-5">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.rankLabel') }}</h3>
                <UBadge v-if="rank === maxRank" color="primary" variant="soft" size="sm">
                  {{ t('riven.rankMax') }}
                </UBadge>
              </div>
              <div class="flex flex-wrap gap-1.5" role="group" :aria-label="t('riven.rankLabel')">
                <UButton
                  v-for="value in rankOptions"
                  :key="value"
                  size="sm"
                  class="min-w-9 justify-center px-2.5"
                  :variant="rank === value ? 'solid' : 'outline'"
                  :color="rank === value ? 'primary' : 'neutral'"
                  :aria-pressed="rank === value"
                  :data-testid="`riven-rank-${value}`"
                  @click="setRank(value)"
                >
                  {{ value }}
                </UButton>
              </div>
              <p class="text-xs text-muted">{{ t('riven.rankValue', { rank }) }}</p>
            </section>

            <section class="space-y-4 border-t border-default pt-5">
              <div>
                <h3 class="text-sm font-semibold text-highlighted">{{ t('riven.statsLabel') }}</h3>
                <p class="mt-1 text-xs text-muted">{{ t('riven.statsHint') }}</p>
              </div>

              <template v-for="index in shapeMeta.positives" :key="`positive-${index}`">
                <div v-if="selectedWeapon">
                  <label
                    :for="`riven-positive-${index}`"
                    class="mb-1 block text-xs font-medium text-muted"
                  >
                    {{ t('riven.positiveSlot', { index }) }}
                  </label>
                  <select
                    :id="`riven-positive-${index}`"
                    :value="effectivePositives[index - 1] ?? ''"
                    class="w-full rounded-lg border border-default bg-default px-3 py-2 text-sm text-highlighted outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                    :aria-label="t('riven.positiveSelectLabel', { index })"
                    :data-testid="`riven-positive-select-${index}`"
                    @change="onPositiveChange(index - 1, $event)"
                  >
                    <option value="">{{ t('riven.noStat') }}</option>
                    <optgroup
                      v-for="group in positiveOptions"
                      :key="group.sectionKey"
                      :label="t(`riven.sections.${group.sectionKey}`)"
                    >
                      <option
                        v-for="stat in group.stats"
                        :key="stat.id"
                        :value="stat.id"
                        :disabled="isPositiveTaken(stat.id, index - 1)"
                      >
                        {{ statOptionLabel(stat, isPositiveTaken(stat.id, index - 1)) }}
                      </option>
                    </optgroup>
                  </select>
                </div>
              </template>

              <div v-if="shapeMeta.negatives > 0 && selectedWeapon">
                <label for="riven-negative" class="mb-1 block text-xs font-medium text-muted">
                  {{ t('riven.negativeSlot') }}
                </label>
                <select
                  id="riven-negative"
                  :value="effectiveNegative ?? ''"
                  class="w-full rounded-lg border border-default bg-default px-3 py-2 text-sm text-highlighted outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                  :aria-label="t('riven.negativeSelectLabel')"
                  data-testid="riven-negative-select"
                  @change="onNegativeChange"
                >
                  <option value="">{{ t('riven.noNegative') }}</option>
                  <optgroup
                    v-for="group in negativeOptions"
                    :key="group.sectionKey"
                    :label="t(`riven.sections.${group.sectionKey}`)"
                  >
                    <option
                      v-for="stat in group.stats"
                      :key="stat.id"
                      :value="stat.id"
                      :disabled="effectivePositives.includes(stat.id)"
                    >
                      {{ statOptionLabel(stat, effectivePositives.includes(stat.id)) }}
                    </option>
                  </optgroup>
                </select>
              </div>
            </section>
          </div>
        </UCard>

        <UCard v-if="!selectedWeapon">
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('riven.weaponNotFound')"
            data-testid="riven-weapon-not-found"
          />
        </UCard>

        <UCard v-else>
          <template #header>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-lg font-semibold text-highlighted">
                    {{ t('riven.resultsTitle') }}
                  </h2>
                  <UBadge color="neutral" variant="soft" size="sm" class="font-mono">
                    {{ selectedShapeKey }}
                  </UBadge>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t('riven.rankValue', { rank }) }}
                  </UBadge>
                </div>
                <p class="text-xs text-muted">{{ t('riven.resultsSubtitle') }}</p>
              </div>
              <span class="max-w-full truncate text-sm font-medium text-toned">
                {{ selectedWeapon.name }}
              </span>
            </div>
          </template>

          <div v-if="rangePending && !currentRange" class="space-y-3" data-testid="riven-range-loading">
            <p class="text-sm text-muted">{{ t('riven.loadingRange') }}</p>
            <div v-for="index in 2" :key="index" class="h-24 animate-pulse rounded-xl bg-elevated" />
          </div>

          <div v-else-if="rangeError && !currentRange" class="space-y-4">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="t('riven.loadRangeFailedTitle')"
              :description="t('riven.loadRangeFailedDescription')"
              data-testid="riven-range-error"
            />
            <UButton variant="outline" color="neutral" size="sm" @click="refetchRange()">
              {{ t('common.retry') }}
            </UButton>
          </div>

          <div v-else-if="currentRange" class="space-y-4" data-testid="riven-results">
            <div
              v-if="selectedEntries.length === 0"
              class="rounded-xl border border-dashed border-default p-6 text-center text-sm text-muted"
              data-testid="riven-no-selection"
            >
              {{ t('riven.noSelection') }}
            </div>

            <article
              v-for="item in selectedEntries"
              :key="`${item.negative ? 'neg' : 'pos'}-${item.entry.statId}`"
              class="rounded-xl border border-default bg-elevated/30 p-4"
              :data-testid="`riven-result-${item.entry.statId}`"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-[12rem] flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      :color="item.negative ? 'warning' : 'success'"
                      variant="soft"
                      size="sm"
                    >
                      {{ item.negative ? t('riven.negativeBadge') : t('riven.positiveBadge') }}
                    </UBadge>
                    <h3 class="text-sm font-semibold text-highlighted">
                      {{ nameForStatId(item.entry.statId) }}
                    </h3>
                    <UBadge
                      v-if="statsById.get(item.entry.statId)?.spliced"
                      color="secondary"
                      variant="soft"
                      size="sm"
                    >
                      {{ t('riven.splicedBadge') }}
                    </UBadge>
                    <UBadge
                      v-if="statsById.get(item.entry.statId)?.spliced"
                      color="primary"
                      variant="soft"
                      size="sm"
                    >
                      {{ t('riven.positiveOnlyBadge') }}
                    </UBadge>
                  </div>
                  <p
                    v-if="statPrefix(statsById.get(item.entry.statId))"
                    class="text-xs text-muted"
                  >
                    {{ statPrefix(statsById.get(item.entry.statId)) }}
                  </p>
                  <p
                    v-if="statsById.get(item.entry.statId)?.spliced"
                    class="text-xs text-muted"
                  >
                    {{ recipesFor(statsById.get(item.entry.statId)) }}
                  </p>
                  <div
                    v-if="item.entry.quirks.length || item.entry.eligibility !== 'ok'"
                    class="flex flex-wrap gap-1 pt-1"
                  >
                    <UBadge
                      v-for="quirk in item.entry.quirks"
                      :key="quirk"
                      color="info"
                      variant="soft"
                      size="sm"
                    >
                      {{ t(`riven.quirkBadges.${quirk}`) }}
                    </UBadge>
                    <UBadge
                      v-if="item.entry.eligibility !== 'ok'"
                      color="warning"
                      variant="soft"
                      size="sm"
                    >
                      {{ t(`riven.eligibilityBadges.${item.entry.eligibility}`) }}
                    </UBadge>
                  </div>
                </div>
                <div class="shrink-0 text-right">
                  <div
                    class="font-mono text-base font-semibold tabular-nums text-highlighted sm:text-lg"
                  >
                    {{ formatRange(item.entry.range) }}
                  </div>
                  <div class="mt-0.5 text-[11px] text-muted">{{ t('riven.rangeLabel') }}</div>
                </div>
              </div>
            </article>

            <ul
              v-if="selectedNotices.length"
              class="space-y-1.5 rounded-xl border border-default bg-elevated/40 p-3 text-xs leading-5 text-toned"
              data-testid="riven-notices"
            >
              <li
                v-for="notice in selectedNotices"
                :key="notice.key"
                class="flex items-start gap-1.5"
              >
                <UIcon name="i-lucide-info" class="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span>{{ notice.text }}</span>
              </li>
            </ul>
          </div>
        </UCard>
      </div>

      <UCard v-if="selectedWeapon && currentRange">
        <details class="group" data-testid="riven-table-details">
          <summary
            class="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden"
          >
            <div class="min-w-0">
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('riven.tableTitle', { count: currentRange.table.length }) }}
              </h2>
              <p class="mt-1 text-xs text-muted">{{ t('riven.tableHint') }}</p>
            </div>
            <UIcon
              name="i-lucide-chevron-down"
              class="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
            />
          </summary>

          <div class="mt-4 border-t border-default pt-4">
            <p v-if="tableGroups.length === 0" class="text-sm text-muted">
              {{ t('riven.tableEmpty') }}
            </p>
            <div v-else class="overflow-x-auto">
              <table class="w-full min-w-[600px] border-collapse text-sm">
                <thead>
                  <tr class="border-b border-default text-left text-xs text-muted">
                    <th class="py-2 pe-3 font-medium">
                      {{ t('riven.tableColumns.stat') }}
                    </th>
                    <th class="py-2 pe-3 font-medium">
                      {{ t('riven.tableColumns.positive') }}
                    </th>
                    <th class="py-2 pe-3 font-medium">
                      {{ t('riven.tableColumns.negative') }}
                    </th>
                    <th class="py-2 font-medium">{{ t('riven.tableColumns.note') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="group in tableGroups" :key="group.sectionKey">
                    <tr class="bg-elevated/60">
                      <th colspan="4" class="px-2 py-2 text-left text-xs font-semibold text-highlighted">
                        <span class="flex items-center gap-1.5">
                          <UIcon
                            :name="RIVEN_SECTION_ICONS[group.sectionKey]"
                            class="size-3.5 text-primary"
                          />
                          {{ t(`riven.sections.${group.sectionKey}`) }}
                          <span class="font-normal text-muted">· {{ group.rows.length }}</span>
                        </span>
                      </th>
                    </tr>
                    <tr
                      v-for="item in group.rows"
                      :key="item.row.statId"
                      class="border-b border-default/60 align-top last:border-b-0"
                      :data-testid="`riven-table-row-${item.row.statId}`"
                    >
                      <td class="py-2 pe-3">
                        <div class="font-medium text-highlighted">{{ statName(item.stat) }}</div>
                        <div
                          v-if="item.stat.spliced"
                          class="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted"
                        >
                          <UBadge color="secondary" variant="soft" size="sm">
                            {{ t('riven.splicedBadge') }}
                          </UBadge>
                          <UBadge color="primary" variant="soft" size="sm">
                            {{ t('riven.positiveOnlyBadge') }}
                          </UBadge>
                          <span>{{ recipesFor(item.stat) }}</span>
                        </div>
                      </td>
                      <td class="whitespace-nowrap py-2 pe-3 font-mono text-xs tabular-nums text-toned">
                        {{ item.row.positive ? formatRange(item.row.positive) : t('riven.tableNotAvailable') }}
                      </td>
                      <td class="whitespace-nowrap py-2 pe-3 font-mono text-xs tabular-nums text-toned">
                        {{ item.row.negative ? formatRange(item.row.negative) : t('riven.tableNotAvailable') }}
                      </td>
                      <td class="py-2">
                        <div class="flex flex-wrap gap-1">
                          <UBadge
                            v-if="item.row.eligibility !== 'ok'"
                            color="warning"
                            variant="soft"
                            size="sm"
                          >
                            {{ t(`riven.eligibilityBadges.${item.row.eligibility}`) }}
                          </UBadge>
                          <UBadge
                            v-if="item.stat.id === 'critChance' && selectedWeapon?.rivenClass === 'melee'"
                            color="info"
                            variant="soft"
                            size="sm"
                          >
                            {{ t('riven.quirkBadges.heavyAttack') }}
                          </UBadge>
                          <UBadge
                            v-if="item.stat.id === 'fireRate' && selectedWeapon?.isBow"
                            color="info"
                            variant="soft"
                            size="sm"
                          >
                            {{ t('riven.quirkBadges.bow') }}
                          </UBadge>
                        </div>
                      </td>
                    </tr>
                  </template>
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </UCard>

      <UCard>
        <template #header>
          <h2 class="text-base font-semibold text-highlighted">{{ t('riven.rulesTitle') }}</h2>
        </template>
        <ul class="grid gap-2 text-sm leading-6 text-toned sm:grid-cols-2">
          <li class="flex items-start gap-2">
            <UIcon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t('riven.rules.disposition') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t('riven.rules.ips') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t('riven.rules.spliced') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t('riven.rules.ammo') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t('riven.rules.heavy') }}</span>
          </li>
          <li class="flex items-start gap-2">
            <UIcon name="i-lucide-circle-check" class="mt-1 size-4 shrink-0 text-success" />
            <span>{{ t('riven.rules.eligibility') }}</span>
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
