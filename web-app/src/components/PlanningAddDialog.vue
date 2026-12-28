<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  createCraftingGoal,
  craftingGoalsQueryKey,
  craftingTargetQueryKey,
  craftingTargetsQueryKey,
  fetchCraftingTarget,
  fetchCraftingTargets,
  type CraftingGoalStatus,
  type CraftingGoalsDto,
  type CraftingNotice,
  type CraftingTargetDetailDto,
} from '@/api/crafting'
import { getHttpStatus } from '@/api/http'
import {
  createMaterialGoal,
  fetchMaterialOptions,
  materialGoalsQueryKey,
  materialOptionsQueryKey,
  type MaterialGoalsDto,
  type MaterialOption,
} from '@/api/planning'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { useGuestCrafting } from '@/composables/useGuestCrafting'
import { useGuestMaterials } from '@/composables/useGuestMaterials'
import { useServerCrafting } from '@/composables/useServerCrafting'
import { useServerMaterials } from '@/composables/useServerMaterials'
import {
  addGuestCraftingGoal,
  canAddCraftingGoal,
  flattenCraftingTree,
  formatBuildSeconds,
  guestGoalInputFromTarget,
  MAX_ACTIVE_CRAFTING_GOALS,
} from '@/lib/crafting'
import {
  entityLinkTarget,
  formatDropChance,
  normalizeOptionalQuery,
  parsePageQuery,
} from '@/lib/database'
import { addGuestMaterialGoal, MAX_MATERIAL_AMOUNT } from '@/lib/planning'
import { usePreferencesStore } from '@/stores/preferences'

const props = withDefaults(
  defineProps<{
    initialTab?: 'crafting' | 'material'
  }>(),
  { initialTab: 'crafting' },
)

const open = defineModel<boolean>('open', { required: true })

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
const guestMaterials = useGuestMaterials()
const { data: serverGoals } = useServerCrafting(userId, apiLang)
const { data: serverMaterials } = useServerMaterials(userId, apiLang)

const serverGoalsKey = computed(() =>
  craftingGoalsQueryKey(preferences.realm, userId.value || 'anonymous', apiLang.value),
)
const serverMaterialsKey = computed(() =>
  materialGoalsQueryKey(preferences.realm, userId.value || 'anonymous', apiLang.value),
)

const tab = ref<'crafting' | 'material'>('crafting')
const isMobile = ref(false)
let mediaQuery: MediaQueryList | null = null

function onMediaChange(event: MediaQueryListEvent) {
  isMobile.value = event.matches
}

onMounted(() => {
  mediaQuery = window.matchMedia('(max-width: 1023px)')
  isMobile.value = mediaQuery.matches
  mediaQuery.addEventListener('change', onMediaChange)
})

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onMediaChange)
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  if (materialSearchTimer !== undefined) window.clearTimeout(materialSearchTimer)
})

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

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedCategory = computed(() => normalizeOptionalQuery(route.query.category))
const page = computed(() => parsePageQuery(route.query.page, 1))
const selectedId = computed(() => normalizeOptionalQuery(route.query.target) ?? '')

const resourceQueryText = computed(() => normalizeOptionalQuery(route.query.mq) ?? '')
const selectedResourceType = computed(() => normalizeOptionalQuery(route.query.mtype))
const resourcePage = computed(() => parsePageQuery(route.query.mpage, 1))

watch(
  open,
  (isOpen) => {
    if (isOpen) {
      tab.value = selectedId.value ? 'crafting' : props.initialTab
      return
    }
    if (normalizeOptionalQuery(route.query.target)) {
      updateQuery({ target: undefined })
    }
  },
  { immediate: true },
)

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
  enabled: computed(() => open.value),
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
  queryKey: computed(() => craftingTargetQueryKey(apiLang.value, selectedId.value)),
  queryFn: () => fetchCraftingTarget(apiLang.value, selectedId.value),
  enabled: computed(() => open.value && Boolean(selectedId.value)),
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

