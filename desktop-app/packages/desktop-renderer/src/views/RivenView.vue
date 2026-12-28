<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  fetchRivenOptions,
  fetchRivenRange,
  type RivenClass,
  type RivenShapeKey,
  type RivenStat,
  type RivenWeapon,
} from '@/api/riven'
import { getApiErrorMessage } from '@/api/http'
import { usePreferencesStore } from '@/stores/preferences'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'

const { t } = useI18n()
const route = useRoute()
const preferences = usePreferencesStore()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const CLASS_KEYS: RivenClass[] = ['rifle', 'shotgun', 'pistol', 'melee', 'archgun']
const CLASS_LABEL_KEYS: Record<RivenClass, string> = {
  rifle: 'riven.classRifle',
  shotgun: 'riven.classShotgun',
  pistol: 'riven.classPistol',
  melee: 'riven.classMelee',
  archgun: 'riven.classArchgun',
}

const optionsQuery = useQuery({
  queryKey: computed(() => ['riven-options', preferences.realm, lang.value]),
  queryFn: () => fetchRivenOptions(lang.value),
})
const options = computed(() => optionsQuery.data.value ?? null)

const classFilter = ref<'all' | RivenClass>('all')
const weaponSearch = ref('')
const selectedWeaponId = ref<string | null>(
  typeof route.query.weapon === 'string' ? route.query.weapon : null,
)
const shapeKey = ref<RivenShapeKey>('++-')
const rank = ref(8)
const positives = ref<string[]>([])
const negative = ref<string | null>(null)
const statSearch = ref('')

const weapon = computed<RivenWeapon | null>(
  () => options.value?.weapons.find((entry) => entry.id === selectedWeaponId.value) ?? null,
)
const shape = computed(
  () => options.value?.shapes.find((entry) => entry.key === shapeKey.value) ?? null,
)

const filteredWeapons = computed(() => {
  const list = options.value?.weapons ?? []
  const query = weaponSearch.value.trim().toLowerCase()
  return list.filter((entry) => {
    if (classFilter.value !== 'all' && entry.rivenClass !== classFilter.value) return false
    if (!query) return true
    return entry.name.toLowerCase().includes(query) || entry.nameEn.toLowerCase().includes(query)
  })
})

function effectivePolarity(stat: RivenStat, cls: RivenClass): string {
  return cls === 'melee' ? (stat.meleePolarity ?? stat.polarity) : stat.polarity
}

const positiveEligible = computed(() => {
  const current = weapon.value
  const stats = options.value?.stats ?? []
  if (!current) return []
  return stats.filter((stat) => {
    if (!stat.classes.includes(current.rivenClass)) return false
    return effectivePolarity(stat, current.rivenClass) !== 'negOnly'
  })
})
const negativeEligible = computed(() => {
  const current = weapon.value
  const stats = options.value?.stats ?? []
  if (!current) return []
  return stats.filter((stat) => {
    if (!stat.classes.includes(current.rivenClass)) return false
    return effectivePolarity(stat, current.rivenClass) !== 'posOnly'
  })
})

const filteredPositiveEligible = computed(() => {
  const query = statSearch.value.trim().toLowerCase()
  return positiveEligible.value.filter((stat) => {
    if (positives.value.includes(stat.id)) return false
    if (!query) return true
    return (
      stat.name.toLowerCase().includes(query) || (stat.prefix ?? '').toLowerCase().includes(query)
    )
  })
})

const negativeOptions = computed(() => [
  { value: '__none__', label: t('riven.noNegative') },
  ...negativeEligible.value.map((stat) => ({ value: stat.id, label: stat.name })),
])

function statName(id: string): string {
  return options.value?.stats.find((stat) => stat.id === id)?.name ?? id
}

watch(
  options,
  (value) => {
    if (!value) return
    if (
      selectedWeaponId.value &&
      !value.weapons.some((entry) => entry.id === selectedWeaponId.value)
    ) {
      selectedWeaponId.value = null
    }
    rank.value = Math.min(rank.value, value.maxRank)
  },
  { immediate: true },
)

