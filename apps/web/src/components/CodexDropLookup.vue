<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchDrops, type DropGroup, type DropsListKind } from '@/api/database'
import { toWorldStateLang } from '@/api/worldstate'
import DatabasePagination from '@/components/DatabasePagination.vue'
import {
  DROP_GROUP_PREVIEW_LIMIT,
  dropRarityColor,
  entityLinkTarget,
  formatDropChance,
  normalizeOptionalQuery,
  parsePageQuery,
} from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  kind: DropsListKind
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

const queryText = computed(() => normalizeOptionalQuery(route.query.dropQ) ?? '')
const page = computed(() => parsePageQuery(route.query.dropPage, 1))

function updateQuery(patch: Record<string, string | undefined>) {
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

function setPage(next: number) {
  updateQuery({ dropPage: next > 1 ? String(next) : undefined })
}

const searchInput = ref(queryText.value)
let searchTimer: number | undefined

watch(queryText, (value) => {
  if (value !== searchInput.value.trim()) searchInput.value = value
})

watch(searchInput, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    const next = value.trim()
    if (next !== queryText.value) {
      updateQuery({ dropQ: next || undefined, dropPage: undefined })
    }
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const { data, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => [
    'database',
    'drops',
    props.kind,
    preferences.realm,
    apiLang.value,
    queryText.value,
    page.value,
  ]),
  queryFn: () =>
    fetchDrops(apiLang.value, {
      q: queryText.value || undefined,
      kind: props.kind,
      page: page.value,
    }),
  staleTime: 5 * 60_000,
  retry: 1,
})

watch(
  () => data.value,
  (value) => {
    if (value && page.value > value.totalPages) {
      updateQuery({
        dropPage: value.totalPages > 1 ? String(value.totalPages) : undefined,
      })
    }
  },
)

const isMod = computed(() => props.kind === 'mod')

const suggestions = computed(() =>
  isMod.value
    ? [
        t('database.drops.modSuggestions.serration'),
        t('database.drops.modSuggestions.splitChamber'),
        t('database.drops.modSuggestions.pressurePoint'),
        t('database.drops.modSuggestions.continuity'),
      ]
    : [
        t('database.drops.suggestions.forma'),
        t('database.drops.suggestions.polymer'),
        t('database.drops.suggestions.ashChassis'),
        t('database.drops.suggestions.cetus'),
        t('database.drops.suggestions.kuva'),
      ],
)

function chooseSuggestion(value: string) {
  if (searchTimer !== undefined) {
    window.clearTimeout(searchTimer)
    searchTimer = undefined
  }
  searchInput.value = value
  if (value !== queryText.value) {
    updateQuery({ dropQ: value, dropPage: undefined })
  }
}

const expandedGroups = ref<Record<string, boolean>>({})

watch([queryText, page], () => {
  expandedGroups.value = {}
})

function isExpanded(place: string): boolean {
  return expandedGroups.value[place] === true
}

function toggleGroup(place: string) {
  expandedGroups.value = {
    ...expandedGroups.value,
    [place]: !expandedGroups.value[place],
  }
}

function visibleDrops(group: DropGroup) {
  return isExpanded(group.place)
    ? group.drops
    : group.drops.slice(0, DROP_GROUP_PREVIEW_LIMIT)
}
</script>

