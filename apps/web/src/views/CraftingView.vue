<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  createCraftingGoal,
  craftingGoalsQueryKey,
  craftingPlanQueryKey,
  craftingTargetQueryKey,
  craftingTargetsQueryKey,
  deleteCraftingGoal,
  fetchCraftingPlan,
  fetchCraftingTarget,
  fetchCraftingTargets,
  mergeCraftingGoals,
  updateCraftingGoal,
  type CraftingGoalPatch,
  type CraftingGoalStatus,
  type CraftingGoalsDto,
  type CraftingNotice,
  type CraftingPlan,
  type CraftingTargetDetailDto,
} from '@/api/crafting'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { useGuestCrafting } from '@/composables/useGuestCrafting'
import { useServerCrafting } from '@/composables/useServerCrafting'
import {
  activeCraftingGoals,
  addGuestCraftingGoal,
  CRAFTING_GOAL_STATUSES,
  canAddCraftingGoal,
  deleteGuestCraftingGoal,
  flattenCraftingTree,
  formatBuildSeconds,
  guestCraftingGoalName,
  guestCraftingGoalType,
  guestGoalInputFromTarget,
  hasGuestCrafting,
  isCraftingGoalStatus,
  MAX_ACTIVE_CRAFTING_GOALS,
  toGuestCraftingMergePayload,
  updateGuestCraftingGoal,
  type GuestCraftingGoal,
} from '@/lib/crafting'
import {
  entityLinkTarget,
  formatDropChance,
  normalizeOptionalQuery,
  parsePageQuery,
} from '@/lib/database'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { usePreferencesStore } from '@/stores/preferences'

interface GoalView {
  id: string
  targetId: string
  name: string
  typeName: string
  imageUrl: string | null
  isPrime: boolean
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
}

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))

useHead({ title: computed(() => t('meta.craftingTitle')) })

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const userId = computed(() => user.value?.id ?? null)

const guest = useGuestCrafting()

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedCategory = computed(() => normalizeOptionalQuery(route.query.category))
const page = computed(() => parsePageQuery(route.query.page, 1))
const selectedId = computed(() => normalizeOptionalQuery(route.query.target))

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
    target: undefined,
  })
}

function setPage(next: number) {
  updateQuery({ page: next > 1 ? String(next) : undefined, target: undefined })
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
      updateQuery({ q: next || undefined, page: undefined, target: undefined })
    }
  }, 250)
})

onBeforeUnmount(() => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
})

const {
  data: targetsData,
  isPending: targetsPending,
  isError: targetsError,
  refetch: refetchTargets,
} = useQuery({
  queryKey: computed(() =>
    craftingTargetsQueryKey(apiLang.value, {
      q: queryText.value || undefined,
      category: selectedCategory.value ?? undefined,
      page: page.value,
    }),
  ),
  queryFn: () =>
    fetchCraftingTargets(apiLang.value, {
      q: queryText.value || undefined,
      category: selectedCategory.value ?? undefined,
      page: page.value,
    }),
  staleTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  retry: 1,
})