function selectWeapon(entry: RivenWeapon) {
  selectedWeaponId.value = entry.id
  positives.value = []
  negative.value = null
  rank.value = Math.min(rank.value, options.value?.maxRank ?? 8)
  // Keep the current shape; incompatible stats are cleared above.
}

function setClassFilter(value: 'all' | RivenClass) {
  classFilter.value = value
}

function togglePositive(stat: RivenStat) {
  const limit = shape.value?.positives ?? 0
  const index = positives.value.indexOf(stat.id)
  if (index >= 0) {
    positives.value = positives.value.filter((id) => id !== stat.id)
    return
  }
  if (positives.value.length >= limit) return
  positives.value = [...positives.value, stat.id]
}

watch(shapeKey, () => {
  const current = shape.value
  if (!current) return
  positives.value = positives.value.slice(0, current.positives)
  if (current.negatives === 0) negative.value = null
  rank.value = Math.min(rank.value, options.value?.maxRank ?? 8)
})

watch(selectedWeaponId, () => {
  const current = weapon.value
  if (!current) return
  const posIds = new Set(positiveEligible.value.map((stat) => stat.id))
  const negIds = new Set(negativeEligible.value.map((stat) => stat.id))
  positives.value = positives.value.filter((id) => posIds.has(id))
  if (negative.value && !negIds.has(negative.value)) negative.value = null
})

const selectionReady = computed(() => {
  const currentShape = shape.value
  if (!weapon.value || !currentShape) return false
  if (positives.value.length !== currentShape.positives) return false
  if (currentShape.negatives > 0 && !negative.value) return false
  return true
})

const rangeQuery = useQuery({
  queryKey: computed(() => [
    'riven-range',
    preferences.realm,
    lang.value,
    selectedWeaponId.value,
    shapeKey.value,
    rank.value,
    [...positives.value].sort().join(','),
    negative.value,
  ]),
  queryFn: () =>
    fetchRivenRange(lang.value, {
      weapon: selectedWeaponId.value!,
      shape: shapeKey.value,
      rank: rank.value,
      pos: positives.value,
      neg: negative.value,
    }),
  enabled: computed(() => selectionReady.value),
})
const range = computed(() => rangeQuery.data.value ?? null)

function shapeLabel(key: RivenShapeKey): string {
  return key
}

function eligibilityLabel(value: string): string {
  if (value === 'uncertain') return t('riven.eligibilityUncertain')
  if (value === 'vintage') return t('riven.eligibilityVintage')
  return t('riven.eligibilityOk')
}

function resetSelection() {
  positives.value = []
  negative.value = null
  rank.value = options.value?.maxRank ?? 8
  shapeKey.value = '++-'
}

