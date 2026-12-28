<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  createCraftingGoal,
  deleteCraftingGoal,
  fetchCraftingGoals,
  fetchCraftingTarget,
  fetchCraftingTargets,
  updateCraftingGoal,
  type CraftingGoalPatch,
  type CraftingGoalStatus,
  type CraftingMaterial,
  type CraftingTargetSummary,
} from '@/api/crafting'
import { consumeMaterialInventory, fetchMaterialInventory } from '@/api/planning'
import { getApiErrorMessage } from '@/api/http'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import { useGuestPlanningStore } from '@/stores/guestPlanning'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()
const guest = useGuestPlanningStore()

const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const realm = computed(() => preferences.realm)
const now = ref(Date.now())
let timer: number | undefined
onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})

interface RealGoal {
  id: string
  targetId: string
  quantity: number
  status: CraftingGoalStatus
  startedAt: string | null
  finishAt: string | null
  target: CraftingTargetSummary
  materials: CraftingMaterial[]
}

const goalsQuery = useQuery({
  queryKey: computed(() => [
    'crafting-goals',
    realm.value,
    session.user?.id ?? 'guest',
    lang.value,
  ]),
  queryFn: () => fetchCraftingGoals(lang.value, realm.value),
  enabled: computed(() => session.signedIn),
})
const inventoryQuery = useQuery({
  queryKey: computed(() => ['material-inventory', realm.value, session.user?.id ?? 'guest']),
  queryFn: () => fetchMaterialInventory(realm.value),
  enabled: computed(() => session.signedIn),
})

const goals = computed<RealGoal[]>(() =>
  session.signedIn ? (goalsQuery.data.value?.goals ?? []) : guest.craftingGoals,
)
const inventoryMap = computed(() => {
  const map = new Map<string, number>()
  const items = session.signedIn
    ? (inventoryQuery.data.value?.items ?? []).map((item) => ({
        uniqueName: item.uniqueName,
        quantity: item.quantity,
      }))
    : guest.inventory
  for (const item of items) map.set(item.uniqueName, item.quantity)
  return map
})

const statusKeys: CraftingGoalStatus[] = ['planned', 'farming', 'crafting', 'done']
function statusLabel(status: CraftingGoalStatus): string {
  return t(`planning.${status}`)
}
function statusItems() {
  return statusKeys.map((status) => ({ value: status, label: statusLabel(status) }))
}

function remainingText(goal: RealGoal): string {
  if (!goal.finishAt) return ''
  const ms = Date.parse(goal.finishAt) - now.value
  if (!Number.isFinite(ms)) return ''
  if (ms <= 0) return t('planning.readyToCraft')
  const total = Math.ceil(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) return `${hours}${t('planning.hours')} ${minutes}${t('planning.minutes')}`
  return `${minutes}${t('planning.minutes')} ${seconds}${t('planning.seconds')}`
}

function materialShortage(material: CraftingMaterial): number {
  return Math.max(0, material.count - (inventoryMap.value.get(material.uniqueName) ?? 0))
}
function goalReady(goal: RealGoal): boolean {
  return goal.materials.every((material) => materialShortage(material) === 0)
}

function buildTimeMs(goal: RealGoal): number {
  const seconds = goal.target.buildTime > 0 ? goal.target.buildTime : 0
  return seconds * 1000 * Math.max(1, goal.quantity)
}

async function refreshAll() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['crafting-goals'] }),
    queryClient.invalidateQueries({ queryKey: ['material-inventory'] }),
  ])
}