watch(
  () => targetsData.value,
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
  queryKey: computed(() => craftingTargetQueryKey(apiLang.value, selectedId.value ?? '')),
  queryFn: () => fetchCraftingTarget(apiLang.value, selectedId.value ?? ''),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed<CraftingTargetDetailDto | null>(() => detailData.value ?? null)
const detailNotFound = computed(() => getHttpStatus(detailError.value) === 404)
const treeRows = computed(() => (detail.value ? flattenCraftingTree(detail.value.tree) : []))
const showTree = ref(false)

watch(selectedId, () => {
  showTree.value = false
})

const detailPanel = ref<HTMLElement | null>(null)

function openTarget(id: string) {
  updateQuery({ target: id })
  void nextTick(() => {
    detailPanel.value?.scrollIntoView({ block: 'start' })
  })
}

function closeTarget() {
  updateQuery({ target: undefined })
}

const categoryOptions = computed(() => {
  const categories = targetsData.value?.categories ?? []
  const total = categories.reduce((sum, category) => sum + category.count, 0)
  return [
    { key: 'all', label: t('crafting.calculator.categoryAll'), count: total },
    ...categories.map((category) => ({
      key: category.key,
      label: category.name,
      count: category.count,
    })),
  ]
})

const {
  data: serverGoals,
  isPending: serverGoalsPending,
  isError: serverGoalsError,
  refetch: refetchServerGoals,
} = useServerCrafting(userId, apiLang)

const serverGoalsKey = computed(() =>
  craftingGoalsQueryKey('global', userId.value || 'anonymous', apiLang.value),
)

function guestToGoalView(goal: GuestCraftingGoal): GoalView {
  return {
    id: goal.id,
    targetId: goal.targetId,
    name: guestCraftingGoalName(goal, apiLang.value),
    typeName: guestCraftingGoalType(goal, apiLang.value),
    imageUrl: goal.imageUrl,
    isPrime: goal.isPrime,
    quantity: goal.quantity,
    status: goal.status,
    startedAt: goal.startedAt,
    finishAt: goal.finishAt,
  }
}

const displayGoals = computed<GoalView[]>(() => {
  if (user.value) {
    return (serverGoals.value?.goals ?? []).map((goal) => ({
      id: goal.id,
      targetId: goal.targetId,
      name: goal.target.name,
      typeName: goal.target.typeName,
      imageUrl: goal.target.imageUrl,
      isPrime: goal.target.isPrime,
      quantity: goal.quantity,
      status: goal.status,
      startedAt: goal.startedAt,
      finishAt: goal.finishAt,
    }))
  }
  return guest.state.value.goals.map(guestToGoalView)
})

const activeGoalCount = computed(() => activeCraftingGoals(displayGoals.value).length)

const guestPlanTargets = computed(() =>
  activeCraftingGoals(guest.state.value.goals).map((goal) => ({
    targetId: goal.targetId,
    quantity: goal.quantity,
  })),
)

const {
  data: guestPlanData,
  isPending: guestPlanPending,
  isError: guestPlanError,
  refetch: refetchGuestPlan,
} = useQuery({
  queryKey: computed(() => craftingPlanQueryKey(apiLang.value, guestPlanTargets.value)),
  queryFn: () => fetchCraftingPlan(apiLang.value, guestPlanTargets.value),
  enabled: computed(() => !user.value && guestPlanTargets.value.length > 0),
  staleTime: 30_000,
  retry: 1,
})

const summaryPlan = computed<CraftingPlan | null>(() => {
  if (user.value) return serverGoals.value?.plan ?? null
  if (guestPlanTargets.value.length === 0) return null
  return guestPlanData.value?.plan ?? null
})

const summaryPending = computed(() => {
  if (user.value) return serverGoalsPending.value && !serverGoals.value
  return (
    guestPlanTargets.value.length > 0 && guestPlanPending.value && !guestPlanData.value
  )
})

const summaryError = computed(() => {
  if (user.value) return serverGoalsError.value && !serverGoals.value
  return guestPlanTargets.value.length > 0 && guestPlanError.value && !guestPlanData.value
})

function retrySummary() {
  if (user.value) {
    void refetchServerGoals()
  } else {
    void refetchGuestPlan()
  }
}

const tick = ref(Date.now())
let timer: number | undefined

onMounted(() => {
  timer = window.setInterval(() => {
    tick.value = Date.now()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

const latestServerTime = computed<string | null>(() => {
  if (user.value && serverGoals.value?.serverTime) return serverGoals.value.serverTime
  if (!user.value && guestPlanData.value?.serverTime) return guestPlanData.value.serverTime
  if (detail.value?.meta.serverTime) return detail.value.meta.serverTime
  if (targetsData.value?.meta.serverTime) return targetsData.value.meta.serverTime
  return null
})

const clockOffset = computed(() => {
  const iso = latestServerTime.value
  if (!iso) return 0
  return computeClockOffset(iso, Date.now())
})

const serverNow = computed(() => tick.value + clockOffset.value)

const durationUnits = computed(() => ({
  d: t('worldstate.units.d'),
  h: t('worldstate.units.h'),
  m: t('worldstate.units.m'),
  s: t('worldstate.units.s'),
}))

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function formatBuildTime(totalSeconds: number): string {
  return formatBuildSeconds(totalSeconds, durationUnits.value)
}

function formatDateTime(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function warningLabel(warning: CraftingNotice): string {
  return t(`crafting.warnings.${warning.code}`, {
    name: warning.name,
    count: formatNumber(warning.count),
  })
}

const currentTargetInPlan = computed(() => {
  const targetId = detail.value?.target.id
  if (!targetId) return false
  return displayGoals.value.some((goal) => goal.targetId === targetId)
})

const addingTargetId = ref<string | null>(null)

async function handleAddTarget() {
  const target = detail.value?.target
  if (!target || addingTargetId.value) return
  if (currentTargetInPlan.value) {
    toast.add({
      title: t('crafting.calculator.addExisting'),
      color: 'info',
      icon: 'i-lucide-info',
    })
    return
  }
  if (!canAddCraftingGoal(displayGoals.value, target.id)) {
    toast.add({
      title: t('crafting.calculator.addLimit', { max: MAX_ACTIVE_CRAFTING_GOALS }),
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
    })
    return
  }
  if (user.value) {
    addingTargetId.value = target.id
    try {
      const result = await createCraftingGoal(apiLang.value, {
        targetId: target.id,
        quantity: 1,
      })
      queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
        if (!old) return old
        return {
          ...old,
          goals: [...old.goals.filter((goal) => goal.id !== result.goal.id), result.goal],
        }
      })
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
      addingTargetId.value = null
    }
    return
  }
  guest.replace(addGuestCraftingGoal(guest.state.value, guestGoalInputFromTarget(target)))
  toast.add({
    title: t('crafting.calculator.addSuccess'),
    color: 'success',
    icon: 'i-lucide-circle-check',
  })
}

const pendingGoalIds = ref<Set<string>>(new Set())

function isGoalPending(id: string): boolean {
  return pendingGoalIds.value.has(id)
}

function setGoalPending(id: string, pending: boolean) {
  const next = new Set(pendingGoalIds.value)
  if (pending) next.add(id)
  else next.delete(id)
  pendingGoalIds.value = next
}

async function handleUpdateGoal(goal: GoalView, patch: CraftingGoalPatch): Promise<boolean> {
  if (isGoalPending(goal.id)) return false
  if (!user.value) {
    guest.replace(updateGuestCraftingGoal(guest.state.value, goal.id, patch))
    return true
  }
  setGoalPending(goal.id, true)
  try {
    const result = await updateCraftingGoal(apiLang.value, goal.id, patch)
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
      if (!old) return old
      return {
        ...old,
        goals: old.goals.map((item) => (item.id === result.goal.id ? result.goal : item)),
      }
    })
    await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
    return true
  } catch {
    toast.add({
      title: t('crafting.plan.updateFailed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
    return false
  } finally {
    setGoalPending(goal.id, false)
  }
}

function handleQuantity(goal: GoalView, next: number) {
  if (!Number.isInteger(next) || next < 1 || next > 999) return
  if (next === goal.quantity) return
  void handleUpdateGoal(goal, { quantity: next })
}

function onQuantityChange(goal: GoalView, event: Event) {
  const input = event.target as HTMLInputElement
  const next = Number(input.value)
  if (!Number.isInteger(next) || next < 1 || next > 999) {
    input.value = String(goal.quantity)
    toast.add({
      title: t('crafting.plan.quantityInvalid'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
    return
  }
  if (next !== goal.quantity) void handleQuantity(goal, next)
}

function onStatusChange(goal: GoalView, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (!isCraftingGoalStatus(value) || value === goal.status) return
  void handleUpdateGoal(goal, { status: value })
}

function handleStartCrafting(goal: GoalView) {
  void handleUpdateGoal(goal, { status: 'crafting' })
}

function handleFinishCrafting(goal: GoalView) {
  void handleUpdateGoal(goal, { status: 'done' })
}

async function handleResetTimer(goal: GoalView) {
  if (goal.status !== 'crafting') return
  const ok = await handleUpdateGoal(goal, { finishAt: null })
  if (ok) {
    toast.add({
      title: t('crafting.plan.timerReset'),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
  }
}

async function handleDeleteGoal(goal: GoalView) {
  if (isGoalPending(goal.id)) return
  if (!user.value) {
    guest.replace(deleteGuestCraftingGoal(guest.state.value, goal.id))
    return
  }
  setGoalPending(goal.id, true)
  try {
    await deleteCraftingGoal(apiLang.value, goal.id)
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
      if (!old) return old
      return { ...old, goals: old.goals.filter((item) => item.id !== goal.id) }
    })
    await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
  } catch {
    toast.add({
      title: t('crafting.plan.deleteFailed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    setGoalPending(goal.id, false)
  }
}

function goalRemaining(goal: GoalView): number | null {
  return remainingMs(goal.finishAt, serverNow.value)
}

function isGoalReady(goal: GoalView): boolean {
  const remaining = goalRemaining(goal)
  return remaining !== null && remaining <= 0
}

function goalCountdownLabel(goal: GoalView): string {
  const remaining = goalRemaining(goal)
  if (remaining === null) return ''
  if (remaining <= 0) return t('crafting.plan.ready')
  return t('crafting.plan.remaining', {
    time: formatDuration(remaining, durationUnits.value),
  })
}

function goalFinishLabel(goal: GoalView): string {
  if (!goal.finishAt) return ''
  return t('crafting.plan.finishAt', { time: formatDateTime(goal.finishAt) })
}

const mergeDismissed = ref(false)
const merging = ref(false)
const mergeError = ref('')

const showMergeBanner = computed(
  () =>
    Boolean(user.value) &&
    hasGuestCrafting(guest.state.value) &&
    !mergeDismissed.value,
)

async function handleMerge() {
  if (merging.value || !userId.value) return
  mergeError.value = ''
  merging.value = true
  try {
    const result = await mergeCraftingGoals(apiLang.value, {
      realm: 'global',
      goals: toGuestCraftingMergePayload(guest.state.value),
    })
    queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, {
      realm: result.realm,
      goals: result.goals,
      plan: result.plan,
      serverTime: result.serverTime,
    })
    guest.clear()
    mergeDismissed.value = true
    toast.add({
      title: t('crafting.merge.success', {
        merged: result.merged.goals,
        skipped: result.merged.skipped,
      }),
      color: 'success',
      icon: 'i-lucide-circle-check',
    })
    await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
  } catch {
    mergeError.value = t('crafting.merge.failed')
    toast.add({
      title: t('crafting.merge.failed'),
      color: 'error',
      icon: 'i-lucide-circle-alert',
    })
  } finally {
    merging.value = false
  }
}
</script>

<template>
  <div class="space-y-8" data-testid="crafting-page">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-bold tracking-tight text-highlighted">
            {{ t('crafting.title') }}
          </h1>
          <UBadge color="primary" variant="soft" size="sm">
            {{ t('crafting.badge') }}
          </UBadge>
          <UBadge
            v-if="!sessionPending"
            :color="user ? 'success' : 'info'"
            variant="soft"
            size="sm"
            data-testid="crafting-mode-badge"
          >
            {{ user ? t('crafting.modeAccount') : t('crafting.modeGuest') }}
          </UBadge>
        </div>
        <p class="mt-1 text-sm text-muted">{{ t('crafting.subtitle') }}</p>
      </div>
      <UButton
        :to="{ name: 'items' }"
        variant="outline"
        color="neutral"
        size="sm"
        icon="i-lucide-database"
      >
        {{ t('crafting.openItems') }}
      </UButton>
    </div>

    <div
      v-if="!sessionPending && !user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="crafting-guest-banner"
    >
      <div class="flex items-start gap-3">
        <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info">
          <UIcon name="i-lucide-hard-drive-download" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('crafting.guest.title') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ t('crafting.guest.description') }}</p>
        </div>
      </div>
      <UButton
        :to="{ name: 'login', query: { redirect: '/crafting' } }"
        size="sm"
        icon="i-lucide-log-in"
        class="shrink-0"
        data-testid="crafting-login-link"
      >
        {{ t('crafting.guest.login') }}
      </UButton>
    </div>

    <div
      v-if="showMergeBanner"
      class="rounded-2xl border border-primary/30 bg-primary/5 p-4"
      data-testid="crafting-merge-banner"
    >
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="flex items-start gap-3">
          <span class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <UIcon name="i-lucide-cloud-upload" class="size-5" />
          </span>
          <div>
            <p class="font-medium text-highlighted">{{ t('crafting.merge.title') }}</p>
            <p class="mt-0.5 text-sm text-muted">
              {{
                t('crafting.merge.description', {
                  count: guest.state.value.goals.length,
                })
              }}
            </p>
          </div>
        </div>
        <div class="flex shrink-0 flex-wrap items-center gap-2">
          <UButton
            size="sm"
            icon="i-lucide-cloud-upload"
            :loading="merging"
            data-testid="crafting-merge-button"
            @click="handleMerge"
          >
            {{ merging ? t('crafting.merge.merging') : t('crafting.merge.mergeButton') }}
          </UButton>
          <UButton
            size="sm"
            variant="ghost"
            color="neutral"
            :disabled="merging"
            data-testid="crafting-merge-later"
            @click="mergeDismissed = true"
          >
            {{ t('crafting.merge.later') }}
          </UButton>
        </div>
      </div>
      <p v-if="mergeError" class="mt-3 text-sm text-error">{{ mergeError }}</p>
    </div>

    <section class="space-y-3" data-testid="crafting-calculator-section">
      <div>
        <h2 class="text-lg font-semibold text-highlighted">
          {{ t('crafting.sections.calculatorTitle') }}
        </h2>
        <p class="mt-1 text-sm text-muted">
          {{ t('crafting.sections.calculatorDescription') }}
        </p>
      </div>

      <UCard>
        <div class="space-y-4">
          <div class="w-full sm:max-w-md">
            <label for="crafting-search" class="mb-1 block text-xs font-medium text-muted">
              {{ t('crafting.calculator.searchLabel') }}
            </label>
            <UInput
              id="crafting-search"
              v-model="searchInput"
              :placeholder="t('crafting.calculator.searchPlaceholder')"
              icon="i-lucide-search"
              class="w-full"
              size="lg"
              autocomplete="off"
              data-testid="crafting-search"
            />
          </div>
          <div class="flex flex-wrap items-center gap-1.5" role="group">
            <UButton
              v-for="option in categoryOptions"
              :key="option.key"
              size="sm"
              :variant="(selectedCategory ?? 'all') === option.key ? 'solid' : 'outline'"
              :color="(selectedCategory ?? 'all') === option.key ? 'primary' : 'neutral'"
              :aria-pressed="(selectedCategory ?? 'all') === option.key"
              :data-testid="`crafting-category-${option.key}`"
              @click="setCategory(option.key)"
            >
              {{ option.label }}
              <span class="ml-1 text-[11px] opacity-70">{{ option.count }}</span>
            </UButton>
          </div>
        </div>
      </UCard>

      <div v-if="selectedId" ref="detailPanel" class="scroll-mt-20" data-testid="crafting-target-detail">
        <UCard>
          <template #header>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="flex min-w-0 items-start gap-3">
                <CatalogImage
                  v-if="detail"
                  :src="detail.target.imageUrl"
                  :alt="detail.target.name"
                  class="size-14 shrink-0"
                  icon="i-lucide-hammer"
                />
                <div v-if="detail" class="min-w-0 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-xl font-semibold text-highlighted" data-testid="crafting-detail-name">
                      {{ detail.target.name }}
                    </h3>
                    <UBadge color="primary" variant="soft" size="sm">
                      {{ detail.target.categoryName }}
                    </UBadge>
                    <UBadge color="neutral" variant="soft" size="sm">
                      {{ detail.target.typeName }}
                    </UBadge>
                    <UBadge v-if="detail.target.isPrime" color="warning" variant="soft" size="sm">
                      {{ t('crafting.calculator.primeBadge') }}
                    </UBadge>
                  </div>
                  <p v-if="detail.target.nameEn && detail.target.nameEn !== detail.target.name" class="text-xs text-muted">
                    {{ detail.target.nameEn }}
                  </p>
                </div>
                <div v-else class="text-sm font-medium text-muted">
                  {{ t('crafting.sections.calculatorTitle') }}
                </div>
              </div>
              <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                <UButton
                  v-if="detail && detail.tree.entity"
                  :to="entityLinkTarget(detail.tree.entity)"
                  variant="outline"
                  color="neutral"
                  size="sm"
                  icon="i-lucide-external-link"
                >
                  {{
                    detail.tree.entity.kind === 'resource'
                      ? t('crafting.calculator.openResourceDetail')
                      : t('crafting.calculator.openItemDetail')
                  }}
                </UButton>
                <UButton
                  v-if="detail"
                  :variant="currentTargetInPlan ? 'outline' : 'solid'"
                  :color="currentTargetInPlan ? 'neutral' : 'primary'"
                  size="sm"
                  :icon="currentTargetInPlan ? 'i-lucide-check' : 'i-lucide-list-plus'"
                  :loading="addingTargetId === detail.target.id"
                  :disabled="currentTargetInPlan || addingTargetId !== null"
                  data-testid="crafting-add-target"
                  @click="handleAddTarget"
                >
                  {{
                    currentTargetInPlan
                      ? t('crafting.calculator.addedToPlan')
                      : addingTargetId === detail.target.id
                        ? t('crafting.calculator.adding')
                        : t('crafting.calculator.addToPlan')
                  }}
                </UButton>
                <UButton
                  variant="ghost"
                  color="neutral"
                  size="sm"
                  icon="i-lucide-x"
                  :aria-label="t('crafting.calculator.closeDetail')"
                  data-testid="crafting-detail-close"
                  @click="closeTarget()"
                >
                  {{ t('crafting.calculator.closeDetail') }}
                </UButton>
              </div>
            </div>
          </template>

          <div v-if="detailPending && !detail" class="space-y-3" data-testid="crafting-detail-loading">
            <p class="text-sm text-muted">{{ t('crafting.calculator.loadingDetail') }}</p>
            <div class="h-24 animate-pulse rounded-xl bg-elevated" />
            <div class="h-40 animate-pulse rounded-xl bg-elevated" />
          </div>

          <div v-else-if="detailIsError && !detail" class="space-y-4" data-testid="crafting-detail-error">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="
                detailNotFound
                  ? t('crafting.calculator.targetNotFound')
                  : t('crafting.calculator.detailLoadFailedTitle')
              "
              :description="
                detailNotFound ? '' : t('crafting.calculator.detailLoadFailedDescription')
              "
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
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-coins" class="size-4 text-primary" />
                  {{ t('crafting.calculator.summaryCredits') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-credits">
                  {{ formatNumber(detail.plan.credits) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-clock" class="size-4 text-info" />
                  {{ t('crafting.calculator.summarySerial') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-serial">
                  {{ formatBuildTime(detail.plan.buildTime) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-timer" class="size-4 text-success" />
                  {{ t('crafting.calculator.summaryParallel') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-parallel">
                  {{ formatBuildTime(detail.plan.parallelBuildTime) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-boxes" class="size-4 text-warning" />
                  {{ t('crafting.calculator.summaryMaterials') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-material-count">
                  {{ formatNumber(detail.plan.materials.length) }}
                </p>
              </div>
            </div>
            <p class="text-xs text-muted">{{ t('crafting.calculator.summaryHint') }}</p>

            <section v-if="detail.plan.warnings.length" class="space-y-2" data-testid="crafting-detail-warnings">
              <h4 class="text-sm font-semibold text-highlighted">
                {{ t('crafting.calculator.warningsTitle') }}
              </h4>
              <UAlert
                v-for="warning in detail.plan.warnings"
                :key="`${warning.code}-${warning.uniqueName}`"
                color="warning"
                variant="subtle"
                icon="i-lucide-triangle-alert"
                :title="warningLabel(warning)"
                :data-testid="`crafting-warning-${warning.code}`"
              />
            </section>

            <section>
              <h4 class="text-sm font-semibold text-highlighted">
                {{ t('crafting.calculator.materialsTitle', { count: detail.plan.materials.length }) }}
              </h4>
              <p v-if="detail.plan.materials.length === 0" class="mt-2 text-sm text-muted">
                {{ t('crafting.calculator.materialsEmpty') }}
              </p>
              <ul v-else class="mt-2 space-y-2" data-testid="crafting-materials">
                <li
                  v-for="material in detail.plan.materials"
                  :key="material.uniqueName"
                  class="rounded-xl border border-default px-3 py-2.5"
                  :data-testid="`crafting-material-${material.uniqueName}`"
                >
                  <div class="flex flex-wrap items-center gap-3">
                    <CatalogImage
                      :src="material.imageUrl"
                      :alt="material.name"
                      class="size-10 shrink-0"
                      icon="i-lucide-box"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <RouterLink
                          v-if="material.entity"
                          :to="entityLinkTarget(material.entity)"
                          class="break-words text-sm font-medium text-highlighted hover:text-primary hover:underline"
                        >
                          {{ material.name }}
                        </RouterLink>
                        <span v-else class="break-words text-sm font-medium text-highlighted">
                          {{ material.name }}
                        </span>
                        <UBadge color="neutral" variant="soft" size="sm">
                          {{ t(`crafting.kinds.${material.kind}`) }}
                        </UBadge>
                        <UBadge v-if="material.isPrime" color="warning" variant="soft" size="sm">
                          {{ t('crafting.calculator.primeBadge') }}
                        </UBadge>
                      </div>
                      <div
                        v-if="material.drops.length"
                        class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted"
                        data-testid="crafting-material-drops"
                      >
                        <span>{{ t('crafting.calculator.materialDrops') }}:</span>
                        <span
                          v-for="drop in material.drops.slice(0, 3)"
                          :key="drop.place"
                          class="rounded bg-elevated px-1.5 py-0.5"
                        >
                          {{ drop.place }} {{ formatDropChance(drop.chance) }}
                        </span>
                      </div>
                      <p v-else class="mt-1 text-xs text-muted">
                        {{ t('crafting.calculator.materialNoDrops') }}
                      </p>
                    </div>
                    <div class="flex shrink-0 items-center gap-2">
                      <span class="font-mono text-sm font-semibold tabular-nums text-highlighted">
                        ×{{ formatNumber(material.count) }}
                      </span>
                      <UButton
                        :to="{ name: 'drops', query: { q: material.name } }"
                        variant="ghost"
                        color="primary"
                        size="xs"
                        icon="i-lucide-search"
                        :data-testid="`crafting-material-drops-link-${material.uniqueName}`"
                      >
                        {{ t('crafting.calculator.openDrops') }}
                      </UButton>
                    </div>
                  </div>
                </li>
              </ul>
            </section>

            <div>
              <UButton
                variant="outline"
                color="neutral"
                size="sm"
                :icon="showTree ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
                data-testid="crafting-tree-toggle"
                @click="showTree = !showTree"
              >
                {{
                  showTree
                    ? t('crafting.calculator.treeToggleHide')
                    : t('crafting.calculator.treeToggleShow')
                }}
              </UButton>
              <div
                v-if="showTree"
                class="mt-3 rounded-xl border border-default p-3"
                data-testid="crafting-tree"
              >
                <h4 class="text-sm font-semibold text-highlighted">
                  {{ t('crafting.calculator.treeTitle') }}
                </h4>
                <ul class="mt-3 space-y-1.5">
                  <li
                    v-for="(row, index) in treeRows"
                    :key="`${index}-${row.node.uniqueName}`"
                    class="rounded-lg border border-default/70 px-2.5 py-2"
                    :style="{ marginLeft: `${Math.min(row.depth, 5) * 14}px` }"
                    :data-testid="`crafting-tree-node-${row.node.uniqueName}`"
                  >
                    <div class="flex flex-wrap items-center gap-2">
                      <CatalogImage
                        :src="row.node.imageUrl"
                        :alt="row.node.name"
                        class="size-8 shrink-0"
                        icon="i-lucide-box"
                      />
                      <span
                        class="min-w-0 flex-1 break-words text-sm"
                        :class="row.depth === 0 ? 'font-semibold text-highlighted' : 'text-toned'"
                      >
                        {{ row.node.name }}
                      </span>
                      <UBadge v-if="row.node.isPrime" color="warning" variant="soft" size="sm">
                        {{ t('crafting.calculator.primeBadge') }}
                      </UBadge>
                      <span class="font-mono text-xs tabular-nums text-highlighted">
                        ×{{ formatNumber(row.node.count) }}
                      </span>
                    </div>
                    <div
                      v-if="row.node.recipe"
                      class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-10 text-xs text-muted"
                    >
                      <span>
                        {{
                          t('crafting.calculator.treeCredits', {
                            count: formatNumber(row.node.recipe.credits),
                          })
                        }}
                      </span>
                      <span>
                        {{
                          t('crafting.calculator.treeTime', {
                            time: formatBuildTime(row.node.recipe.buildTime),
                          })
                        }}
                      </span>
                    </div>
                    <div v-else class="mt-1 pl-10 text-xs text-muted">
                      {{ t(`crafting.kinds.${row.node.kind}`) }}
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </UCard>
      </div>

      <UCard>
        <div v-if="targetsPending && !targetsData" class="space-y-3" data-testid="crafting-targets-loading">
          <p class="text-sm text-muted">{{ t('crafting.calculator.loading') }}</p>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="index in 9" :key="index" class="h-20 animate-pulse rounded-xl bg-elevated" />
          </div>
        </div>

        <div v-else-if="targetsError && !targetsData" class="space-y-4" data-testid="crafting-targets-error">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('crafting.calculator.loadFailedTitle')"
            :description="t('crafting.calculator.loadFailedDescription')"
          />
          <UButton variant="outline" color="neutral" @click="refetchTargets()">
            {{ t('common.retry') }}
          </UButton>
        </div>

        <template v-else-if="targetsData">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            <span class="font-medium text-highlighted" data-testid="crafting-targets-total">
              {{ t('crafting.calculator.resultCount', { total: targetsData.total }) }}
            </span>
          </div>

          <div
            v-if="targetsData.targets.length === 0"
            class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
            data-testid="crafting-targets-empty"
          >
            <p class="font-medium text-highlighted">{{ t('crafting.calculator.emptyTitle') }}</p>
            <p class="mt-1 text-sm text-muted">{{ t('crafting.calculator.emptyDescription') }}</p>
          </div>

          <div v-else class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button
              v-for="target in targetsData.targets"
              :key="target.id"
              type="button"
              class="flex items-start gap-3 rounded-xl border p-3 text-left transition-colors"
              :class="
                selectedId === target.id
                  ? 'border-primary bg-primary/5'
                  : 'border-default hover:border-primary/50'
              "
              :aria-pressed="selectedId === target.id"
              :data-testid="`crafting-target-card-${target.id}`"
              @click="openTarget(target.id)"
            >
              <CatalogImage
                :src="target.imageUrl"
                :alt="target.name"
                class="size-14 shrink-0"
                icon="i-lucide-hammer"
              />
              <span class="min-w-0 flex-1 space-y-1.5">
                <span class="flex flex-wrap items-center gap-1.5">
                  <span class="break-words text-sm font-medium leading-5 text-highlighted">
                    {{ target.name }}
                  </span>
                  <UBadge v-if="target.isPrime" color="warning" variant="soft" size="sm">
                    {{ t('crafting.calculator.primeBadge') }}
                  </UBadge>
                </span>
                <span class="flex flex-wrap items-center gap-1 text-xs text-muted">
                  <UBadge color="neutral" variant="soft" size="sm">{{ target.categoryName }}</UBadge>
                  <UBadge color="neutral" variant="soft" size="sm">{{ target.typeName }}</UBadge>
                  <span>{{ t('crafting.calculator.cardCredits', { count: formatNumber(target.credits) }) }}</span>
                  <span>{{ formatBuildTime(target.buildTime) }}</span>
                </span>
              </span>
            </button>
          </div>

          <DatabasePagination
            v-if="targetsData.targets.length > 0"
            class="mt-4"
            :page="page"
            :total-pages="targetsData.totalPages"
            @update:page="setPage"
          />
        </template>
      </UCard>
    </section>

    <section class="space-y-3" data-testid="crafting-plan-section">
      <div class="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 class="text-lg font-semibold text-highlighted">
            {{ t('crafting.sections.planTitle') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('crafting.sections.planDescription') }}
          </p>
        </div>
        <div v-if="displayGoals.length > 0" class="flex flex-wrap items-center gap-2">
          <UBadge color="primary" variant="soft" size="sm" data-testid="crafting-plan-active-count">
            {{ t('crafting.plan.activeCount', { count: activeGoalCount }) }}
          </UBadge>
          <UBadge color="neutral" variant="soft" size="sm">
            {{ t('crafting.plan.totalCount', { total: displayGoals.length }) }}
          </UBadge>
        </div>
      </div>
      <p class="text-xs text-muted">
        {{ user ? t('crafting.plan.accountHint') : t('crafting.plan.guestHint') }}
      </p>

      <UCard v-if="sessionPending || (user && serverGoalsPending && !serverGoals)">
        <div class="space-y-3" data-testid="crafting-goals-loading">
          <p class="text-sm text-muted">{{ t('common.loading') }}</p>
          <div v-for="index in 2" :key="index" class="h-20 animate-pulse rounded-xl bg-elevated" />
        </div>
      </UCard>

      <UCard v-else-if="user && serverGoalsError && !serverGoals">
        <div class="space-y-4" data-testid="crafting-goals-error">
          <UAlert
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="t('crafting.errors.loadGoalsFailed')"
          />
          <UButton variant="outline" color="neutral" size="sm" @click="refetchServerGoals()">
            {{ t('common.retry') }}
          </UButton>
        </div>
      </UCard>

      <template v-else>
        <div
          v-if="displayGoals.length === 0"
          class="rounded-2xl border border-dashed border-default bg-elevated/20 p-6 text-center"
          data-testid="crafting-goals-empty"
        >
          <p class="font-medium text-highlighted">{{ t('crafting.plan.emptyTitle') }}</p>
          <p class="mt-1 text-sm text-muted">{{ t('crafting.plan.emptyDescription') }}</p>
        </div>

        <ul v-else class="space-y-3" data-testid="crafting-goals-list">
          <li v-for="goal in displayGoals" :key="goal.id">
            <UCard :class="goal.status === 'done' ? 'opacity-70' : ''">
              <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div class="flex min-w-0 flex-1 items-start gap-3">
                  <CatalogImage
                    :src="goal.imageUrl"
                    :alt="goal.name"
                    class="size-12 shrink-0"
                    icon="i-lucide-hammer"
                  />
                  <div class="min-w-0 flex-1 space-y-1.5">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="break-words text-sm font-semibold text-highlighted">
                        {{ goal.name }}
                      </span>
                      <UBadge v-if="goal.isPrime" color="warning" variant="soft" size="sm">
                        {{ t('crafting.calculator.primeBadge') }}
                      </UBadge>
                      <UBadge v-if="goal.typeName" color="neutral" variant="soft" size="sm">
                        {{ goal.typeName }}
                      </UBadge>
                    </div>
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      :data-testid="`crafting-goal-view-${goal.id}`"
                      @click="openTarget(goal.targetId)"
                    >
                      <UIcon name="i-lucide-list-tree" class="size-3.5" />
                      {{ t('crafting.plan.openTarget') }}
                    </button>
                    <div
                      v-if="goal.status === 'crafting'"
                      class="mt-2 flex flex-wrap items-center gap-2"
                      data-testid="crafting-goal-timer"
                    >
                      <UBadge
                        :color="isGoalReady(goal) ? 'success' : 'info'"
                        variant="soft"
                        size="sm"
                        data-testid="crafting-goal-countdown"
                      >
                        {{ goalCountdownLabel(goal) }}
                      </UBadge>
                      <span v-if="goal.finishAt" class="text-xs text-muted">
                        {{ goalFinishLabel(goal) }}
                      </span>
                    </div>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2 sm:justify-end">
                  <div class="flex items-center gap-1">
                    <UButton
                      variant="outline"
                      color="neutral"
                      size="xs"
                      icon="i-lucide-minus"
                      :aria-label="t('crafting.plan.quantityDecrease')"
                      :disabled="goal.quantity <= 1 || isGoalPending(goal.id)"
                      :data-testid="`crafting-goal-dec-${goal.id}`"
                      @click="handleQuantity(goal, goal.quantity - 1)"
                    />
                    <input
                      type="number"
                      min="1"
                      max="999"
                      :value="goal.quantity"
                      :aria-label="t('crafting.plan.quantityLabel')"
                      :disabled="isGoalPending(goal.id)"
                      class="h-8 w-16 rounded-md border border-default bg-default px-2 text-center text-sm tabular-nums text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      :data-testid="`crafting-goal-qty-${goal.id}`"
                      @change="onQuantityChange(goal, $event)"
                    />
                    <UButton
                      variant="outline"
                      color="neutral"
                      size="xs"
                      icon="i-lucide-plus"
                      :aria-label="t('crafting.plan.quantityIncrease')"
                      :disabled="goal.quantity >= 999 || isGoalPending(goal.id)"
                      :data-testid="`crafting-goal-inc-${goal.id}`"
                      @click="handleQuantity(goal, goal.quantity + 1)"
                    />
                  </div>
                  <select
                    :value="goal.status"
                    :aria-label="t('crafting.plan.statusLabel')"
                    :disabled="isGoalPending(goal.id)"
                    class="h-8 rounded-md border border-default bg-default px-2 text-sm text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    :data-testid="`crafting-goal-status-${goal.id}`"
                    @change="onStatusChange(goal, $event)"
                  >
                    <option v-for="status in CRAFTING_GOAL_STATUSES" :key="status" :value="status">
                      {{ t(`crafting.plan.statuses.${status}`) }}
                    </option>
                  </select>
                  <UButton
                    v-if="goal.status !== 'crafting' && goal.status !== 'done'"
                    size="xs"
                    icon="i-lucide-hammer"
                    :loading="isGoalPending(goal.id)"
                    :data-testid="`crafting-goal-start-${goal.id}`"
                    @click="handleStartCrafting(goal)"
                  >
                    {{ t('crafting.plan.startCrafting') }}
                  </UButton>
                  <template v-if="goal.status === 'crafting'">
                    <UButton
                      variant="outline"
                      color="neutral"
                      size="xs"
                      icon="i-lucide-rotate-ccw"
                      :loading="isGoalPending(goal.id)"
                      :data-testid="`crafting-goal-reset-${goal.id}`"
                      @click="handleResetTimer(goal)"
                    >
                      {{ t('crafting.plan.resetTimer') }}
                    </UButton>
                    <UButton
                      size="xs"
                      color="success"
                      icon="i-lucide-circle-check"
                      :loading="isGoalPending(goal.id)"
                      :data-testid="`crafting-goal-finish-${goal.id}`"
                      @click="handleFinishCrafting(goal)"
                    >
                      {{ t('crafting.plan.finishCrafting') }}
                    </UButton>
                  </template>
                  <UButton
                    variant="ghost"
                    color="error"
                    size="xs"
                    icon="i-lucide-trash-2"
                    :aria-label="t('crafting.plan.deleteGoal')"
                    :disabled="isGoalPending(goal.id)"
                    :data-testid="`crafting-goal-delete-${goal.id}`"
                    @click="handleDeleteGoal(goal)"
                  />
                </div>
              </div>
            </UCard>
          </li>
        </ul>

        <UCard data-testid="crafting-plan-summary">
          <template #header>
            <h3 class="font-semibold text-highlighted">{{ t('crafting.plan.summaryTitle') }}</h3>
          </template>

          <div v-if="activeGoalCount === 0" class="text-sm text-muted" data-testid="crafting-plan-summary-empty">
            {{ t('crafting.plan.summaryEmpty') }}
          </div>
          <div v-else-if="summaryPending" class="text-sm text-muted" data-testid="crafting-plan-summary-loading">
            {{ t('crafting.plan.loadingPlan') }}
          </div>
          <div v-else-if="summaryError" class="space-y-3" data-testid="crafting-plan-summary-error">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="t('crafting.plan.loadPlanFailed')"
            />
            <UButton variant="outline" color="neutral" size="sm" @click="retrySummary()">
              {{ t('common.retry') }}
            </UButton>
          </div>
          <div v-else-if="summaryPlan" class="space-y-5" data-testid="crafting-plan-summary-content">
            <div class="grid gap-3 sm:grid-cols-3">
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-coins" class="size-4 text-primary" />
                  {{ t('crafting.calculator.summaryCredits') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-plan-credits">
                  {{ formatNumber(summaryPlan.credits) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-clock" class="size-4 text-info" />
                  {{ t('crafting.calculator.summarySerial') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-plan-serial">
                  {{ formatBuildTime(summaryPlan.buildTime) }}
                </p>
              </div>
              <div class="rounded-xl border border-default bg-elevated/30 p-3">
                <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <UIcon name="i-lucide-timer" class="size-4 text-success" />
                  {{ t('crafting.calculator.summaryParallel') }}
                </div>
                <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-plan-parallel">
                  {{ formatBuildTime(summaryPlan.parallelBuildTime) }}
                </p>
              </div>
            </div>

            <div>
              <h4 class="text-sm font-semibold text-highlighted">
                {{ t('crafting.calculator.materialsTitle', { count: summaryPlan.materials.length }) }}
              </h4>
              <p v-if="summaryPlan.materials.length === 0" class="mt-2 text-sm text-muted">
                {{ t('crafting.calculator.materialsEmpty') }}
              </p>
              <div v-else class="mt-2 grid gap-2 sm:grid-cols-2" data-testid="crafting-plan-materials">
                <div
                  v-for="material in summaryPlan.materials"
                  :key="material.uniqueName"
                  class="flex items-center justify-between gap-3 rounded-lg border border-default px-3 py-2 text-sm"
                >
                  <span class="min-w-0 break-words text-toned">{{ material.name }}</span>
                  <span class="shrink-0 font-mono text-xs tabular-nums text-highlighted">
                    ×{{ formatNumber(material.count) }}
                  </span>
                </div>
              </div>
            </div>

            <div v-if="summaryPlan.warnings.length" class="space-y-2" data-testid="crafting-plan-warnings">
              <h4 class="text-sm font-semibold text-highlighted">
                {{ t('crafting.calculator.warningsTitle') }}
              </h4>
              <UAlert
                v-for="warning in summaryPlan.warnings"
                :key="`${warning.code}-${warning.uniqueName}`"
                color="warning"
                variant="subtle"
                icon="i-lucide-triangle-alert"
                :title="warningLabel(warning)"
              />
            </div>
          </div>
        </UCard>
      </template>
    </section>
  </div>
</template>