<template>
  <div class="space-y-4" data-testid="codex-drop-lookup">
    <UCard>
      <div class="w-full sm:max-w-xl">
        <label for="drops-search" class="mb-1 block text-xs font-medium text-muted">
          {{ t('database.drops.searchLabel') }}
        </label>
        <UInput
          id="drops-search"
          v-model="searchInput"
          type="search"
          size="md"
          class="w-full"
          maxlength="100"
          :placeholder="
            isMod
              ? t('database.drops.modSearchPlaceholder')
              : t('database.drops.searchPlaceholder')
          "
          :aria-label="t('database.drops.searchLabel')"
          data-testid="drops-search"
        />
        <p class="mt-1 text-xs text-muted">
          {{ isMod ? t('database.drops.modSearchHint') : t('database.drops.searchHint') }}
        </p>
      </div>
    </UCard>

    <UCard v-if="isPending && !data">
      <div class="space-y-4" data-testid="drops-loading">
        <p class="text-sm text-muted">{{ t('database.drops.loading') }}</p>
        <div v-for="index in 3" :key="index" class="h-28 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('database.drops.loadFailedTitle')"
          :description="t('database.drops.loadFailedDescription')"
          data-testid="drops-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <UCard v-if="!queryText" data-testid="drops-intro">
        <div class="space-y-4">
          <div>
            <h2 class="text-base font-semibold text-highlighted">
              {{ t('database.drops.introTitle') }}
            </h2>
            <p class="mt-1 max-w-2xl text-sm leading-6 text-muted">
              {{
                isMod
                  ? t('database.drops.modIntroDescription')
                  : t('database.drops.introDescription')
              }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <UBadge color="primary" variant="soft" size="sm" data-testid="drops-summary-groups">
              {{ t('database.drops.totalGroups', { groups: data.totalGroups }) }}
            </UBadge>
            <UBadge color="neutral" variant="soft" size="sm" data-testid="drops-summary-rows">
              {{ t('database.drops.totalRows', { rows: data.totalRows }) }}
            </UBadge>
          </div>
          <div>
            <p class="mb-2 text-xs font-medium text-muted">
              {{ t('database.drops.introExamples') }}
            </p>
            <div class="flex flex-wrap gap-1.5">
              <UButton
                v-for="suggestion in suggestions"
                :key="suggestion"
                variant="outline"
                color="neutral"
                size="sm"
                data-testid="drops-suggestion"
                @click="chooseSuggestion(suggestion)"
              >
                {{ suggestion }}
              </UButton>
            </div>
          </div>
        </div>
      </UCard>

      <template v-else>
        <UCard v-if="data.totalGroups === 0">
          <div
            class="rounded-xl border border-dashed border-default p-6 text-center"
            data-testid="drops-empty"
          >
            <p class="font-medium text-highlighted">{{ t('database.drops.emptyTitle') }}</p>
            <p class="mt-1 text-sm text-muted">{{ t('database.drops.emptyDescription') }}</p>
          </div>
        </UCard>

        <template v-else>
          <UCard>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
              <span class="font-medium text-highlighted" data-testid="drops-total">
                {{ t('database.drops.totalGroups', { groups: data.totalGroups }) }}
              </span>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('database.drops.totalRows', { rows: data.totalRows }) }}
              </UBadge>
            </div>
          </UCard>

          <div class="space-y-3">
            <UCard v-for="group in data.groups" :key="group.place" data-testid="drop-group">
              <template #header>
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <h2 class="min-w-0 break-words text-base font-semibold text-highlighted">
                    {{ group.place }}
                  </h2>
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                    {{ t('database.drops.groupCount', { count: group.dropCount }) }}
                  </UBadge>
                </div>
              </template>

              <ul class="divide-y divide-default/60">
                <li
                  v-for="(row, index) in visibleDrops(group)"
                  :key="`${row.item}-${row.rarityKey}-${row.chance}-${row.entity?.id ?? ''}-${index}`"
                  class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm first:pt-0 last:pb-0"
                  data-testid="drop-row"
                >
                  <span class="min-w-0 flex-1">
                    <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <RouterLink
                        v-if="row.entity"
                        :to="entityLinkTarget(row.entity)"
                        class="break-words font-medium text-highlighted underline-offset-2 hover:text-primary hover:underline"
                        :title="t('database.drops.viewEntity')"
                        data-testid="drop-entity-link"
                      >
                        {{ row.item }}
                      </RouterLink>
                      <span v-else class="break-words font-medium text-highlighted">
                        {{ row.item }}
                      </span>
                      <UBadge v-if="row.entity" color="primary" variant="soft" size="sm">
                        {{ t(`database.entityKinds.${row.entity.kind}`) }}
                      </UBadge>
                    </span>
                    <span
                      v-if="row.itemNameEn && row.itemNameEn !== row.item"
                      class="mt-0.5 block text-xs text-muted"
                    >
                      {{ row.itemNameEn }}
                    </span>
                  </span>
                  <span class="flex shrink-0 items-center gap-2">
                    <UBadge :color="dropRarityColor(row.rarityKey)" variant="soft" size="sm">
                      {{ row.rarity }}
                    </UBadge>
                    <span class="w-14 text-right font-mono text-xs tabular-nums text-highlighted">
                      {{ formatDropChance(row.chance) }}
                    </span>
                  </span>
                </li>
              </ul>

              <div v-if="group.drops.length > DROP_GROUP_PREVIEW_LIMIT" class="mt-3">
                <UButton
                  variant="ghost"
                  color="neutral"
                  size="sm"
                  :aria-expanded="isExpanded(group.place)"
                  data-testid="drop-group-toggle"
                  @click="toggleGroup(group.place)"
                >
                  {{
                    isExpanded(group.place)
                      ? t('database.drops.showLess')
                      : t('database.drops.showAll', { count: group.drops.length })
                  }}
                </UButton>
              </div>
            </UCard>
          </div>

          <DatabasePagination
            :page="page"
            :total-pages="data.totalPages"
            @update:page="setPage"
          />
        </template>
      </template>
    </template>
  </div>
</template>
