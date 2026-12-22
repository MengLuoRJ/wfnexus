<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  createCraftingGoal,
  craftingTargetQueryKey,
  fetchCraftingTarget,
} from '@/api/crafting'
import { fetchItemDetail, fetchItems } from '@/api/database'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import DatabaseTabs from '@/components/DatabaseTabs.vue'
import EntityDrops from '@/components/EntityDrops.vue'
import EntityCommunityPanel from '@/components/EntityCommunityPanel.vue'
import { isSimulatableItem } from '@/lib/community'
import { useGuestCrafting } from '@/composables/useGuestCrafting'
import { useServerCrafting } from '@/composables/useServerCrafting'
import {
  addGuestCraftingGoal,
  canAddCraftingGoal,
  guestGoalInputFromTarget,
  MAX_ACTIVE_CRAFTING_GOALS,
} from '@/lib/crafting'
import {
  isItemCategory,
  normalizeOptionalQuery,
  parsePageQuery,
  totalFacetCount,
} from '@/lib/database'
import { canOpenRivenCalculator } from '@/lib/riven'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)
const guestCrafting = useGuestCrafting()
const { data: serverCrafting } = useServerCrafting(userId, apiLang)

useHead({ title: computed(() => t('meta.itemsTitle')) })

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')

const selectedCategory = computed(() => {
  const value = route.query.category
  return isItemCategory(value) ? value : null
})

const page = computed(() => parsePageQuery(route.query.page, 1))

const selectedId = computed(() => normalizeOptionalQuery(route.query.item))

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

function setCategory(category: string) {
  updateQuery({
    category: category === 'all' ? undefined : category,
    page: undefined,
    item: undefined,
  })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined, item: undefined })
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
      updateQuery({ q: next || undefined, page: undefined, item: undefined })
    }
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const { data, isPending, isError, refetch } = useQuery({
  queryKey: computed(() => [
    'database',
    'items',
    'global',
    apiLang.value,
    queryText.value,
    selectedCategory.value,
    page.value,
  ]),
  queryFn: () =>
    fetchItems(apiLang.value, {
      q: queryText.value || undefined,
      category: selectedCategory.value ?? undefined,
      page: page.value,
    }),
  staleTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  retry: 1,
})

watch(
  () => data.value,
  (value) => {
    if (value && page.value > value.totalPages) {
      updateQuery({
        page: value.totalPages > 1 ? String(value.totalPages) : undefined,
      })
    }
  },
)

