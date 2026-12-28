<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchItemDetail, fetchItems } from '@/api/database'
import { usePreferencesStore } from '@/stores/preferences'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import { useLibraryDetailBack } from '@/composables/useLibraryDetailBack'
import RarityBadge from '@/components/RarityBadge.vue'
import DamageTypeIcon from '@/components/DamageTypeIcon.vue'

const { t } = useI18n()
const preferences = usePreferencesStore()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const q = ref('')
const appliedQ = ref('')
const category = ref('__all__')
const page = ref(1)
const route = useRoute()
const selectedId = ref<string | null>(
  typeof route.query.entry === 'string' ? route.query.entry : null,
)
const closeDetail = useLibraryDetailBack(() => {
  selectedId.value = null
})
let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
    page.value = 1
  }, 300)
})
watch(category, () => {
  page.value = 1
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'library-items',
    preferences.realm,
    lang.value,
    appliedQ.value,
    category.value,
    page.value,
  ]),
  queryFn: () =>
    fetchItems(lang.value, {
      q: appliedQ.value || undefined,
      category: category.value === '__all__' ? undefined : category.value,
      page: page.value,
    }),
})
const detailQuery = useQuery({
  queryKey: computed(() => [
    'library-item-detail',
    preferences.realm,
    lang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchItemDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const categories = computed(() => [
  {
    value: '__all__',
    label: `${t('library.categoryAll')} (${listQuery.data.value?.total ?? 0})`,
  },
  ...(listQuery.data.value?.categories ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])
const item = computed(() => detailQuery.data.value?.item ?? null)

function fmtChance(value: number): string {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return `${number.toFixed(2)}%`
}

function formatBuildTime(seconds: number | null): string {
  if (!seconds || seconds <= 0) return '—'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    const rest = hours % 24
    return `${days}${t('planning.days')} ${rest}${t('planning.hours')}`
  }
  if (hours > 0) return `${hours}${t('planning.hours')} ${minutes}${t('planning.minutes')}`
  return `${minutes}${t('planning.minutes')}`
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
        <template v-else-if="item">
          <UCard>
            <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div
                class="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-default/60 sm:size-32">
                <img
                  v-if="item.imageUrl"
                  :src="item.imageUrl"
                  :alt="item.name"
                  class="size-full object-contain" />
                <UIcon v-else name="i-tabler-package" class="size-10 text-muted" />
              </div>
              <div class="min-w-0 flex-1 space-y-3">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                      {{ item.name }}
                    </h1>
                    <UBadge color="primary" variant="soft" size="sm">
                      {{ item.typeName || item.categoryName }}
                    </UBadge>
                    <UBadge v-if="item.isPrime" color="warning" variant="soft" size="sm">
                      {{ t('library.prime') }}
                    </UBadge>
                    <UBadge :color="item.tradable ? 'success' : 'neutral'" variant="soft" size="sm">
                      {{ item.tradable ? t('library.tradable') : t('library.untradable') }}
                    </UBadge>
                  </div>
                  <p class="mt-1 text-sm text-muted">
                    {{ t('library.nameEn') }}: {{ item.nameEn || '—' }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge
                    v-if="item.masteryReq !== null && item.masteryReq > 0"
                    color="info"
                    variant="soft"
                    size="sm">
                    {{ t('library.mastery') }}: {{ item.masteryReq }}
                  </UBadge>
                  <UBadge v-if="item.masteryXp" color="primary" variant="soft" size="sm">
                    {{ item.masteryXp.toLocaleString() }} XP
                  </UBadge>
                  <UBadge v-if="item.releaseDate" color="neutral" variant="soft" size="sm">
                    {{ item.releaseDate }}
                  </UBadge>
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t('library.dropCount', { count: item.drops.length }) }}
                  </UBadge>
                  <UButton
                    v-if="item.hasRecipe"
                    to="/planning?tab=crafting"
                    variant="soft"
                    color="primary"
                    size="sm"
                    icon="i-tabler-hammer">
                    {{ t('library.addCraftingEntry') }}
                  </UButton>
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
                  v-if="item.description"
                  class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
                  {{ item.description }}
                </p>
                <p v-else class="mt-2 text-sm text-muted">{{ t('library.noDescription') }}</p>
              </section>

              <section v-if="item.stats.length">
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.stats') }}</h2>
                <dl class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  <div
                    v-for="stat in item.stats"
                    :key="stat.key"
                    class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm">
                    <dt class="text-muted">{{ stat.label }}</dt>
                    <dd class="text-right font-medium tabular-nums text-highlighted">
                      {{ stat.value }}
                    </dd>
                  </div>
                </dl>
              </section>

              <section v-if="item.damage.length">
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.damage') }}</h2>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <span
                    v-for="entry in item.damage"
                    :key="entry.key"
                    class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1 text-xs">
                    <DamageTypeIcon :damage-key="entry.key" :label="entry.label" />
                    <span class="text-toned">{{ entry.label }}</span>
                    <span class="font-mono font-medium tabular-nums text-highlighted">
                      {{ entry.value }}
                    </span>
                  </span>
                </div>
              </section>

              <section v-if="item.passive">
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.passive') }}</h2>
                <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
                  {{ item.passive }}
                </p>
              </section>

              <section v-if="item.abilities.length">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.abilities') }}
                </h2>
                <div class="mt-2 grid gap-2 sm:grid-cols-2">
                  <article
                    v-for="ability in item.abilities"
                    :key="ability.name"
                    class="rounded-lg border border-default p-3">
                    <h3 class="text-sm font-medium text-highlighted">{{ ability.name }}</h3>
                    <p class="mt-1 whitespace-pre-line text-sm leading-6 text-muted">
                      {{ ability.description }}
                    </p>
                  </article>
                </div>
              </section>

              <section v-if="item.effects.length">
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.effects') }}</h2>
                <p v-if="item.effects.length > 1" class="mt-1 text-xs text-muted">
                  {{ t('library.effectsHint') }}
                </p>
                <ul class="mt-2 space-y-2">
                  <li
                    v-for="effect in item.effects"
                    :key="`${effect.rank}-${effect.text}`"
                    class="flex items-start gap-2 rounded-lg border border-default px-3 py-2 text-sm">
                    <UBadge
                      v-if="item.effects.length > 1"
                      color="neutral"
                      variant="soft"
                      size="sm"
                      class="shrink-0">
                      {{ t('library.rankBadge', { rank: effect.rank }) }}
                    </UBadge>
                    <span class="whitespace-pre-line text-toned">{{ effect.text }}</span>
                  </li>
                </ul>
              </section>
            </div>
          </UCard>

          <UCard v-if="item.recipe">
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.recipe') }}</h2>
                <div class="flex flex-wrap items-center gap-1.5 text-xs">
                  <span
                    v-if="item.recipe.credits !== null"
                    class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1">
                    <UIcon name="i-tabler-coin" class="size-4 shrink-0 text-amber-400" />
                    <span class="text-muted">{{ t('planning.creditsCost') }}</span>
                    <span class="font-mono font-medium text-highlighted">
                      {{ item.recipe.credits.toLocaleString() }}
                    </span>
                  </span>
                  <span
                    v-if="item.recipe.buildTime !== null"
                    class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1">
                    <UIcon name="i-tabler-clock" class="size-4 shrink-0 text-primary" />
                    <span class="text-muted">{{ t('library.buildTime') }}</span>
                    <span class="font-mono font-medium text-highlighted">
                      {{ formatBuildTime(item.recipe.buildTime) }}
                    </span>
                  </span>
                </div>
              </div>
              <div v-if="item.recipe.items.length" class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <div
                  v-for="component in item.recipe.items"
                  :key="component.uniqueName"
                  class="flex min-w-0 items-center gap-2.5 rounded-xl border border-default bg-default/40 px-3 py-2 text-sm">
                  <div
                    class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
                    <img
                      v-if="component.iconUrl"
                      :src="component.iconUrl"
                      :alt="component.name"
                      class="size-full object-contain" />
                    <UIcon v-else name="i-tabler-package" class="size-4 text-muted" />
                  </div>
                  <span class="min-w-0 flex-1 break-words text-toned">{{ component.name }}</span>
                  <span
                    class="shrink-0 rounded-md bg-elevated px-1.5 py-0.5 font-mono text-xs tabular-nums text-highlighted">
                    ×{{ component.count }}
                  </span>
                </div>
              </div>
              <p v-else class="text-sm text-muted">{{ t('library.noData') }}</p>
            </div>
          </UCard>

          <UCard>
            <section class="space-y-3">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.dropsLabel') }}
                </h2>
                <UBadge color="neutral" variant="soft" size="sm">{{ item.drops.length }}</UBadge>
              </div>
              <p v-if="!item.drops.length" class="text-sm text-muted">
                {{ t('library.noData') }}
              </p>
              <template v-else>
                <p class="text-xs text-muted">{{ t('library.dropsHint') }}</p>
                <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <div
                    v-for="(drop, index) in item.drops"
                    :key="`${drop.place}-${drop.rarityKey}-${drop.chance}-${index}`"
                    class="flex min-w-0 flex-col gap-2 rounded-xl border border-default bg-default/40 px-3 py-2.5 text-sm">
                    <div class="flex items-start justify-between gap-2">
                      <span class="min-w-0 break-words font-medium leading-5 text-highlighted">
                        {{ drop.place }}
                      </span>
                      <span class="shrink-0 font-mono text-xs tabular-nums text-highlighted">
                        {{ fmtChance(drop.chance) }}
                      </span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <RarityBadge :rarity-key="drop.rarityKey" :rarity="drop.rarity" />
                      <span
                        v-if="drop.source"
                        class="inline-flex max-w-full items-center gap-1 rounded-md bg-elevated/70 px-1.5 py-0.5 text-xs text-muted">
                        <span class="shrink-0">{{ t('library.source') }}:</span>
                        <span class="min-w-0 break-words text-toned">{{ drop.source }}</span>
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
      <div class="mb-2 flex shrink-0 items-center gap-2">
        <UInput
          v-model="q"
          icon="i-tabler-search"
          size="sm"
          class="w-64"
          :placeholder="t('library.searchItems')" />
        <USelect v-model="category" :items="categories" size="sm" class="w-48" />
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
        icon="i-tabler-box"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid grid-cols-3 gap-2 xl:grid-cols-4 2xl:grid-cols-5">
          <button
            v-for="entry in listQuery.data.value.items"
            :key="entry.id"
            type="button"
            class="flex items-center gap-2.5 rounded-lg border border-default bg-elevated/35 px-2.5 py-2 text-left transition-colors hover:border-primary/35 hover:bg-elevated/70"
            @click="selectedId = entry.id">
            <div
              class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
              <img
                v-if="entry.imageUrl"
                :src="entry.imageUrl"
                alt=""
                class="size-full object-contain"
                loading="lazy" />
              <UIcon v-else name="i-tabler-box" class="size-5 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-medium text-default">{{ entry.name }}</div>
              <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                <span class="truncate">{{ entry.categoryName || entry.typeName }}</span>
                <UBadge v-if="entry.isPrime" size="sm" color="warning" variant="subtle">
                  Prime
                </UBadge>
                <UBadge v-if="entry.hasRecipe" size="sm" color="info" variant="subtle">
                  {{ t('library.hasRecipe') }}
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
