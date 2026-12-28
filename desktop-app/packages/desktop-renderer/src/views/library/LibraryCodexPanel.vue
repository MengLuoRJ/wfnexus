<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  deleteCodexProgress,
  fetchCodexEntries,
  fetchCodexEntryDetail,
  fetchCodexProgress,
  upsertCodexProgress,
  type CodexCategory,
} from '@/api/codex'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import { getApiErrorMessage } from '@/api/http'
import { CODEX_CATEGORY_ICONS } from '@/lib/codex'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import { useLibraryDetailBack } from '@/composables/useLibraryDetailBack'
import RarityBadge from '@/components/RarityBadge.vue'

const { t } = useI18n()
const preferences = usePreferencesStore()
const session = useSessionStore()
const queryClient = useQueryClient()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const categories: Array<{ key: CodexCategory; labelKey: string }> = [
  { key: 'enemies', labelKey: 'library.codexEnemies' },
  { key: 'fish', labelKey: 'library.codexFish' },
  { key: 'conservation', labelKey: 'library.codexConservation' },
  { key: 'objects', labelKey: 'library.codexObjects' },
  { key: 'lore', labelKey: 'library.codexLore' },
  { key: 'quests', labelKey: 'library.codexQuests' },
]

const route = useRoute()
const initialCategory = route.query.category
const category = ref<CodexCategory>(
  typeof initialCategory === 'string' && categories.some((entry) => entry.key === initialCategory)
    ? (initialCategory as CodexCategory)
    : 'enemies',
)
const q = ref('')
const appliedQ = ref('')
const faction = ref('__all__')
const group = ref('__all__')
const page = ref(1)
const selectedId = ref<string | null>(
  typeof route.query.entry === 'string' ? route.query.entry : null,
)
const closeDetail = useLibraryDetailBack(() => {
  selectedId.value = null
})
const scanCount = ref(0)
const unlocked = ref(false)
const saving = ref(false)
const saveError = ref('')