const {
  data: detailData,
  isPending: detailPending,
  isError: detailIsError,
  error: detailError,
  refetch: refetchDetail,
} = useQuery({
  queryKey: computed(() => ['database', 'item-detail', 'global', apiLang.value, selectedId.value]),
  queryFn: () => fetchItemDetail(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => detailData.value?.item ?? null)
const detailNotFound = computed(() => getHttpStatus(detailError.value) === 404)

const { data: craftingTargetData } = useQuery({
  queryKey: computed(() => craftingTargetQueryKey(apiLang.value, selectedId.value ?? '')),
  queryFn: () => fetchCraftingTarget(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: false,
})
const craftingTarget = computed(() => craftingTargetData.value?.target ?? null)
const craftingGoals = computed(() =>
  user.value
    ? (serverCrafting.value?.goals ?? []).map((goal) => ({
        targetId: goal.targetId,
        status: goal.status,
      }))
    : guestCrafting.state.value.goals.map((goal) => ({
        targetId: goal.targetId,
        status: goal.status,
      })),
)
const itemInCraftingPlan = computed(() => {
  const target = craftingTarget.value
  if (!target) return false
  return craftingGoals.value.some((goal) => goal.targetId === target.id)
})
const addingCrafting = ref(false)

async function handleAddToCraftingPlan() {
  const target = craftingTarget.value
  if (!target || addingCrafting.value) return
  if (itemInCraftingPlan.value) {
    toast.add({
      title: t('crafting.calculator.addExisting'),
      color: 'info',
      icon: 'i-lucide-info',
    })
    return
  }
  if (!canAddCraftingGoal(craftingGoals.value, target.id)) {
    toast.add({
      title: t('crafting.calculator.addLimit', { max: MAX_ACTIVE_CRAFTING_GOALS }),
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    })
    return
  }
  if (user.value) {
    addingCrafting.value = true
    try {
      await createCraftingGoal(apiLang.value, { targetId: target.id, quantity: 1 })
      await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
      toast.add({
        title: t('crafting.calculator.addSuccess'),
        color: 'success',
        icon: 'i-lucide-circle-check',
      })
    } catch {
      toast.add({
        title: t('crafting.calculator.addFailed'),
        color: 'error',
        icon: 'i-lucide-circle-alert',
      })
    } finally {
      addingCrafting.value = false
    }
    return
  }
  guestCrafting.replace(
    addGuestCraftingGoal(guestCrafting.state.value, guestGoalInputFromTarget(target)),
  )
  toast.add({
    title: t('crafting.calculator.addSuccess'),
    color: 'success',
    icon: 'i-lucide-circle-check',
  })
}

const detailPanel = ref<HTMLElement | null>(null)

function openItem(id: string) {
  updateQuery({ item: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeItem() {
  updateQuery({ item: undefined })
}

const categoryOptions = computed(() => {
  const categories = data.value?.categories ?? []
  return [
    { key: 'all', label: t('database.items.allCategories'), count: totalFacetCount(categories) },
    ...categories.map((category) => ({
      key: category.key,
      label: category.name,
      count: category.count,
    })),
  ]
})

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function formatBuildTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const parts: string[] = []
  if (days > 0) parts.push(`${days}${t('database.entity.days')}`)
  if (hours > 0) parts.push(`${hours}${t('database.entity.hours')}`)
  if (days === 0 && minutes > 0) parts.push(`${minutes}${t('database.entity.minutes')}`)
  if (parts.length === 0) parts.push(`${seconds}${t('database.entity.seconds')}`)
  return parts.join(' ')
}
</script>

<template>
  <div class="space-y-6" data-testid="items-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('database.items.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">
          {{ t('database.badgeRealm') }}
        </UBadge>
      </div>
      <p class="mt-1 text-sm text-muted">
        {{ t('database.items.subtitle') }}
      </p>
    </div>

    <DatabaseTabs />

    <UCard>
      <div class="space-y-4">
        <div class="w-full sm:max-w-md">
          <label for="item-search" class="mb-1 block text-xs font-medium text-muted">
            {{ t('database.items.searchLabel') }}
          </label>
          <UInput
            id="item-search"
            v-model="searchInput"
            type="search"
            size="md"
            class="w-full"
            maxlength="100"
            :placeholder="t('database.items.searchPlaceholder')"
            :aria-label="t('database.items.searchLabel')"
            data-testid="items-search"
          />
          <p class="mt-1 text-xs text-muted">{{ t('database.items.searchHint') }}</p>
        </div>

        <div
          class="flex flex-wrap items-center gap-1.5"
          role="group"
          :aria-label="t('database.items.filterCategory')"
        >
          <span class="me-1 text-xs font-medium text-muted">
            {{ t('database.items.filterCategory') }}
          </span>
          <UButton
            v-for="option in categoryOptions"
            :key="option.key"
            size="sm"
            :variant="(selectedCategory ?? 'all') === option.key ? 'solid' : 'outline'"
            :color="(selectedCategory ?? 'all') === option.key ? 'primary' : 'neutral'"
            :aria-pressed="(selectedCategory ?? 'all') === option.key"
            :data-testid="`item-category-${option.key}`"
            @click="setCategory(option.key)"
          >
            {{ option.label }} ({{ option.count }})
          </UButton>
        </div>
      </div>
    </UCard>

    <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="item-detail">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex min-w-0 items-start gap-3">
              <CatalogImage
                v-if="detail"
                :src="detail.imageUrl"
                :alt="detail.name"
                class="size-14 shrink-0"
                icon="i-lucide-package"
              />
              <div v-if="detail" class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-xl font-semibold text-highlighted">{{ detail.name }}</h2>
                  <UBadge color="primary" variant="soft" size="sm">
                    {{ detail.typeName }}
                  </UBadge>
                  <UBadge v-if="detail.isPrime" color="warning" variant="soft" size="sm">
                    {{ t('database.entity.prime') }}
                  </UBadge>
                </div>
                <p v-if="detail.nameEn && detail.nameEn !== detail.name" class="text-xs text-muted">
                  {{ detail.nameEn }}
                </p>
              </div>
              <div v-else class="text-sm font-medium text-muted">
                {{ t('database.items.detailTitle') }}
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <UButton
                v-if="craftingTarget"
                :variant="itemInCraftingPlan ? 'outline' : 'soft'"
                :color="itemInCraftingPlan ? 'neutral' : 'primary'"
                size="sm"
                :icon="itemInCraftingPlan ? 'i-lucide-check' : 'i-lucide-hammer'"
                :loading="addingCrafting"
                :disabled="itemInCraftingPlan || addingCrafting"
                :aria-label="t('crafting.calculator.addToPlan')"
                data-testid="item-add-crafting"
                @click="handleAddToCraftingPlan"
              >
                {{
                  itemInCraftingPlan
                    ? t('crafting.calculator.addedToPlan')
                    : t('crafting.calculator.addToPlan')
                }}
              </UButton>
              <UButton
                v-if="detail && canOpenRivenCalculator(detail)"
                :to="{ name: 'riven', query: { weapon: detail.id } }"
                variant="soft"
                color="primary"
                size="sm"
                icon="i-lucide-calculator"
                :aria-label="t('riven.openFromItemAria')"
                data-testid="item-open-riven"
              >
                {{ t('riven.openFromItem') }}
              </UButton>
              <UButton
                variant="ghost"
                color="neutral"
                size="sm"
                icon="i-lucide-x"
                :aria-label="t('database.entity.close')"
                data-testid="item-detail-close"
                @click="closeItem()"
              >
                {{ t('database.entity.close') }}
              </UButton>
            </div>
          </div>
        </template>

        <div v-if="detailPending && !detail" class="space-y-3" data-testid="item-detail-loading">
          <p class="text-sm text-muted">{{ t('database.items.detailLoading') }}</p>
          <div class="h-24 animate-pulse rounded-xl bg-elevated" />
          <div class="h-48 animate-pulse rounded-xl bg-elevated" />
        </div>

        <div v-else-if="detailIsError && !detail" class="space-y-4">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="detailNotFound ? t('database.items.detailNotFound') : t('database.items.detailLoadFailed')"
            :description="detailNotFound ? '' : t('database.items.detailLoadFailedDescription')"
            data-testid="item-detail-error"
          />
          <UButton
            v-if="!detailNotFound"
            variant="outline"
            color="neutral"
            size="sm"
            @click="refetchDetail()"
          >
            {{ t('common.retry') }}
          </UButton>
        </div>

        <div v-else-if="detail" class="space-y-6">
          <div class="flex flex-wrap items-center gap-1.5">
            <UBadge
              v-if="detail.masteryReq !== null && detail.masteryReq > 0"
              color="info"
              variant="soft"
              size="sm"
            >
              {{ t('database.entity.mastery', { value: detail.masteryReq }) }}
            </UBadge>
            <UBadge :color="detail.tradable ? 'success' : 'neutral'" variant="soft" size="sm">
              {{ detail.tradable ? t('database.entity.tradable') : t('database.entity.untradable') }}
            </UBadge>
            <UBadge v-if="detail.releaseDate" color="neutral" variant="soft" size="sm">
              {{ t('database.entity.releaseDate') }}: {{ detail.releaseDate }}
            </UBadge>
          </div>

          <section v-if="detail.description">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.descriptionTitle') }}
            </h3>
            <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
              {{ detail.description }}
            </p>
          </section>

          <section v-if="detail.stats.length">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.statsTitle') }}
            </h3>
            <dl class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              <div
                v-for="stat in detail.stats"
                :key="stat.key"
                class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
              >
                <dt class="text-muted">{{ stat.label }}</dt>
                <dd class="text-right font-medium tabular-nums text-highlighted">
                  {{ stat.value }}
                </dd>
              </div>
            </dl>
          </section>

          <section v-if="detail.damage.length">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.damageTitle') }}
            </h3>
            <div class="mt-2 flex flex-wrap gap-1.5">
              <UBadge
                v-for="entry in detail.damage"
                :key="entry.key"
                color="neutral"
                variant="soft"
                size="sm"
              >
                {{ entry.label }} {{ entry.value }}
              </UBadge>
            </div>
          </section>

          <section v-if="detail.passive">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.passiveTitle') }}
            </h3>
            <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
              {{ detail.passive }}
            </p>
          </section>

          <section v-if="detail.abilities.length">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.abilitiesTitle') }}
            </h3>
            <div class="mt-2 grid gap-2 sm:grid-cols-2">
              <article
                v-for="ability in detail.abilities"
                :key="ability.name"
                class="rounded-lg border border-default p-3"
                data-testid="item-ability"
              >
                <h4 class="text-sm font-medium text-highlighted">{{ ability.name }}</h4>
                <p class="mt-1 whitespace-pre-line text-sm leading-6 text-muted">
                  {{ ability.description }}
                </p>
              </article>
            </div>
          </section>

          <section v-if="detail.effects.length">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.effectsTitle') }}
            </h3>
            <ul class="mt-2 space-y-2">
              <li
                v-for="effect in detail.effects"
                :key="`${effect.rank}-${effect.text}`"
                class="flex items-start gap-2 rounded-lg border border-default px-3 py-2 text-sm"
              >
                <UBadge
                  v-if="detail.effects.length > 1"
                  color="neutral"
                  variant="soft"
                  size="sm"
                  class="shrink-0"
                >
                  {{ t('database.entity.rankBadge', { rank: effect.rank }) }}
                </UBadge>
                <span class="whitespace-pre-line text-toned">{{ effect.text }}</span>
              </li>
            </ul>
          </section>

          <section v-if="detail.recipe">
            <h3 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.recipeTitle') }}
            </h3>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <UBadge
                v-if="detail.recipe.credits !== null"
                color="neutral"
                variant="soft"
                size="sm"
              >
                {{ t('database.entity.credits', { count: formatNumber(detail.recipe.credits) }) }}
              </UBadge>
              <UBadge
                v-if="detail.recipe.buildTime !== null"
                color="neutral"
                variant="soft"
                size="sm"
              >
                {{
                  t('database.entity.buildTime', {
                    time: formatBuildTime(detail.recipe.buildTime),
                  })
                }}
              </UBadge>
            </div>
            <ul v-if="detail.recipe.items.length" class="mt-2 space-y-2" data-testid="item-recipe">
              <li
                v-for="part in detail.recipe.items"
                :key="part.uniqueName"
                class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg border border-default px-3 py-2 text-sm"
              >
                <span class="min-w-0 flex-1 break-words text-toned">{{ part.name }}</span>
                <span class="shrink-0 font-mono text-xs tabular-nums text-highlighted">
                  ×{{ part.count }}
                </span>
              </li>
            </ul>
            <p v-else class="mt-2 text-sm text-muted">
              {{ t('database.entity.recipeNoParts') }}
            </p>
          </section>

          <EntityDrops :drops="detail.drops" />

          <EntityCommunityPanel
            target-kind="item"
            :target-id="detail.id"
            :target-name="detail.name"
            :can-build="isSimulatableItem(detail)"
          />
        </div>
      </UCard>
    </div>

    <UCard v-if="isPending && !data">
      <div class="space-y-4" data-testid="items-loading">
        <p class="text-sm text-muted">{{ t('database.items.loading') }}</p>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="index in 9" :key="index" class="h-24 animate-pulse rounded-xl bg-elevated" />
        </div>
      </div>
    </UCard>

    <UCard v-else-if="isError && !data">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('database.items.loadFailedTitle')"
          :description="t('database.items.loadFailedDescription')"
          data-testid="items-error"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="data">
      <UCard>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span class="font-medium text-highlighted" data-testid="items-total">
            {{ t('database.items.total', { total: data.total }) }}
          </span>
        </div>

        <div
          v-if="data.items.length === 0"
          class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
          data-testid="items-empty"
        >
          <p class="font-medium text-highlighted">{{ t('database.items.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('database.items.emptyDescription') }}</p>
        </div>

        <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="item in data.items"
            :key="item.id"
            type="button"
            class="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors"
            :class="
              selectedId === item.id
                ? 'border-primary bg-primary/5'
                : 'border-default hover:border-primary/50'
            "
            :aria-pressed="selectedId === item.id"
            :data-testid="`item-card-${item.id}`"
            @click="openItem(item.id)"
          >
            <CatalogImage
              :src="item.imageUrl"
              :alt="item.name"
              class="size-16 shrink-0"
              icon="i-lucide-package"
            />
            <span class="min-w-0 flex-1 space-y-1.5">
              <span class="flex flex-wrap items-center gap-1.5">
                <span class="break-words text-sm font-medium leading-5 text-highlighted">
                  {{ item.name }}
                </span>
                <UBadge v-if="item.isPrime" color="warning" variant="soft" size="sm">
                  {{ t('database.entity.prime') }}
                </UBadge>
              </span>
              <span class="flex flex-wrap items-center gap-1 text-xs text-muted">
                <UBadge color="neutral" variant="soft" size="sm">{{ item.typeName }}</UBadge>
                <span v-if="item.masteryReq && item.masteryReq > 0">
                  {{ t('database.items.cardMastery', { value: item.masteryReq }) }}
                </span>
                <span v-if="item.hasRecipe">{{ t('database.items.cardRecipe') }}</span>
                <span v-if="item.dropCount > 0">
                  {{ t('database.items.cardDrops', { count: item.dropCount }) }}
                </span>
              </span>
            </span>
          </button>
        </div>

        <DatabasePagination
          v-if="data.items.length > 0"
          class="mt-4"
          :page="page"
          :total-pages="data.totalPages"
          @update:page="setPage"
        />
      </UCard>
    </template>
  </div>
</template>