async function changeStatus(goal: RealGoal, status: CraftingGoalStatus) {
  try {
    if (!session.signedIn) {
      const patch: Partial<RealGoal> = { status }
      if (status === 'planned') {
        patch.startedAt = null
        patch.finishAt = null
      } else if (status === 'crafting') {
        patch.startedAt = goal.startedAt ?? new Date().toISOString()
        patch.finishAt = goal.finishAt ?? new Date(Date.now() + buildTimeMs(goal)).toISOString()
      } else if (status === 'farming') {
        patch.finishAt = null
      }
      guest.patchCrafting(goal.id, patch)
      return
    }
    const patch: CraftingGoalPatch = { status }
    if (status === 'planned') patch.finishAt = null
    else if (status === 'crafting')
      patch.finishAt = goal.finishAt ?? new Date(Date.now() + buildTimeMs(goal)).toISOString()
    else if (status === 'farming') patch.finishAt = null
    await updateCraftingGoal(lang.value, goal.id, patch)
    await refreshAll()
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

async function startCrafting(goal: RealGoal) {
  if (!goalReady(goal)) {
    toast.add({
      color: 'warning',
      title: t('planning.missingMaterials', {
        count: goal.materials.filter((m) => materialShortage(m) > 0).length,
      }),
    })
    return
  }
  try {
    if (session.signedIn) {
      const consume = goal.materials
        .filter((m) => m.count > 0)
        .map((m) => ({ uniqueName: m.uniqueName, count: m.count }))
      if (consume.length) await consumeMaterialInventory(consume, realm.value)
    } else {
      for (const material of goal.materials) {
        const have = inventoryMap.value.get(material.uniqueName) ?? 0
        guest.setInventory(material.uniqueName, Math.max(0, have - material.count))
      }
    }
    await changeStatus(goal, 'crafting')
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

async function removeGoal(goal: RealGoal) {
  try {
    if (!session.signedIn) {
      guest.removeCrafting(goal.id)
      return
    }
    await deleteCraftingGoal(lang.value, goal.id)
    await refreshAll()
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

// ---------- Add target modal ----------
const addOpen = ref(false)
const targetSearch = ref('')
const appliedSearch = ref('')
const targetCategory = ref('__all__')
const targetPage = ref(1)
const addingId = ref<string | null>(null)
let searchTimer: number | undefined
watch(targetSearch, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedSearch.value = value.trim()
    targetPage.value = 1
  }, 300)
})
watch(targetCategory, () => {
  targetPage.value = 1
})

const targetsQuery = useQuery({
  queryKey: computed(() => [
    'crafting-targets',
    realm.value,
    lang.value,
    appliedSearch.value,
    targetCategory.value,
    targetPage.value,
    addOpen.value,
  ]),
  queryFn: () =>
    fetchCraftingTargets(lang.value, {
      q: appliedSearch.value || undefined,
      category: targetCategory.value === '__all__' ? undefined : targetCategory.value,
      page: targetPage.value,
    }),
  enabled: computed(() => addOpen.value),
})
const categoryOptions = computed(() => [
  { value: '__all__', label: t('library.categoryAll') },
  ...(targetsQuery.data.value?.categories ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])

function openAdd() {
  addOpen.value = true
  targetPage.value = 1
}

async function addTarget(target: CraftingTargetSummary) {
  addingId.value = target.id
  try {
    if (session.signedIn) {
      await createCraftingGoal(lang.value, { realm: realm.value, targetId: target.id, quantity: 1 })
      await refreshAll()
    } else {
      const detail = await fetchCraftingTarget(lang.value, target.id)
      guest.addCrafting(detail, 1)
    }
    toast.add({ color: 'success', title: t('planning.addSuccess'), description: target.name })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  } finally {
    addingId.value = null
  }
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="text-sm font-semibold text-highlighted">{{ t('planning.craftingTitle') }}</h3>
        <UBadge color="neutral" variant="soft" size="sm">{{ goals.length }}</UBadge>
      </div>
      <UButton size="sm" variant="outline" icon="i-tabler-plus" @click="openAdd">
        {{ t('planning.addCrafting') }}
      </UButton>
    </div>

    <LoadingBlock
      v-if="goalsQuery.isPending.value && session.signedIn"
      compact
      :label="t('common.loading')" />
    <ErrorBlock
      v-else-if="goalsQuery.isError.value"
      compact
      :message="getApiErrorMessage(goalsQuery.error.value)"
      @retry="goalsQuery.refetch()" />
    <div
      v-else-if="!goals.length"
      class="rounded-xl border border-dashed border-default bg-elevated/20 px-4 py-2">
      <EmptyState compact icon="i-tabler-hammer" :title="t('planning.craftingEmpty')">
        <UButton size="sm" icon="i-tabler-plus" @click="openAdd">
          {{ t('planning.addCrafting') }}
        </UButton>
      </EmptyState>
    </div>
    <div v-else class="space-y-2.5">
      <div
        v-for="goal in goals"
        :key="goal.id"
        class="rounded-xl border border-default bg-elevated/25 p-3">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div class="flex min-w-0 flex-1 items-start gap-3">
            <div
              class="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-default/60">
              <img
                v-if="goal.target.imageUrl"
                :src="goal.target.imageUrl"
                alt=""
                class="size-full object-contain" />
              <UIcon v-else name="i-tabler-hammer" class="size-5 text-muted" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="truncate text-sm font-semibold text-default">
                  {{ goal.target.name }}
                </span>
                <UBadge size="sm" color="primary" variant="subtle">×{{ goal.quantity }}</UBadge>
                <UBadge v-if="goal.target.isPrime" size="sm" color="warning" variant="subtle">
                  Prime
                </UBadge>
                <UBadge size="sm" :color="goalReady(goal) ? 'success' : 'neutral'" variant="subtle">
                  {{
                    goalReady(goal)
                      ? t('planning.enough')
                      : t('planning.missingMaterials', {
                          count: goal.materials.filter((m) => materialShortage(m) > 0).length,
                        })
                  }}
                </UBadge>
              </div>
              <div
                class="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted">
                <span>
                  {{ t('planning.creditsCost') }} {{ goal.target.credits.toLocaleString() }}
                </span>
                <span>
                  {{ t('planning.craftingTime') }}
                  {{ Math.round((goal.target.buildTime || 0) / 60) }}m
                </span>
                <span
                  v-if="goal.status === 'crafting' && goal.finishAt"
                  class="font-mono text-primary">
                  {{ remainingText(goal) }}
                </span>
              </div>
            </div>
          </div>
          <div class="flex shrink-0 flex-wrap items-center gap-1.5 sm:justify-end">
            <USelect
              :model-value="goal.status"
              :items="statusItems()"
              size="xs"
              class="w-28"
              @update:model-value="changeStatus(goal, $event as CraftingGoalStatus)" />
            <UButton
              v-if="goal.status === 'crafting'"
              size="xs"
              color="success"
              variant="subtle"
              @click="changeStatus(goal, 'done')">
              {{ t('planning.finishCrafting') }}
            </UButton>
            <UButton
              v-else-if="goal.status === 'planned'"
              size="xs"
              :disabled="!goalReady(goal)"
              @click="startCrafting(goal)">
              {{ t('planning.startCrafting') }}
            </UButton>
            <UButton
              v-else-if="goal.status === 'farming'"
              size="xs"
              color="neutral"
              variant="subtle"
              @click="changeStatus(goal, 'planned')">
              {{ t('planning.resetCrafting') }}
            </UButton>
            <UButton
              v-else
              size="xs"
              color="neutral"
              variant="subtle"
              @click="changeStatus(goal, 'planned')">
              {{ t('planning.markUndone') }}
            </UButton>
            <UButton
              icon="i-tabler-trash"
              size="xs"
              color="neutral"
              variant="ghost"
              :title="t('planning.deleteGoal')"
              @click="removeGoal(goal)" />
          </div>
        </div>
        <div
          v-if="goal.materials.length"
          class="mt-2.5 flex flex-wrap gap-1.5 border-t border-default/60 pt-2.5">
          <span
            v-for="material in goal.materials"
            :key="material.uniqueName"
            class="flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px]"
            :class="
              materialShortage(material) === 0
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                : 'border-default bg-default/50 text-muted'
            ">
            <img
              v-if="material.imageUrl"
              :src="material.imageUrl"
              alt=""
              class="size-4 object-contain"
              loading="lazy" />
            <span class="text-default">{{ material.name }}</span>
            <span class="tabular-nums">
              {{ inventoryMap.get(material.uniqueName) ?? 0 }}/{{ material.count }}
            </span>
          </span>
        </div>
      </div>
    </div>

    <UModal
      v-model:open="addOpen"
      :title="t('planning.addCrafting')"
      :ui="{ content: 'max-w-3xl' }">
      <template #body>
        <div class="flex items-center gap-2">
          <UInput
            v-model="targetSearch"
            icon="i-tabler-search"
            size="sm"
            class="w-64"
            :placeholder="t('planning.searchTarget')" />
          <USelect v-model="targetCategory" :items="categoryOptions" size="sm" class="w-44" />
          <span class="ml-auto text-[11px] text-muted">
            {{ t('common.total', { total: targetsQuery.data.value?.total ?? 0 }) }}
          </span>
        </div>
        <LoadingBlock v-if="targetsQuery.isPending.value" compact :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="targetsQuery.isError.value"
          compact
          :message="getApiErrorMessage(targetsQuery.error.value)"
          @retry="targetsQuery.refetch()" />
        <EmptyState
          v-else-if="!targetsQuery.data.value?.targets.length"
          compact
          icon="i-tabler-hammer"
          :title="t('planning.searchEmpty')" />
        <div v-else class="wf-scroll mt-2 max-h-[420px] overflow-y-auto pr-1">
          <div class="grid grid-cols-2 gap-2">
            <div
              v-for="target in targetsQuery.data.value.targets"
              :key="target.id"
              class="flex items-center gap-2.5 rounded-lg border border-default bg-elevated/35 px-2.5 py-2">
              <div
                class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
                <img
                  v-if="target.imageUrl"
                  :src="target.imageUrl"
                  alt=""
                  class="size-full object-contain"
                  loading="lazy" />
                <UIcon v-else name="i-tabler-hammer" class="size-4 text-muted" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-medium text-default">{{ target.name }}</div>
                <div class="mt-0.5 truncate text-[10px] text-muted">
                  {{ target.categoryName }} · {{ target.credits.toLocaleString() }} cr ·
                  {{ Math.round((target.buildTime || 0) / 60) }}m
                </div>
              </div>
              <UButton size="xs" :loading="addingId === target.id" @click="addTarget(target)">
                {{ t('planning.addToPlan') }}
              </UButton>
            </div>
          </div>
          <PaginationBar
            :page="targetsQuery.data.value.page"
            :total-pages="targetsQuery.data.value.totalPages"
            :total="targetsQuery.data.value.total"
            @update:page="targetPage = $event" />
        </div>
      </template>
    </UModal>
  </div>
</template>