function openTarget(id: string) {
  if (searchTimer !== undefined) {
    window.clearTimeout(searchTimer)
    searchTimer = undefined
  }
  const pending = searchInput.value.trim()
  if (pending !== queryText.value) {
    updateQuery({ q: pending || undefined, page: undefined, target: id })
    return
  }
  updateQuery({ target: id })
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

const planGoals = computed<Array<{ targetId: string; status: CraftingGoalStatus }>>(() => {
  if (user.value) {
    return (serverGoals.value?.goals ?? []).map((goal) => ({
      targetId: goal.targetId,
      status: goal.status,
    }))
  }
  return guestCrafting.state.value.goals.map((goal) => ({
    targetId: goal.targetId,
    status: goal.status,
  }))
})

const planMaterials = computed(() => {
  if (user.value) return serverMaterials.value?.materials ?? []
  return guestMaterials.state.value.materials
})

const resourceIdsInPlan = computed(
  () => new Set(planMaterials.value.map((item) => item.resourceId)),
)

const currentTargetInPlan = computed(() => {
  const targetId = detail.value?.target.id
  if (!targetId) return false
  return planGoals.value.some((goal) => goal.targetId === targetId)
})

const addingTargetId = ref<string | null>(null)

async function handleAddTarget() {
  const target = detail.value?.target
  if (!target || addingTargetId.value) return
  if (currentTargetInPlan.value) {
    toast.add({
      title: t('crafting.calculator.addExisting'),
      color: 'info',
      icon: 'i-tabler-info-circle',
    })
    return
  }
  if (!canAddCraftingGoal(planGoals.value, target.id)) {
    toast.add({
      title: t('crafting.calculator.addLimit', { max: MAX_ACTIVE_CRAFTING_GOALS }),
      color: 'warning',
      icon: 'i-tabler-alert-triangle',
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
        icon: 'i-tabler-circle-check',
      })
    } catch {
      toast.add({
        title: t('crafting.calculator.addFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      addingTargetId.value = null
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

const materialSearchInput = ref(resourceQueryText.value)
let materialSearchTimer: number | undefined

watch(resourceQueryText, (value) => {
  if (value !== materialSearchInput.value.trim()) materialSearchInput.value = value
})

watch(materialSearchInput, (value) => {
  if (materialSearchTimer !== undefined) window.clearTimeout(materialSearchTimer)
  materialSearchTimer = window.setTimeout(() => {
    const next = value.trim()
    if (next !== resourceQueryText.value) {
      updateQuery({ mq: next || undefined, mpage: undefined })
    }
  }, 250)
})

function setResourceType(type: string) {
  updateQuery({ mtype: type === 'all' ? undefined : type, mpage: undefined })
}

function setResourcePage(next: number) {
  updateQuery({ mpage: next > 1 ? String(next) : undefined })
}

const {
  data: resourcesData,
  isPending: resourcesPending,
  isError: resourcesError,
  refetch: refetchResources,
} = useQuery({
  queryKey: computed(() =>
    materialOptionsQueryKey(apiLang.value, {
      q: resourceQueryText.value || undefined,
      type: selectedResourceType.value ?? undefined,
      page: resourcePage.value,
    }),
  ),
  queryFn: () =>
    fetchMaterialOptions(apiLang.value, {
      q: resourceQueryText.value || undefined,
      type: selectedResourceType.value ?? undefined,
      page: resourcePage.value,
    }),
  enabled: computed(() => open.value && tab.value === 'material'),
  staleTime: 5 * 60_000,
  placeholderData: keepPreviousData,
  retry: 1,
})

watch(
  () => resourcesData.value,
  (value) => {
    if (value && resourcePage.value > value.totalPages) {
      updateQuery({
        mpage: value.totalPages > 1 ? String(value.totalPages) : undefined,
      })
    }
  },
)

const resourceTypeOptions = computed(() => {
  const types = resourcesData.value?.types ?? []
  const total = types.reduce((sum, item) => sum + item.count, 0)
  return [
    { key: 'all', label: t('planning.addDialog.materialTypeAll'), count: total },
    ...types.map((item) => ({ key: item.key, label: item.name, count: item.count })),
  ]
})

const addingResourceId = ref<string | null>(null)
const materialQuantities = ref<Record<string, number>>({})

function maxQuantityForResource(resource: MaterialOption): number {
  return resource.craftingTargetId ? 999 : MAX_MATERIAL_AMOUNT
}

function materialQuantity(resource: MaterialOption): number {
  const value = materialQuantities.value[resource.id]
  const max = maxQuantityForResource(resource)
  return Number.isInteger(value) && (value ?? 0) >= 1 && (value ?? 0) <= max ? value! : 1
}

function setMaterialQuantity(resource: MaterialOption, next: number) {
  const max = maxQuantityForResource(resource)
  if (!Number.isInteger(next) || next < 1 || next > max) return
  materialQuantities.value = { ...materialQuantities.value, [resource.id]: next }
}

function onMaterialQuantityChange(resource: MaterialOption, event: Event) {
  const input = event.target as HTMLInputElement
  const next = Number(input.value)
  const max = maxQuantityForResource(resource)
  if (!Number.isInteger(next) || next < 1 || next > max) {
    input.value = String(materialQuantity(resource))
    toast.add({
      title: resource.craftingTargetId
        ? t('crafting.plan.quantityInvalid')
        : t('planning.materials.quantityInvalid'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
    return
  }
  setMaterialQuantity(resource, next)
}

function isCraftingResourceInPlan(resource: MaterialOption): boolean {
  if (!resource.craftingTargetId) return false
  return planGoals.value.some((goal) => goal.targetId === resource.craftingTargetId)
}

function isResourceInPlan(resource: MaterialOption): boolean {
  if (resource.craftingTargetId) return isCraftingResourceInPlan(resource)
  return resourceIdsInPlan.value.has(resource.id)
}

async function handleAddCraftingResource(resource: MaterialOption, quantity: number) {
  const targetId = resource.craftingTargetId
  if (!targetId || addingResourceId.value) return
  if (isCraftingResourceInPlan(resource)) {
    toast.add({
      title: t('crafting.calculator.addExisting'),
      color: 'info',
      icon: 'i-tabler-info-circle',
    })
    return
  }
  if (!canAddCraftingGoal(planGoals.value, targetId)) {
    toast.add({
      title: t('crafting.calculator.addLimit', { max: MAX_ACTIVE_CRAFTING_GOALS }),
      color: 'warning',
      icon: 'i-tabler-alert-triangle',
    })
    return
  }
  if (user.value) {
    addingResourceId.value = resource.id
    try {
      const result = await createCraftingGoal(apiLang.value, { targetId, quantity })
      queryClient.setQueryData<CraftingGoalsDto>(serverGoalsKey.value, (old) => {
        if (!old) return old
        return {
          ...old,
          goals: [...old.goals.filter((goal) => goal.id !== result.goal.id), result.goal],
        }
      })
      await queryClient.invalidateQueries({ queryKey: ['crafting', 'goals'] })
      toast.add({
        title: t('planning.addDialog.addCraftingSuccess'),
        color: 'success',
        icon: 'i-tabler-circle-check',
      })
    } catch {
      toast.add({
        title: t('planning.addDialog.addCraftingFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      addingResourceId.value = null
    }
    return
  }
  addingResourceId.value = resource.id
  try {
    const detailData = await fetchCraftingTarget(apiLang.value, targetId)
    guestCrafting.replace(
      addGuestCraftingGoal(guestCrafting.state.value, {
        ...guestGoalInputFromTarget(detailData.target),
        quantity,
      }),
    )
    toast.add({
      title: t('planning.addDialog.addCraftingSuccess'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
  } catch {
    toast.add({
      title: t('planning.addDialog.addCraftingFailed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    addingResourceId.value = null
  }
}

async function handleAddMaterial(resource: MaterialOption) {
  if (addingResourceId.value) return
  const quantity = materialQuantity(resource)
  if (resource.craftingTargetId) {
    await handleAddCraftingResource(resource, quantity)
    return
  }
  if (resourceIdsInPlan.value.has(resource.id)) {
    toast.add({
      title: t('planning.materials.addExisting'),
      color: 'info',
      icon: 'i-tabler-info-circle',
    })
    return
  }
  if (user.value) {
    addingResourceId.value = resource.id
    try {
      const result = await createMaterialGoal(apiLang.value, {
        resourceId: resource.id,
        quantity,
      })
      queryClient.setQueryData<MaterialGoalsDto>(serverMaterialsKey.value, (old) => {
        if (!old) return old
        return {
          ...old,
          materials: [
            ...old.materials.filter((item) => item.id !== result.material.id),
            result.material,
          ],
        }
      })
      await queryClient.invalidateQueries({ queryKey: ['planning', 'materials'] })
      toast.add({
        title: t('planning.materials.addSuccess'),
        color: 'success',
        icon: 'i-tabler-circle-check',
      })
    } catch {
      toast.add({
        title: t('planning.materials.addFailed'),
        color: 'error',
        icon: 'i-tabler-alert-circle',
      })
    } finally {
      addingResourceId.value = null
    }
    return
  }
  guestMaterials.replace(
    addGuestMaterialGoal(guestMaterials.state.value, {
      resourceId: resource.id,
      uniqueName: resource.uniqueName,
      nameEn: resource.nameEn,
      nameZh: resource.nameZh,
      typeNameEn: resource.typeNameEn,
      typeNameZh: resource.typeNameZh,
      imageUrl: resource.imageUrl,
      dropCount: resource.dropCount,
      source: resource.source,
      craftingTargetId: resource.craftingTargetId,
      quantity,
    }),
  )
  toast.add({
    title: t('planning.materials.addSuccess'),
    color: 'success',
    icon: 'i-tabler-circle-check',
  })
}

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

function warningLabel(warning: CraftingNotice): string {
  return t(`crafting.warnings.${warning.code}`, {
    name: warning.name,
    count: formatNumber(warning.count),
  })
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('planning.addDialog.title')"
    :description="t('planning.addDialog.description')"
    :fullscreen="isMobile"
    :ui="{ content: 'sm:max-w-5xl' }"
  >
    <template #body>
      <div
        class="flex flex-col overflow-hidden"
        :class="isMobile ? 'h-[calc(100dvh-7rem)]' : 'max-h-[72vh]'"
        data-testid="planning-add-dialog"
      >
        <div class="flex shrink-0 border-b border-default" role="tablist">
          <button
            type="button"
            role="tab"
            class="flex flex-1 items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors"
            :class="
              tab === 'crafting'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-highlighted'
            "
            :aria-selected="tab === 'crafting'"
            data-testid="planning-add-tab-crafting"
            @click="tab = 'crafting'"
          >
            <UIcon name="i-tabler-hammer" class="size-4" />
            {{ t('planning.addDialog.tabs.crafting') }}
          </button>
          <button
            type="button"
            role="tab"
            class="flex flex-1 items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors"
            :class="
              tab === 'material'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-highlighted'
            "
            :aria-selected="tab === 'material'"
            data-testid="planning-add-tab-material"
            @click="tab = 'material'"
          >
            <UIcon name="i-tabler-packages" class="size-4" />
            {{ t('planning.addDialog.tabs.material') }}
          </button>
        </div>

        <div v-if="tab === 'crafting'" class="flex min-h-0 flex-1 flex-col">
          <div class="shrink-0 space-y-3 pb-3 pt-3">
          <div class="w-full sm:max-w-md">
            <label for="planning-crafting-search" class="mb-1 block text-xs font-medium text-muted">
              {{ t('crafting.calculator.searchLabel') }}
            </label>
            <UInput
              id="planning-crafting-search"
              v-model="searchInput"
              :placeholder="t('crafting.calculator.searchPlaceholder')"
              icon="i-tabler-search"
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
          <div class="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 pt-3">
          <div v-if="selectedId" class="scroll-mt-20" data-testid="crafting-target-detail">
            <UCard>
              <template #header>
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex min-w-0 items-start gap-3">
                    <CatalogImage
                      v-if="detail"
                      :src="detail.target.imageUrl"
                      :alt="detail.target.name"
                      class="size-14 shrink-0"
                      icon="i-tabler-hammer"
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
                      {{ t('planning.addDialog.tabs.crafting') }}
                    </div>
                  </div>
                  <div class="flex shrink-0 flex-wrap items-center gap-1.5">
                    <UButton
                      v-if="detail && detail.tree.entity"
                      :to="entityLinkTarget(detail.tree.entity)"
                      variant="outline"
                      color="neutral"
                      size="sm"
                      icon="i-tabler-external-link"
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
                      :icon="currentTargetInPlan ? 'i-tabler-check' : 'i-tabler-list-details'"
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
                      icon="i-tabler-x"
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
                  icon="i-tabler-alert-circle"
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
                      <UIcon name="i-tabler-coins" class="size-4 text-primary" />
                      {{ t('crafting.calculator.summaryCredits') }}
                    </div>
                    <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-credits">
                      {{ formatNumber(detail.plan.credits) }}
                    </p>
                  </div>
                  <div class="rounded-xl border border-default bg-elevated/30 p-3">
                    <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                      <UIcon name="i-tabler-clock" class="size-4 text-info" />
                      {{ t('crafting.calculator.summarySerial') }}
                    </div>
                    <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-serial">
                      {{ formatBuildTime(detail.plan.buildTime) }}
                    </p>
                  </div>
                  <div class="rounded-xl border border-default bg-elevated/30 p-3">
                    <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                      <UIcon name="i-tabler-hourglass" class="size-4 text-success" />
                      {{ t('crafting.calculator.summaryParallel') }}
                    </div>
                    <p class="mt-1.5 text-lg font-semibold tabular-nums text-highlighted" data-testid="crafting-detail-parallel">
                      {{ formatBuildTime(detail.plan.parallelBuildTime) }}
                    </p>
                  </div>
                  <div class="rounded-xl border border-default bg-elevated/30 p-3">
                    <div class="flex items-center gap-1.5 text-xs font-medium text-muted">
                      <UIcon name="i-tabler-packages" class="size-4 text-warning" />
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
                    icon="i-tabler-alert-triangle"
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
                          icon="i-tabler-box"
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
                            :to="{ name: 'codex-items', query: { tab: 'drops', dropQ: material.name } }"
                            variant="ghost"
                            color="primary"
                            size="xs"
                            icon="i-tabler-search"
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
                    :icon="showTree ? 'i-tabler-chevron-up' : 'i-tabler-chevron-down'"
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
                            icon="i-tabler-box"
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
                icon="i-tabler-alert-circle"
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
                    icon="i-tabler-hammer"
                  />
                  <span class="min-w-0 flex-1 space-y-1.5">
                    <span class="flex flex-wrap items-center gap-1.5">
                      <span class="break-words text-sm font-medium leading-5 text-highlighted">
                        {{ target.name }}
                      </span>
                      <UBadge v-if="target.isPrime" color="warning" variant="soft" size="sm">
                        {{ t('crafting.calculator.primeBadge') }}
                      </UBadge>
                      <UBadge v-if="planGoals.some((goal) => goal.targetId === target.id)" color="success" variant="soft" size="sm">
                        {{ t('crafting.calculator.addedToPlan') }}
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
          </div>
        </div>

        <div v-else class="flex min-h-0 flex-1 flex-col" data-testid="planning-add-material-panel">
          <div class="shrink-0 space-y-3 pb-3 pt-3">
          <div class="w-full sm:max-w-md">
            <label for="planning-material-search" class="mb-1 block text-xs font-medium text-muted">
              {{ t('planning.addDialog.materialSearchLabel') }}
            </label>
            <UInput
              id="planning-material-search"
              v-model="materialSearchInput"
              :placeholder="t('planning.addDialog.materialSearchPlaceholder')"
              icon="i-tabler-search"
              class="w-full"
              size="lg"
              autocomplete="off"
              data-testid="planning-material-search"
            />
          </div>
          <div class="flex flex-wrap items-center gap-1.5" role="group">
            <UButton
              v-for="option in resourceTypeOptions"
              :key="option.key"
              size="sm"
              :variant="(selectedResourceType ?? 'all') === option.key ? 'solid' : 'outline'"
              :color="(selectedResourceType ?? 'all') === option.key ? 'primary' : 'neutral'"
              :aria-pressed="(selectedResourceType ?? 'all') === option.key"
              :data-testid="`planning-material-type-${option.key}`"
              @click="setResourceType(option.key)"
            >
              {{ option.label }}
              <span class="ml-1 text-[11px] opacity-70">{{ option.count }}</span>
            </UButton>
          </div>

          </div>
          <div class="min-h-0 flex-1 overflow-y-auto pr-1 pt-3">
          <UCard>
            <div v-if="resourcesPending && !resourcesData" class="space-y-3" data-testid="planning-materials-loading">
              <p class="text-sm text-muted">{{ t('planning.addDialog.materialLoading') }}</p>
              <div class="grid gap-3 sm:grid-cols-2">
                <div v-for="index in 6" :key="index" class="h-16 animate-pulse rounded-xl bg-elevated" />
              </div>
            </div>

            <div v-else-if="resourcesError && !resourcesData" class="space-y-4" data-testid="planning-materials-error">
              <UAlert
                color="error"
                variant="subtle"
                icon="i-tabler-alert-circle"
                :title="t('planning.addDialog.materialLoadFailedTitle')"
                :description="t('planning.addDialog.materialLoadFailedDescription')"
              />
              <UButton variant="outline" color="neutral" @click="refetchResources()">
                {{ t('common.retry') }}
              </UButton>
            </div>

            <template v-else-if="resourcesData">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                <span class="font-medium text-highlighted" data-testid="planning-materials-total">
                  {{ t('planning.addDialog.materialResultCount', { total: resourcesData.total }) }}
                </span>
              </div>

              <div
                v-if="resourcesData.items.length === 0"
                class="mt-4 rounded-xl border border-dashed border-default p-6 text-center"
                data-testid="planning-materials-empty"
              >
                <p class="font-medium text-highlighted">{{ t('planning.addDialog.materialEmptyTitle') }}</p>
                <p class="mt-1 text-sm text-muted">{{ t('planning.addDialog.materialEmptyDescription') }}</p>
              </div>

              <ul v-else class="mt-4 grid gap-3 sm:grid-cols-2">
                <li
                  v-for="resource in resourcesData.items"
                  :key="resource.id"
                  class="flex flex-col gap-3 rounded-xl border border-default p-3 sm:flex-row sm:items-center"
                  :data-testid="`planning-material-card-${resource.id}`"
                >
                  <div class="flex min-w-0 flex-1 items-start gap-3">
                    <CatalogImage
                      :src="resource.imageUrl"
                      :alt="resource.name"
                      class="size-12 shrink-0"
                      icon="i-tabler-packages"
                    />
                    <div class="min-w-0 flex-1 space-y-1">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="break-words text-sm font-medium leading-5 text-highlighted">
                          {{ resource.name }}
                        </span>
                        <UBadge color="neutral" variant="soft" size="sm">
                          {{ resource.typeName }}
                        </UBadge>
                        <UBadge
                          v-if="resource.craftingTargetId"
                          color="warning"
                          variant="soft"
                          size="sm"
                          :data-testid="`planning-material-craftable-${resource.id}`"
                        >
                          {{ t('planning.addDialog.craftableBadge') }}
                        </UBadge>
                      </div>
                      <p v-if="resource.craftingTargetId" class="text-xs text-warning">
                        {{ t('planning.addDialog.craftableHint') }}
                      </p>
                      <p class="text-xs text-muted">
                        {{
                          resource.dropCount > 0
                            ? t('planning.materials.dropCount', { count: resource.dropCount })
                            : t('crafting.calculator.materialNoDrops')
                        }}
                      </p>
                    </div>
                  </div>
                  <div class="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    <div class="flex items-center gap-1">
                      <UButton
                        variant="outline"
                        color="neutral"
                        size="xs"
                        icon="i-tabler-minus"
                        :aria-label="t('crafting.plan.quantityDecrease')"
                        :disabled="materialQuantity(resource) <= 1 || addingResourceId !== null"
                        :data-testid="`planning-material-qty-dec-${resource.id}`"
                        @click="setMaterialQuantity(resource, materialQuantity(resource) - 1)"
                      />
                      <input
                        type="number"
                        min="1"
                        :max="maxQuantityForResource(resource)"
                        :value="materialQuantity(resource)"
                        :aria-label="t('crafting.plan.quantityLabel')"
                        :disabled="addingResourceId !== null"
                        class="h-8 w-20 rounded-md border border-default bg-default px-2 text-center text-sm tabular-nums text-highlighted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                        :data-testid="`planning-material-qty-${resource.id}`"
                        @change="onMaterialQuantityChange(resource, $event)"
                      />
                      <UButton
                        variant="outline"
                        color="neutral"
                        size="xs"
                        icon="i-tabler-plus"
                        :aria-label="t('crafting.plan.quantityIncrease')"
                        :disabled="
                          materialQuantity(resource) >= maxQuantityForResource(resource) ||
                          addingResourceId !== null
                        "
                        :data-testid="`planning-material-qty-inc-${resource.id}`"
                        @click="setMaterialQuantity(resource, materialQuantity(resource) + 1)"
                      />
                    </div>
                    <UButton
                      size="xs"
                      :variant="isResourceInPlan(resource) ? 'outline' : 'solid'"
                      :color="isResourceInPlan(resource) ? 'neutral' : 'primary'"
                      :icon="
                        isResourceInPlan(resource)
                          ? 'i-tabler-check'
                          : resource.craftingTargetId
                            ? 'i-tabler-hammer'
                            : 'i-tabler-list-details'
                      "
                      :loading="addingResourceId === resource.id"
                      :disabled="isResourceInPlan(resource) || addingResourceId !== null"
                      :data-testid="`planning-add-material-${resource.id}`"
                      @click="handleAddMaterial(resource)"
                    >
                      {{
                        isResourceInPlan(resource)
                          ? resource.craftingTargetId
                            ? t('planning.addDialog.addedCraftingPlan')
                            : t('planning.addDialog.addedMaterial')
                          : addingResourceId === resource.id
                            ? resource.craftingTargetId
                              ? t('planning.addDialog.addingCraftingPlan')
                              : t('planning.addDialog.addingMaterial')
                            : resource.craftingTargetId
                              ? t('planning.addDialog.addCraftingPlan')
                              : t('planning.addDialog.addMaterial')
                      }}
                    </UButton>
                  </div>
                </li>
              </ul>

              <DatabasePagination
                v-if="resourcesData.items.length > 0"
                class="mt-4"
                :page="resourcePage"
                :total-pages="resourcesData.totalPages"
                @update:page="setResourcePage"
              />
            </template>
          </UCard>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
