<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchDrops } from '@/api/database'
import { usePreferencesStore } from '@/stores/preferences'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import { rarityIconUrl } from '@/lib/relics'

const { t } = useI18n()
const preferences = usePreferencesStore()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const route = useRoute()
const initialQuery = typeof route.query.q === 'string' ? route.query.q : ''
const q = ref(initialQuery)
const appliedQ = ref(initialQuery.trim())
const kind = ref<'all' | 'item-resource' | 'mod'>('all')
const page = ref(1)
let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
    page.value = 1
  }, 300)
})
watch(kind, () => {
  page.value = 1
})

const query = useQuery({
  queryKey: computed(() => [
    'library-drops',
    preferences.realm,
    lang.value,
    appliedQ.value,
    kind.value,
    page.value,
  ]),
  queryFn: () =>
    fetchDrops(lang.value, {
      q: appliedQ.value || undefined,
      kind: kind.value === 'all' ? undefined : kind.value,
      page: page.value,
    }),
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="mb-2 flex shrink-0 items-center gap-2">
      <UInput
        v-model="q"
        icon="i-tabler-search"
        size="sm"
        class="w-72"
        :placeholder="t('library.searchDrops')" />
      <div class="flex items-center gap-1">
        <button
          v-for="option in [
            { value: 'all', label: 'library.kindAll' },
            { value: 'item-resource', label: 'library.kindItemResource' },
            { value: 'mod', label: 'library.kindMod' },
          ]"
          :key="option.value"
          type="button"
          class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
          :class="
            kind === option.value
              ? 'bg-primary/15 text-primary'
              : 'bg-elevated/50 text-muted hover:text-default'
          "
          @click="kind = option.value as 'all' | 'item-resource' | 'mod'">
          {{ t(option.label) }}
        </button>
      </div>
      <span class="ml-auto text-[11px] text-muted">
        {{ t('common.total', { total: query.data.value?.totalRows ?? 0 }) }} ·
        {{ query.data.value?.totalGroups ?? 0 }} locations
      </span>
    </div>
    <LoadingBlock v-if="query.isPending.value" :label="t('common.loading')" />
    <ErrorBlock
      v-else-if="query.isError.value"
      :message="(query.error.value as Error)?.message"
      @retry="query.refetch()" />
    <EmptyState
      v-else-if="!query.data.value?.groups.length"
      icon="i-tabler-map-pin"
      :title="t('common.empty')" />
    <div v-else class="wf-scroll min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
      <div
        v-for="group in query.data.value.groups"
        :key="group.place"
        class="rounded-xl border border-default bg-elevated/35 p-3">
        <div class="mb-2 flex items-center justify-between gap-2">
          <div class="min-w-0 break-words text-sm font-semibold text-default">
            {{ group.place }}
          </div>
          <UBadge size="sm" color="neutral" variant="subtle">{{ group.dropCount }}</UBadge>
        </div>
        <div class="grid grid-cols-2 gap-x-4 gap-y-1">
          <div
            v-for="(drop, index) in group.drops"
            :key="`${drop.item}-${index}`"
            class="flex items-center justify-between gap-2 border-b border-default/40 py-1 text-[11px] last:border-b-0">
            <span class="flex min-w-0 items-center gap-1.5">
              <img
                v-if="rarityIconUrl(drop.rarityKey)"
                :src="rarityIconUrl(drop.rarityKey) ?? undefined"
                alt=""
                class="size-4 shrink-0 object-contain" />
              <span class="min-w-0 truncate text-default">{{ drop.item }}</span>
            </span>
            <span class="shrink-0 text-right text-muted">
              {{ drop.rarity }} · {{ Number(drop.chance).toFixed(2) }}%
            </span>
          </div>
        </div>
      </div>
      <PaginationBar
        :page="query.data.value.page"
        :total-pages="query.data.value.totalPages"
        :total="query.data.value.totalRows"
        @update:page="page = $event" />
    </div>
  </div>
</template>
