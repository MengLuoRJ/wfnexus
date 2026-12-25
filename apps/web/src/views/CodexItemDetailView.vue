<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  createCraftingGoal,
  craftingTargetQueryKey,
  fetchCraftingTarget,
} from '@/api/crafting'
import {
  fetchItemDetail,
  fetchResourceDetail,
  type CatalogEntityKind,
} from '@/api/database'
import { getHttpStatus } from '@/api/http'
import { marketLinkForCodex } from '@/lib/market'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DamageTypeIcon from '@/components/DamageTypeIcon.vue'
import EntityCommunityPanel from '@/components/EntityCommunityPanel.vue'
import EntityDrops from '@/components/EntityDrops.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import { isSimulatableItem } from '@/lib/community'
import { isArsenalCategory } from '@/lib/database'
import { useGuestCrafting } from '@/composables/useGuestCrafting'
import { useServerCrafting } from '@/composables/useServerCrafting'
import {
  addGuestCraftingGoal,
  canAddCraftingGoal,
  guestGoalInputFromTarget,
  MAX_ACTIVE_CRAFTING_GOALS,
} from '@/lib/crafting'
import { canOpenRivenCalculator } from '@/lib/riven'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  kind: CatalogEntityKind
}>()

const { t, locale } = useI18n()
const colon = computed(() => (locale.value.startsWith('zh') ? '：' : ':'))
const toast = useToast()
const route = useRoute()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const selectedId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))

const { data: session } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)
const guestCrafting = useGuestCrafting()
const { data: serverCrafting } = useServerCrafting(userId, apiLang)