const rangeError = computed(() =>
  rangeQuery.isError.value ? getApiErrorMessage(rangeQuery.error.value) : '',
)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('riven.title')" :subtitle="t('riven.subtitle')">
      <UButton
        size="xs"
        color="neutral"
        variant="subtle"
        icon="i-tabler-rotate"
        @click="resetSelection">
        {{ t('riven.reset') }}
      </UButton>
    </PageHeader>

    <LoadingBlock v-if="optionsQuery.isPending.value" :label="t('riven.loadingOptions')" />
    <ErrorBlock
      v-else-if="optionsQuery.isError.value"
      :message="getApiErrorMessage(optionsQuery.error.value)"
      @retry="optionsQuery.refetch()" />
    <div v-else-if="options" class="flex min-h-0 flex-1 gap-4">
      <!-- Weapon picker -->
      <div
        class="flex w-[270px] shrink-0 flex-col rounded-xl border border-default bg-elevated/30 p-3">
        <div class="text-xs font-semibold text-default">{{ t('riven.weapon') }}</div>
        <UInput
          v-model="weaponSearch"
          icon="i-tabler-search"
          size="sm"
          class="mt-2 w-full"
          :placeholder="t('riven.weaponSearch')" />
        <div class="mt-2 flex flex-wrap gap-1">
          <button
            type="button"
            class="rounded-full px-2 py-0.5 text-[11px] transition-colors"
            :class="
              classFilter === 'all'
                ? 'bg-primary/15 text-primary'
                : 'bg-default/60 text-muted hover:text-default'
            "
            @click="setClassFilter('all')">
            {{ t('common.all') }}
          </button>
          <button
            v-for="cls in CLASS_KEYS"
            :key="cls"
            type="button"
            class="rounded-full px-2 py-0.5 text-[11px] transition-colors"
            :class="
              classFilter === cls
                ? 'bg-primary/15 text-primary'
                : 'bg-default/60 text-muted hover:text-default'
            "
            @click="setClassFilter(cls)">
            {{ t(CLASS_LABEL_KEYS[cls]) }}
          </button>
        </div>
        <div class="wf-scroll mt-2 min-h-0 flex-1 overflow-y-auto pr-1">
          <div v-if="!filteredWeapons.length" class="py-6 text-center text-xs text-muted">
            {{ t('riven.noWeapons') }}
          </div>
          <button
            v-for="entry in filteredWeapons"
            :key="entry.id"
            type="button"
            class="mb-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors"
            :class="
              selectedWeaponId === entry.id ? 'bg-primary/12 text-primary' : 'hover:bg-elevated'
            "
            @click="selectWeapon(entry)">
            <img
              v-if="entry.imageUrl"
              :src="entry.imageUrl"
              alt=""
              class="size-8 shrink-0 object-contain"
              loading="lazy" />
            <div class="min-w-0 flex-1">
              <div
                class="truncate text-xs font-medium"
                :class="selectedWeaponId === entry.id ? 'text-primary' : 'text-default'">
                {{ entry.name }}
              </div>
              <div class="truncate text-[10px] text-muted">{{ entry.nameEn }}</div>
            </div>
            <UBadge size="sm" color="neutral" variant="subtle">
              {{ t(CLASS_LABEL_KEYS[entry.rivenClass]) }}
            </UBadge>
          </button>
        </div>
        <div class="mt-1 shrink-0 text-[10px] text-muted">
          {{ filteredWeapons.length }} / {{ options.weapons.length }}
        </div>
      </div>

      <!-- Config -->
      <div
        class="flex w-[330px] shrink-0 flex-col rounded-xl border border-default bg-elevated/30 p-3">
        <div v-if="weapon" class="flex items-center gap-2 border-b border-default pb-2">
          <img
            v-if="weapon.imageUrl"
            :src="weapon.imageUrl"
            alt=""
            class="size-10 object-contain" />
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-semibold text-default">{{ weapon.name }}</div>
            <div class="truncate text-[10px] text-muted">
              {{ weapon.nameEn }} · {{ t(CLASS_LABEL_KEYS[weapon.rivenClass]) }}
              <template v-if="weapon.isBow">· {{ t('riven.isBow') }}</template>
            </div>
          </div>
        </div>
        <EmptyState v-else compact icon="i-tabler-target" :title="t('riven.selectWeapon')" />

        <div class="wf-scroll mt-2 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div>
            <div class="mb-1.5 text-[11px] font-medium text-muted">{{ t('riven.shape') }}</div>
            <div class="grid grid-cols-4 gap-1.5">
              <button
                v-for="item in options.shapes"
                :key="item.key"
                type="button"
                class="rounded-md border px-2 py-1.5 text-center font-mono text-xs transition-colors"
                :class="
                  shapeKey === item.key
                    ? 'border-primary/50 bg-primary/12 text-primary'
                    : 'border-default bg-default/40 text-muted hover:text-default'
                "
                @click="shapeKey = item.key">
                {{ shapeLabel(item.key) }}
              </button>
            </div>
          </div>

          <div>
            <div class="mb-1 flex items-center justify-between text-[11px] text-muted">
              <span class="font-medium">{{ t('riven.rank') }}</span>
              <span class="font-mono text-default">{{ t('riven.rankValue', { rank }) }}</span>
            </div>
            <input
              v-model.number="rank"
              type="range"
              min="0"
              :max="options.maxRank"
              step="1"
              class="w-full accent-[var(--ui-primary)]" />
            <div class="flex justify-between text-[10px] text-muted">
              <span>0</span>
              <span>{{ t('riven.maxRank', { rank: options.maxRank }) }}</span>
            </div>
          </div>

          <div>
            <div class="mb-1 flex items-center justify-between text-[11px]">
              <span class="font-medium text-muted">{{ t('riven.positiveStats') }}</span>
              <span class="text-muted">{{ positives.length }} / {{ shape?.positives ?? 0 }}</span>
            </div>
            <div v-if="positives.length" class="mb-1.5 flex flex-wrap gap-1">
              <button
                v-for="id in positives"
                :key="id"
                type="button"
                class="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] text-primary"
                @click="positives = positives.filter((entry) => entry !== id)">
                {{ statName(id) }}
                <UIcon name="i-tabler-x" class="size-3" />
              </button>
            </div>
            <template v-if="weapon">
              <UInput
                v-model="statSearch"
                icon="i-tabler-search"
                size="xs"
                class="mb-1.5 w-full"
                :placeholder="t('riven.searchStat')" />
              <div
                class="wf-scroll max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-default bg-default/35 p-1">
                <div
                  v-if="!filteredPositiveEligible.length"
                  class="py-3 text-center text-[11px] text-muted">
                  {{ t('common.empty') }}
                </div>
                <button
                  v-for="stat in filteredPositiveEligible"
                  :key="stat.id"
                  type="button"
                  class="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] transition-colors hover:bg-elevated disabled:cursor-not-allowed disabled:opacity-45"
                  :disabled="positives.length >= (shape?.positives ?? 0)"
                  @click="togglePositive(stat)">
                  <UIcon name="i-tabler-plus" class="size-3 shrink-0 text-muted" />
                  <span class="min-w-0 flex-1 truncate text-default">{{ stat.name }}</span>
                  <UBadge v-if="stat.spliced" size="sm" color="info" variant="subtle">
                    {{ t('riven.spliced') }}
                  </UBadge>
                  <UBadge
                    v-if="effectivePolarity(stat, weapon.rivenClass) === 'posOnly'"
                    size="sm"
                    color="neutral"
                    variant="subtle">
                    {{ t('riven.posOnly') }}
                  </UBadge>
                </button>
              </div>
            </template>
          </div>

          <div v-if="(shape?.negatives ?? 0) > 0">
            <div class="mb-1 text-[11px] font-medium text-muted">{{ t('riven.negativeStat') }}</div>
            <USelect
              :model-value="negative ?? '__none__'"
              :items="negativeOptions"
              size="sm"
              class="w-full"
              :disabled="!weapon"
              @update:model-value="
                negative = typeof $event === 'string' && $event !== '__none__' ? $event : null
              " />
          </div>
          <p
            v-if="!selectionReady"
            class="rounded-md bg-default/50 px-2 py-1.5 text-[11px] leading-relaxed text-muted">
            {{
              !weapon
                ? t('riven.selectWeapon')
                : positives.length !== (shape?.positives ?? 0)
                  ? t('riven.selectPositive')
                  : t('riven.selectNegative')
            }}
          </p>
        </div>
      </div>

      <!-- Result -->
      <div class="flex min-w-0 flex-1 flex-col rounded-xl border border-default bg-elevated/30 p-3">
        <div class="flex shrink-0 items-center justify-between">
          <div class="text-xs font-semibold text-default">{{ t('riven.resultTitle') }}</div>
          <span v-if="range" class="text-[10px] text-muted">
            {{ t('riven.disposition') }} ×{{ options.disposition }}
          </span>
        </div>
        <LoadingBlock v-if="rangeQuery.isFetching.value" compact :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="rangeQuery.isError.value"
          compact
          :message="rangeError"
          @retry="rangeQuery.refetch()" />
        <EmptyState
          v-else-if="!range"
          compact
          icon="i-tabler-diamond"
          :title="t('riven.noSelection')" />
        <div v-else class="wf-scroll mt-2 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          <div class="rounded-lg border border-default bg-default/35 p-2.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-semibold text-default">
                {{ range.weapon.name }}
                <span class="font-mono text-primary">{{ range.shape.key }}</span>
              </span>
              <span class="text-muted">{{ t('riven.rankValue', { rank: range.rank }) }}</span>
            </div>
            <div class="mt-2 space-y-1.5">
              <div
                v-for="entry in range.positives"
                :key="`${entry.statId}-pos`"
                class="flex items-center justify-between gap-2 rounded-md bg-primary/8 px-2.5 py-1.5">
                <div class="min-w-0">
                  <div class="truncate text-xs font-medium text-default">
                    + {{ statName(entry.statId) }}
                  </div>
                  <div class="mt-0.5 text-[10px] text-muted">
                    {{ eligibilityLabel(entry.eligibility) }}
                  </div>
                </div>
                <div class="shrink-0 font-mono text-xs font-semibold text-primary">
                  {{ entry.range.fromText }} ~ {{ entry.range.toText }}
                </div>
              </div>
              <div
                v-if="range.negative"
                class="flex items-center justify-between gap-2 rounded-md bg-rose-500/8 px-2.5 py-1.5">
                <div class="min-w-0">
                  <div class="truncate text-xs font-medium text-default">
                    − {{ statName(range.negative.statId) }}
                  </div>
                  <div class="mt-0.5 text-[10px] text-muted">
                    {{ eligibilityLabel(range.negative.eligibility) }}
                  </div>
                </div>
                <div class="shrink-0 font-mono text-xs font-semibold text-rose-300">
                  {{ range.negative.range.fromText }} ~ {{ range.negative.range.toText }}
                </div>
              </div>
            </div>
            <div
              v-if="
                [...range.positives, ...(range.negative ? [range.negative] : [])].some(
                  (entry) => entry.quirks.length,
                )
              "
              class="mt-2 space-y-1 border-t border-default pt-2">
              <p
                v-for="entry in [
                  ...range.positives,
                  ...(range.negative ? [range.negative] : []),
                ].filter((item) => item.quirks.length)"
                :key="`${entry.statId}-quirk`"
                class="text-[11px] leading-relaxed text-amber-300">
                <template v-for="quirk in entry.quirks" :key="quirk">
                  {{ quirk === 'bow' ? t('riven.quirksBow') : t('riven.quirksHeavyAttack') }}
                </template>
              </p>
            </div>
          </div>

          <div>
            <div class="mb-1.5 text-[11px] font-semibold text-muted">
              {{ t('riven.tableTitle') }}
            </div>
            <div class="overflow-hidden rounded-lg border border-default">
              <div
                class="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 border-b border-default bg-default/60 px-2.5 py-1.5 text-[10px] font-medium text-muted">
                <span>{{ t('riven.statColumn') }}</span>
                <span class="text-right">{{ t('riven.positiveColumn') }}</span>
                <span class="text-right">{{ t('riven.negativeColumn') }}</span>
              </div>
              <div
                v-for="row in range.table"
                :key="row.statId"
                class="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 border-b border-default/50 px-2.5 py-1.5 text-[11px] last:border-b-0">
                <span class="min-w-0 truncate text-default">{{ statName(row.statId) }}</span>
                <span
                  class="text-right font-mono"
                  :class="row.positive ? 'text-primary' : 'text-muted/40'">
                  {{ row.positive ? `${row.positive.fromText}~${row.positive.toText}` : '—' }}
                </span>
                <span
                  class="text-right font-mono"
                  :class="row.negative ? 'text-rose-300' : 'text-muted/40'">
                  {{ row.negative ? `${row.negative.fromText}~${row.negative.toText}` : '—' }}
                </span>
              </div>
            </div>
          </div>
          <p class="text-[10px] leading-relaxed text-muted">{{ t('riven.loadoutHint') }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
