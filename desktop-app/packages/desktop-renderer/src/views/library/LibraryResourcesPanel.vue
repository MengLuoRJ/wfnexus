<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchResourceDetail, fetchResources } from '@/api/database'
import { usePreferencesStore } from '@/stores/preferences'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import { useLibraryDetailBack } from '@/composables/useLibraryDetailBack'
import RarityBadge from '@/components/RarityBadge.vue'

const { t } = useI18n()
const preferences = usePreferencesStore()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const q = ref('')
const appliedQ = ref('')
const type = ref('__all__')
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
watch(type, () => {
  page.value = 1
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'library-resources',
    preferences.realm,
    lang.value,
    appliedQ.value,
    type.value,
    page.value,
  ]),
  queryFn: () =>
    fetchResources(lang.value, {
      q: appliedQ.value || undefined,
      type: type.value === '__all__' ? undefined : type.value,
      page: page.value,
    }),
})
const detailQuery = useQuery({
  queryKey: computed(() => [
    'library-resource-detail',
    preferences.realm,
    lang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchResourceDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const resource = computed(() => detailQuery.data.value?.resource ?? null)
const typeOptions = computed(() => [
  { value: '__all__', label: t('library.typeAll') },
  ...(listQuery.data.value?.types ?? []).map((entry) => ({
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
        <template v-else-if="resource">
          <UCard>
            <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div
                class="flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-default/60 sm:size-32">
                <img
                  v-if="resource.imageUrl"
                  :src="resource.imageUrl"
                  :alt="resource.name"
                  class="size-full object-contain" />
                <UIcon v-else name="i-tabler-packages" class="size-10 text-muted" />
              </div>
              <div class="min-w-0 flex-1 space-y-3">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                      {{ resource.name }}
                    </h1>
                    <UBadge color="primary" variant="soft" size="sm">
                      {{ resource.typeName }}
                    </UBadge>
                    <UBadge
                      :color="resource.tradable ? 'success' : 'neutral'"
                      variant="soft"
                      size="sm">
                      {{ resource.tradable ? t('library.tradable') : t('library.untradable') }}
                    </UBadge>
                  </div>
                  <p class="mt-1 text-sm text-muted">
                    {{ t('library.nameEn') }}: {{ resource.nameEn || '—' }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t('library.dropCount', { count: resource.drops.length }) }}
                  </UBadge>
                </div>
              </div>
            </div>
          </UCard>

          <UCard>
            <section>
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('library.description') }}
              </h2>
              <p
                v-if="resource.description"
                class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
                {{ resource.description }}
              </p>
              <p v-else class="mt-2 text-sm text-muted">{{ t('library.noDescription') }}</p>
            </section>
          </UCard>

          <UCard>
            <section class="space-y-3">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-sm font-semibold text-highlighted">
                  {{ t('library.dropsLabel') }}
                </h2>
                <UBadge color="neutral" variant="soft" size="sm">
                  {{ resource.drops.length }}
                </UBadge>
              </div>
              <p v-if="!resource.drops.length" class="text-sm text-muted">
                {{ t('library.noData') }}
              </p>
              <template v-else>
                <p class="text-xs text-muted">{{ t('library.dropsHint') }}</p>
                <div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <div
                    v-for="(drop, index) in resource.drops"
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
          :placeholder="t('library.searchResources')" />
        <USelect v-model="type" :items="typeOptions" size="sm" class="w-44" />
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
        icon="i-tabler-packages"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid grid-cols-2 gap-2 xl:grid-cols-3">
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
              <UIcon v-else name="i-tabler-packages" class="size-5 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-medium text-default">{{ entry.name }}</div>
              <div class="mt-0.5 truncate text-[11px] text-muted">
                {{ entry.typeName }} · {{ t('library.dropCount', { count: entry.dropCount }) }}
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
