<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchModDetail, fetchMods } from '@/api/database'
import { usePreferencesStore } from '@/stores/preferences'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import { useLibraryDetailBack } from '@/composables/useLibraryDetailBack'
import RarityBadge from '@/components/RarityBadge.vue'
import ModCard from '@/components/ModCard.vue'

const { t } = useI18n()
const preferences = usePreferencesStore()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const q = ref('')
const appliedQ = ref('')
const type = ref('__all__')
const polarity = ref('__all__')
const rarity = ref('__all__')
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
watch([type, polarity, rarity], () => {
  page.value = 1
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'library-mods',
    preferences.realm,
    lang.value,
    appliedQ.value,
    type.value,
    polarity.value,
    rarity.value,
    page.value,
  ]),
  queryFn: () =>
    fetchMods(lang.value, {
      q: appliedQ.value || undefined,
      type: type.value === '__all__' ? undefined : type.value,
      polarity: polarity.value === '__all__' ? undefined : polarity.value,
      rarity: rarity.value === '__all__' ? undefined : rarity.value,
      page: page.value,
    }),
})
const detailQuery = useQuery({
  queryKey: computed(() => ['library-mod-detail', preferences.realm, lang.value, selectedId.value]),
  queryFn: () => fetchModDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const mod = computed(() => detailQuery.data.value?.mod ?? null)
const highlightEffect = computed(() => {
  const effects = mod.value?.effects ?? []
  return effects.at(-1)?.text ?? mod.value?.description ?? null
})

function options(entries: Array<{ key: string; name: string; count: number }>) {
  return [
    { value: '__all__', label: t('library.typeAll') },
    ...entries.map((entry) => ({ value: entry.key, label: `${entry.name} (${entry.count})` })),
  ]
}
const typeOptions = computed(() => options(listQuery.data.value?.facets.types ?? []))
const polarityOptions = computed(() => [
  { value: '__all__', label: t('library.polarityAll') },
  ...(listQuery.data.value?.facets.polarities ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])
const rarityOptions = computed(() => [
  { value: '__all__', label: t('library.rarityAll') },
  ...(listQuery.data.value?.facets.rarities ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])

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
        <template v-else-if="mod">
          <UCard>
            <div class="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div class="flex justify-center sm:justify-start">
                <ModCard :mod="mod" size="lg" :effect-text="highlightEffect" />
              </div>
              <div class="min-w-0 flex-1 space-y-3">
                <div class="flex flex-wrap items-center gap-2">
                  <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                    {{ mod.name }}
                  </h1>
                  <UBadge color="primary" variant="soft" size="sm">{{ mod.typeName }}</UBadge>
                  <UBadge v-if="mod.rarity" color="warning" variant="soft" size="sm">
                    {{ mod.rarity }}
                  </UBadge>
                  <UBadge v-if="mod.isAugment" color="info" variant="soft" size="sm">
                    {{ t('library.augment') }}
                  </UBadge>
                  <UBadge :color="mod.tradable ? 'success' : 'neutral'" variant="soft" size="sm">
                    {{ mod.tradable ? t('library.tradable') : t('library.untradable') }}
                  </UBadge>
                </div>
                <p class="text-sm text-muted">{{ t('library.nameEn') }}: {{ mod.nameEn || '—' }}</p>
                <section>
                  <h2 class="text-sm font-semibold text-highlighted">{{ t('library.stats') }}</h2>
                  <dl class="mt-2 grid gap-1.5 sm:grid-cols-2">
                    <div
                      class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm">
                      <dt class="text-muted">{{ t('library.drain') }}</dt>
                      <dd class="text-right font-medium tabular-nums text-highlighted">
                        {{ mod.baseDrain ?? t('library.none') }}
                      </dd>
                    </div>
                    <div
                      class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm">
                      <dt class="text-muted">{{ t('library.fusionLimit') }}</dt>
                      <dd class="text-right font-medium tabular-nums text-highlighted">
                        {{ mod.fusionLimit ?? t('library.none') }}
                      </dd>
                    </div>
                    <div
                      class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm">
                      <dt class="text-muted">{{ t('library.polarity') }}</dt>
                      <dd class="text-right font-medium text-highlighted">
                        {{ mod.polarityName ?? t('library.none') }}
                      </dd>
                    </div>
                    <div
                      class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm">
                      <dt class="text-muted">{{ t('library.compat') }}</dt>
                      <dd class="text-right font-medium text-highlighted">
                        {{ mod.compatName ?? t('library.none') }}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
          </UCard>

          <UCard>
            <div class="space-y-6">
              <section v-if="mod.description">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.description') }}
                </h2>
                <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
                  {{ mod.description }}
                </p>
              </section>

              <section>
                <h2 class="text-sm font-semibold text-highlighted">{{ t('library.effects') }}</h2>
                <template v-if="mod.effects.length">
                  <p v-if="mod.effects.length > 1" class="mt-1 text-xs text-muted">
                    {{ t('library.effectsHint') }}
                  </p>
                  <ul class="mt-2 space-y-2">
                    <li
                      v-for="effect in mod.effects"
                      :key="`${effect.rank}-${effect.text}`"
                      class="flex items-start gap-2 rounded-lg border border-default px-3 py-2 text-sm">
                      <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                        {{ t('library.rankBadge', { rank: effect.rank }) }}
                      </UBadge>
                      <span class="whitespace-pre-line text-toned">{{ effect.text }}</span>
                    </li>
                  </ul>
                </template>
                <p v-else class="mt-2 text-sm text-muted">{{ t('library.noEffects') }}</p>
              </section>
            </div>
          </UCard>

          <UCard>
            <section class="space-y-3">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.dropsLabel') }}
                </h2>
                <UBadge color="neutral" variant="soft" size="sm">{{ mod.drops.length }}</UBadge>
              </div>
              <p v-if="!mod.drops.length" class="text-sm text-muted">{{ t('library.noData') }}</p>
              <template v-else>
                <p class="text-xs text-muted">{{ t('library.dropsHint') }}</p>
                <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <div
                    v-for="(drop, index) in mod.drops"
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
      <div class="mb-2 flex shrink-0 flex-wrap items-center gap-2">
        <UInput
          v-model="q"
          icon="i-tabler-search"
          size="sm"
          class="w-56"
          :placeholder="t('library.searchMods')" />
        <USelect v-model="type" :items="typeOptions" size="sm" class="w-36" />
        <USelect v-model="polarity" :items="polarityOptions" size="sm" class="w-32" />
        <USelect v-model="rarity" :items="rarityOptions" size="sm" class="w-32" />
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
        icon="i-tabler-cards"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid grid-cols-2 gap-2 xl:grid-cols-3">
          <button
            v-for="entry in listQuery.data.value.items"
            :key="entry.id"
            type="button"
            class="flex items-start gap-3 rounded-xl border border-default bg-elevated/25 p-3 text-left transition-colors hover:border-primary/40 hover:bg-elevated/60"
            @click="selectedId = entry.id">
            <ModCard :mod="entry" size="sm" />
            <div class="min-w-0 flex-1">
              <div class="line-clamp-2 text-[13px] font-medium text-default">{{ entry.name }}</div>
              <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                <span class="truncate">{{ entry.typeName }}</span>
                <UBadge v-if="entry.rarity" size="sm" color="neutral" variant="subtle">
                  {{ entry.rarity }}
                </UBadge>
                <UBadge v-if="entry.isAugment" size="sm" color="info" variant="subtle">
                  {{ t('library.augment') }}
                </UBadge>
              </div>
              <div
                v-if="entry.baseDrain !== null || entry.polarityName"
                class="mt-1 text-[11px] text-muted">
                <span v-if="entry.baseDrain !== null">{{ entry.baseDrain }}</span>
                <span v-if="entry.polarityName">· {{ entry.polarityName }}</span>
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