let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
    page.value = 1
  }, 300)
})
watch([category], () => {
  faction.value = '__all__'
  group.value = '__all__'
  page.value = 1
  selectedId.value = null
})
watch([faction, group], () => {
  page.value = 1
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'codex-entries',
    preferences.realm,
    lang.value,
    category.value,
    appliedQ.value,
    faction.value,
    group.value,
    page.value,
  ]),
  queryFn: () =>
    fetchCodexEntries(lang.value, {
      category: category.value,
      q: appliedQ.value || undefined,
      faction: faction.value === '__all__' ? undefined : faction.value,
      group: group.value === '__all__' ? undefined : group.value,
      page: page.value,
    }),
})
const detailQuery = useQuery({
  queryKey: computed(() => ['codex-entry-detail', preferences.realm, lang.value, selectedId.value]),
  queryFn: () => fetchCodexEntryDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const progressQuery = useQuery({
  queryKey: computed(() => ['codex-progress', preferences.realm, session.user?.id ?? 'guest']),
  queryFn: () => fetchCodexProgress(),
  enabled: computed(() => session.signedIn),
})
const entry = computed(() => detailQuery.data.value?.entry ?? null)
const progressMap = computed(
  () => new Map((progressQuery.data.value?.items ?? []).map((item) => [item.entryId, item])),
)

watch(
  entry,
  (value) => {
    if (!value) return
    const existing = progressMap.value.get(value.id)
    scanCount.value = existing?.scannedCount ?? 0
    unlocked.value = existing?.unlocked ?? false
    saveError.value = ''
  },
  { immediate: true },
)

const factionOptions = computed(() => [
  { value: '__all__', label: t('library.factionAll') },
  ...(listQuery.data.value?.facets.factions ?? []).map((item) => ({
    value: item.key,
    label: `${item.name} (${item.count})`,
  })),
])
const groupOptions = computed(() => [
  { value: '__all__', label: t('library.groupAll') },
  ...(listQuery.data.value?.facets.groups ?? []).map((item) => ({
    value: item.key,
    label: `${item.name} (${item.count})`,
  })),
])

async function saveProgress(reset = false) {
  if (!entry.value || !session.signedIn) return
  saving.value = true
  saveError.value = ''
  try {
    if (reset) {
      await deleteCodexProgress(entry.value.id)
    } else {
      await upsertCodexProgress({
        entryId: entry.value.id,
        scannedCount: Math.max(0, Math.min(9999, Math.floor(scanCount.value || 0))),
        unlocked: unlocked.value,
      })
    }
    await queryClient.invalidateQueries({ queryKey: ['codex-progress'] })
  } catch (error) {
    saveError.value = getApiErrorMessage(error)
  } finally {
    saving.value = false
  }
}

function fmtChance(value: number): string {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `${number.toFixed(2)}%`
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <template v-if="selectedId">
      <LibraryDetailShell @back="closeDetail">
        <LoadingBlock v-if="detailQuery.isPending.value" :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="detailQuery.isError.value"
          :message="(detailQuery.error.value as Error)?.message"
          @retry="detailQuery.refetch()" />
        <template v-else-if="entry">
          <UCard>
            <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div
                class="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-default/60 sm:size-32">
                <img
                  v-if="entry.imageUrl"
                  :src="entry.imageUrl"
                  :alt="entry.name"
                  class="size-full object-contain" />
                <UIcon v-else name="i-tabler-book-2" class="size-10 text-muted" />
              </div>
              <div class="min-w-0 flex-1 space-y-3">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                      {{ entry.name }}
                    </h1>
                    <UBadge color="primary" variant="soft" size="sm">
                      {{ entry.categoryName }}
                    </UBadge>
                    <UBadge v-if="entry.factionName" color="neutral" variant="soft" size="sm">
                      {{ entry.factionName }}
                    </UBadge>
                    <UBadge v-if="entry.variant" color="neutral" variant="soft" size="sm">
                      {{ entry.variant }}
                    </UBadge>
                    <UBadge v-if="entry.secret" color="warning" variant="soft" size="sm">
                      Secret
                    </UBadge>
                  </div>
                  <p class="mt-1 text-sm text-muted">
                    {{ t('library.nameEn') }}: {{ entry.nameEn || '—' }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge
                    v-if="progressMap.get(entry.id)?.unlocked"
                    color="success"
                    variant="soft"
                    size="sm">
                    {{ t('library.unlocked') }}
                  </UBadge>
                  <UBadge
                    v-else-if="entry.scansRequired !== null"
                    color="neutral"
                    variant="soft"
                    size="sm">
                    {{ t('library.scanRequirement') }}: {{ entry.scansRequired }}
                  </UBadge>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t('library.dropCount', { count: entry.drops.length }) }}
                  </UBadge>
                </div>
              </div>
            </div>
          </UCard>

          <UCard>
            <div class="space-y-6">
              <section>
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.description') }}
                </h2>
                <p
                  v-if="entry.description"
                  class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
                  {{ entry.description }}
                </p>
                <p v-else class="mt-2 text-sm text-muted">{{ t('library.noDescription') }}</p>
              </section>

              <section v-if="entry.transmission">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.transmissionTitle') }}
                </h2>
                <p
                  class="mt-2 whitespace-pre-line rounded-lg border border-default bg-default/40 px-3 py-2 text-sm leading-6 text-toned">
                  {{ entry.transmission }}
                </p>
              </section>

              <section v-if="entry.stats.length">
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.stats') }}</h2>
                <dl class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  <div
                    v-for="stat in entry.stats"
                    :key="stat.key"
                    class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm">
                    <dt class="text-muted">{{ stat.label }}</dt>
                    <dd class="text-right font-medium tabular-nums text-highlighted">
                      {{ stat.value }}
                    </dd>
                  </div>
                </dl>
              </section>

              <section v-if="entry.resistances.length">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.resistance') }}
                </h2>
                <div class="mt-2 grid gap-2 sm:grid-cols-2">
                  <div
                    v-for="res in entry.resistances"
                    :key="res.typeKey"
                    class="rounded-lg border border-default px-3 py-2 text-sm">
                    <div class="font-medium text-highlighted">
                      {{ res.typeName }}
                      <span v-if="res.amount !== null" class="text-muted">· {{ res.amount }}</span>
                    </div>
                    <div class="mt-1 flex flex-wrap gap-1.5">
                      <span
                        v-for="aff in res.affectors"
                        :key="aff.elementKey"
                        class="rounded-full bg-default/70 px-2 py-0.5 text-xs text-muted">
                        {{ aff.elementName }} {{ aff.modifier > 0 ? '+' : '' }}{{ aff.modifier }}%
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </UCard>

          <UCard>
            <section class="space-y-3">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('library.scanProgress') }}
              </h2>
              <template v-if="session.signedIn">
                <div class="flex flex-wrap items-center gap-2">
                  <UInput
                    v-model.number="scanCount"
                    type="number"
                    min="0"
                    max="9999"
                    size="sm"
                    class="w-28" />
                  <button
                    type="button"
                    class="inline-flex h-8 items-center gap-1.5 rounded-full border border-default px-3 text-xs font-medium transition-colors"
                    :class="
                      unlocked
                        ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-500'
                        : 'bg-default/50 text-muted hover:text-default'
                    "
                    @click="unlocked = !unlocked">
                    <UIcon
                      :name="unlocked ? 'i-tabler-circle-check' : 'i-tabler-circle'"
                      class="size-4" />
                    {{ unlocked ? t('library.unlocked') : t('library.markUnlocked') }}
                  </button>
                  <UButton
                    size="sm"
                    color="primary"
                    variant="solid"
                    :loading="saving"
                    @click="saveProgress(false)">
                    {{ t('library.saveProgress') }}
                  </UButton>
                  <UButton
                    size="sm"
                    color="neutral"
                    variant="ghost"
                    :disabled="saving || !progressMap.has(entry.id)"
                    @click="saveProgress(true)">
                    {{ t('common.delete') }}
                  </UButton>
                </div>
                <p v-if="saveError" class="text-xs text-error">{{ saveError }}</p>
              </template>
              <p v-else class="text-sm text-muted">{{ t('library.progressGuestHint') }}</p>
            </section>
          </UCard>

          <UCard>
            <section class="space-y-3">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.dropsLabel') }}
                </h2>
                <UBadge color="neutral" variant="soft" size="sm">{{ entry.drops.length }}</UBadge>
              </div>
              <p v-if="!entry.drops.length" class="text-sm text-muted">
                {{ t('library.noData') }}
              </p>
              <template v-else>
                <p class="text-xs text-muted">{{ t('library.dropsHint') }}</p>
                <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <div
                    v-for="(drop, index) in entry.drops"
                    :key="`${drop.name}-${drop.rarityKey}-${drop.chance}-${index}`"
                    class="flex min-w-0 flex-col gap-2 rounded-xl border border-default bg-default/40 px-3 py-2.5 text-sm">
                    <div class="flex items-start justify-between gap-2">
                      <span class="min-w-0 break-words font-medium leading-5 text-highlighted">
                        {{ drop.source || drop.name }}
                      </span>
                      <span class="shrink-0 font-mono text-xs tabular-nums text-highlighted">
                        {{ fmtChance(drop.chance) }}
                      </span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <RarityBadge :rarity-key="drop.rarityKey" :rarity="drop.rarity" />
                      <span
                        v-if="drop.source && drop.name !== drop.source"
                        class="inline-flex max-w-full items-center gap-1 rounded-md bg-elevated/70 px-1.5 py-0.5 text-xs text-muted">
                        <span class="min-w-0 break-words text-toned">{{ drop.name }}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </template>
            </section>
          </UCard>
        </template>
      </LibraryDetailShell>
    </template>

    <template v-else>
      <div class="mb-2 flex shrink-0 flex-wrap items-center gap-1.5">
        <button
          v-for="item in categories"
          :key="item.key"
          type="button"
          class="flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors"
          :class="
            category === item.key
              ? 'border-primary/40 bg-primary/12 text-primary'
              : 'border-default bg-elevated/40 text-muted hover:text-default'
          "
          @click="category = item.key">
          <UIcon :name="CODEX_CATEGORY_ICONS[item.key]" class="size-3.5" />
          {{ t(item.labelKey) }}
        </button>
      </div>
      <div class="mb-2 flex shrink-0 flex-wrap items-center gap-2">
        <UInput
          v-model="q"
          icon="i-tabler-search"
          size="sm"
          class="w-56"
          :placeholder="t('library.searchCodex')" />
        <USelect
          v-if="(listQuery.data.value?.facets.factions.length ?? 0) > 1"
          v-model="faction"
          :items="factionOptions"
          size="sm"
          class="w-36" />
        <USelect
          v-if="(listQuery.data.value?.facets.groups.length ?? 0) > 1"
          v-model="group"
          :items="groupOptions"
          size="sm"
          class="w-36" />
        <span class="ml-auto text-[11px] text-muted">
          {{ t('common.total', { total: listQuery.data.value?.total ?? 0 }) }}
        </span>
      </div>
      <LoadingBlock v-if="listQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="listQuery.isError.value"
        :message="(listQuery.error.value as Error)?.message"
        @retry="listQuery.refetch()" />
      <EmptyState
        v-else-if="!listQuery.data.value?.items.length"
        icon="i-tabler-book-2"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid grid-cols-2 gap-2 xl:grid-cols-3">
          <button
            v-for="item in listQuery.data.value.items"
            :key="item.id"
            type="button"
            class="flex items-center gap-2.5 rounded-lg border border-default bg-elevated/35 px-2.5 py-2 text-left transition-colors hover:border-primary/35 hover:bg-elevated/70"
            @click="selectedId = item.id">
            <div
              class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
              <img
                v-if="item.imageUrl"
                :src="item.imageUrl"
                alt=""
                class="size-full object-contain"
                loading="lazy" />
              <UIcon v-else name="i-tabler-book-2" class="size-5 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-medium text-default">{{ item.name }}</div>
              <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                <span class="truncate">{{ item.groupName }}</span>
                <UBadge
                  v-if="progressMap.get(item.id)?.unlocked"
                  size="sm"
                  color="success"
                  variant="subtle">
                  {{ t('library.unlocked') }}
                </UBadge>
                <UBadge
                  v-else-if="progressMap.get(item.id)?.scannedCount"
                  size="sm"
                  color="neutral"
                  variant="subtle">
                  {{ progressMap.get(item.id)?.scannedCount }}
                </UBadge>
              </div>
            </div>
          </button>
        </div>
        <PaginationBar
          :page="listQuery.data.value.page"
          :total-pages="listQuery.data.value.totalPages"
          :total="listQuery.data.value.total"
          @update:page="page = $event" />
      </div>
    </template>
  </div>
</template>