const itemQuery = useQuery({
  queryKey: computed(() => ['database', 'item-detail', preferences.realm, apiLang.value, selectedId.value]),
  queryFn: () => fetchItemDetail(apiLang.value, selectedId.value),
  enabled: computed(() => props.kind === 'item' && Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const resourceQuery = useQuery({
  queryKey: computed(() => [
    'database',
    'resource-detail',
    preferences.realm,
    apiLang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchResourceDetail(apiLang.value, selectedId.value),
  enabled: computed(() => props.kind === 'resource' && Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const activeQuery = computed(() => (props.kind === 'item' ? itemQuery : resourceQuery))
const itemDetail = computed(() => (props.kind === 'item' ? itemQuery.data.value?.item ?? null : null))
const resourceDetail = computed(() =>
  props.kind === 'resource' ? resourceQuery.data.value?.resource ?? null : null,
)

const detail = computed(() => {
  if (itemDetail.value) {
    return {
      id: itemDetail.value.id,
      name: itemDetail.value.name,
      nameEn: itemDetail.value.nameEn,
      imageUrl: itemDetail.value.imageUrl,
      tradable: itemDetail.value.tradable,
      marketSlug: itemDetail.value.marketSlug,
      description: itemDetail.value.description,
      typeName: itemDetail.value.typeName,
      categoryName: itemDetail.value.categoryName,
      isPrime: itemDetail.value.isPrime,
      masteryReq: itemDetail.value.masteryReq,
      masteryXp: itemDetail.value.masteryXp,
      releaseDate: itemDetail.value.releaseDate,
      drops: itemDetail.value.drops,
    }
  }
  if (resourceDetail.value) {
    return {
      id: resourceDetail.value.id,
      name: resourceDetail.value.name,
      nameEn: resourceDetail.value.nameEn,
      imageUrl: resourceDetail.value.imageUrl,
      tradable: resourceDetail.value.tradable,
      marketSlug: resourceDetail.value.marketSlug,
      description: resourceDetail.value.description,
      typeName: resourceDetail.value.typeName,
      categoryName: resourceDetail.value.typeName,
      isPrime: false,
      masteryReq: null,
      masteryXp: null,
      releaseDate: null,
      drops: resourceDetail.value.drops,
    }
  }
  return null
})

const sourceNote = computed(() => {
  const nameEn = itemDetail.value?.nameEn ?? resourceDetail.value?.nameEn ?? ''
  if (/Incarnon Genesis/i.test(nameEn)) {
    return t('database.entity.sourceNotes.incarnon')
  }
  return null
})

const isPending = computed(() => activeQuery.value.isPending.value)
const isError = computed(() => activeQuery.value.isError.value)
const error = computed(() => activeQuery.value.error.value)
const notFound = computed(() => getHttpStatus(error.value) === 404)

const board = computed<'arsenal' | 'items'>(() =>
  props.kind === 'item' && itemDetail.value && isArsenalCategory(itemDetail.value.categoryKey)
    ? 'arsenal'
    : 'items',
)
const boardLabel = computed(() => t(`codexHub.sections.${board.value}`))

useHead({
  title: computed(() =>
    detail.value
      ? `${detail.value.name} · ${boardLabel.value}`
      : t('codexHub.detail.title'),
  ),
})

const backLink = computed(() =>
  board.value === 'arsenal'
    ? { name: 'codex-arsenal' }
    : { name: 'codex-items', query: { kind: props.kind } },
)

// crafting integration for items
const { data: craftingTargetData } = useQuery({
  queryKey: computed(() => craftingTargetQueryKey(apiLang.value, selectedId.value)),
  queryFn: () => fetchCraftingTarget(apiLang.value, selectedId.value),
  enabled: computed(() => props.kind === 'item' && Boolean(selectedId.value)),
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
      icon: 'i-tabler-info-circle',
    })
    return
  }
  if (!canAddCraftingGoal(craftingGoals.value, target.id)) {
    toast.add({
      title: t('crafting.calculator.addLimit', { max: MAX_ACTIVE_CRAFTING_GOALS }),
      color: 'warning',
      icon: 'i-tabler-alert-triangle',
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
        icon: 'i-tabler-circle-check',
      })
    } catch {
      toast.add({
        title: t('crafting.calculator.addFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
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
    icon: 'i-tabler-circle-check',
  })
}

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
  <div class="space-y-5" data-testid="codex-entity-detail-page">
    <RouterLink
      :to="backLink"
      class="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-primary"
      data-testid="codex-entity-back"
    >
      <UIcon name="i-tabler-arrow-left" class="size-4" />
      {{ t('codexHub.detail.back', { section: boardLabel }) }}
    </RouterLink>

    <UCard v-if="isPending && !detail">
      <div class="space-y-3" data-testid="codex-entity-loading">
        <p class="text-sm text-muted">{{ t('codexHub.detail.loading') }}</p>
        <div class="h-28 animate-pulse rounded-xl bg-elevated" />
        <div class="h-48 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="isError && !detail">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="notFound ? t('codexHub.detail.notFound') : t('codexHub.detail.loadFailed')"
          :description="notFound ? '' : t('codexHub.detail.loadFailedDescription')"
          data-testid="codex-entity-error"
        />
        <UButton
          v-if="!notFound"
          variant="outline"
          color="neutral"
          size="sm"
          @click="activeQuery.refetch()"
        >
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="detail">
      <UCard>
        <div class="flex flex-col gap-5 sm:flex-row sm:items-start">
          <CatalogImage
            :src="detail.imageUrl"
            :alt="detail.name"
            class="size-28 shrink-0 sm:size-32"
            :icon="kind === 'item' ? 'i-tabler-package' : 'i-tabler-diamond'"
          />
          <div class="min-w-0 flex-1 space-y-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-bold tracking-tight text-highlighted">
                  {{ detail.name }}
                </h1>
                <UBadge color="primary" variant="soft" size="sm">{{ detail.typeName }}</UBadge>
                <UBadge v-if="detail.isPrime" color="warning" variant="soft" size="sm">
                  {{ t('database.entity.prime') }}
                </UBadge>
                <RouterLink
                  v-if="detail.tradable"
                  :to="marketLinkForCodex(detail.marketSlug, detail.nameEn || detail.name)"
                  class="inline-flex items-center gap-1 rounded-md bg-success/10 px-2 py-0.5 text-xs font-medium text-success transition-colors hover:bg-success/20"
                  :title="t('market.viewMarketOrders')"
                  data-testid="codex-entity-tradable"
                >
                  {{ t('database.entity.tradable') }}
                  <UIcon name="i-tabler-building-store" class="size-3.5" />
                </RouterLink>
                <UBadge
                  v-else
                  color="neutral"
                  variant="soft"
                  size="sm"
                  data-testid="codex-entity-tradable"
                >
                  {{ t('database.entity.untradable') }}
                </UBadge>
              </div>
              <p class="mt-1 text-sm text-muted" data-testid="codex-entity-name-en">
                {{ t('codexHub.detail.englishName') }}{{ colon }}{{ detail.nameEn || '—' }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <UBadge v-if="detail.masteryReq && detail.masteryReq > 0" color="info" variant="soft" size="sm">
                {{ t('database.entity.mastery', { value: detail.masteryReq }) }}
              </UBadge>
              <UBadge
                v-if="detail.masteryXp"
                color="primary"
                variant="soft"
                size="sm"
                data-testid="codex-entity-mastery-xp"
              >
                {{ t('database.entity.masteryXp', { value: formatNumber(detail.masteryXp) }) }}
              </UBadge>
              <UBadge v-if="detail.releaseDate" color="neutral" variant="soft" size="sm">
                {{ t('database.entity.releaseDate') }}{{ colon }}{{ detail.releaseDate }}
              </UBadge>
              <UBadge color="neutral" variant="soft" size="sm">
                {{ t('database.entity.dropsCount', { count: detail.drops.length }) }}
              </UBadge>
              <UButton
                v-if="itemDetail && craftingTarget"
                :variant="itemInCraftingPlan ? 'outline' : 'soft'"
                :color="itemInCraftingPlan ? 'neutral' : 'primary'"
                size="sm"
                :icon="itemInCraftingPlan ? 'i-tabler-check' : 'i-tabler-hammer'"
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
                v-if="itemDetail && canOpenRivenCalculator(itemDetail)"
                :to="{ name: 'riven', query: { weapon: itemDetail.id } }"
                variant="soft"
                color="primary"
                size="sm"
                icon="i-tabler-calculator"
                data-testid="item-open-riven"
              >
                {{ t('riven.openFromItem') }}
              </UButton>
            </div>
          </div>
        </div>
      </UCard>

      <UCard>
        <div class="space-y-6">
          <section>
            <h2 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.descriptionTitle') }}
            </h2>
            <p
              v-if="detail.description"
              class="mt-2 whitespace-pre-line text-sm leading-6 text-toned"
              data-testid="codex-entity-description"
            >
              {{ detail.description }}
            </p>
            <p v-else class="mt-2 text-sm text-muted">{{ t('codexHub.detail.noDescription') }}</p>
          </section>

          <template v-if="itemDetail">
            <section v-if="itemDetail.stats.length">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('database.entity.statsTitle') }}
              </h2>
              <dl class="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                <div
                  v-for="stat in itemDetail.stats"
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

            <section v-if="itemDetail.damage.length">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('database.entity.damageTitle') }}
              </h2>
              <div class="mt-2 flex flex-wrap gap-1.5">
                <span
                  v-for="entry in itemDetail.damage"
                  :key="entry.key"
                  class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1 text-xs"
                >
                  <DamageTypeIcon :damage-key="entry.key" :label="entry.label" />
                  <span class="text-toned">{{ entry.label }}</span>
                  <span class="font-mono font-medium tabular-nums text-highlighted">
                    {{ entry.value }}
                  </span>
                </span>
              </div>
            </section>

            <section v-if="itemDetail.passive">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('database.entity.passiveTitle') }}
              </h2>
              <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
                {{ itemDetail.passive }}
              </p>
            </section>

            <section v-if="itemDetail.abilities.length">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('database.entity.abilitiesTitle') }}
              </h2>
              <div class="mt-2 grid gap-2 sm:grid-cols-2">
                <article
                  v-for="ability in itemDetail.abilities"
                  :key="ability.name"
                  class="rounded-lg border border-default p-3"
                  data-testid="item-ability"
                >
                  <h3 class="text-sm font-medium text-highlighted">{{ ability.name }}</h3>
                  <p class="mt-1 whitespace-pre-line text-sm leading-6 text-muted">
                    {{ ability.description }}
                  </p>
                </article>
              </div>
            </section>

            <section v-if="itemDetail.effects.length">
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('database.entity.effectsTitle') }}
              </h2>
              <ul class="mt-2 space-y-2">
                <li
                  v-for="effect in itemDetail.effects"
                  :key="`${effect.rank}-${effect.text}`"
                  class="flex items-start gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                >
                  <UBadge
                    v-if="itemDetail.effects.length > 1"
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
          </template>
        </div>
      </UCard>

      <UCard v-if="itemDetail?.recipe">
        <div class="space-y-4" data-testid="item-recipe-card">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.recipeTitle') }}
            </h2>
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <span
                v-if="itemDetail.recipe.credits !== null"
                class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1"
              >
                <img
                  src="/codex/icons/credits.webp"
                  alt=""
                  aria-hidden="true"
                  class="size-4 shrink-0 object-contain"
                  data-testid="recipe-credits-icon"
                />
                <span class="text-toned">
                  {{ t('database.entity.credits', { count: formatNumber(itemDetail.recipe.credits) }) }}
                </span>
              </span>
              <span
                v-if="itemDetail.recipe.buildTime !== null"
                class="inline-flex items-center gap-1.5 rounded-full border border-default bg-elevated/40 px-2.5 py-1 text-toned"
              >
                <UIcon name="i-tabler-clock" class="size-4 shrink-0 text-primary" data-testid="recipe-time-icon" />
                <span>
                  {{
                    t('database.entity.buildTime', {
                      time: formatBuildTime(itemDetail.recipe.buildTime),
                    })
                  }}
                </span>
              </span>
            </div>
          </div>
          <div
            v-if="itemDetail.recipe.items.length"
            class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
            data-testid="item-recipe"
          >
            <div
              v-for="part in itemDetail.recipe.items"
              :key="part.uniqueName"
              class="flex min-w-0 items-center gap-2.5 rounded-xl border border-default bg-default/40 px-3 py-2 text-sm"
              data-testid="item-recipe-part"
            >
              <CatalogImage
                :src="part.iconUrl"
                :alt="part.name"
                class="size-9 shrink-0"
                icon="i-tabler-package"
              />
              <span class="min-w-0 flex-1 break-words text-toned">{{ part.name }}</span>
              <span class="shrink-0 rounded-md bg-elevated px-1.5 py-0.5 font-mono text-xs tabular-nums text-highlighted">
                ×{{ part.count }}
              </span>
            </div>
          </div>
          <p v-else class="text-sm text-muted">
            {{ t('database.entity.recipeNoParts') }}
          </p>
        </div>
      </UCard>

      <EntityWikiCard v-if="itemDetail" entity-kind="item" :entity-id="itemDetail.id" />
      <EntityWikiCard v-else-if="resourceDetail" entity-kind="resource" :entity-id="resourceDetail.id" />

      <UCard>
        <EntityDrops :drops="detail.drops" :source-note="sourceNote" />
      </UCard>

      <EntityCommunityPanel
        v-if="itemDetail"
        target-kind="item"
        :target-id="itemDetail.id"
        :target-name="itemDetail.name"
        :can-build="isSimulatableItem(itemDetail)"
      />
      <EntityCommunityPanel
        v-else-if="resourceDetail"
        target-kind="resource"
        :target-id="resourceDetail.id"
        :target-name="resourceDetail.name"
      />
    </template>
  </div>
</template>
