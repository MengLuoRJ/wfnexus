<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  createMaterialGoal,
  deleteMaterialGoal,
  fetchMaterialGoals,
  fetchMaterialInventory,
  fetchMaterialOptions,
  updateMaterialGoal,
  updateMaterialInventory,
  type MaterialGoalPatch,
  type MaterialOption,
} from '@/api/planning'
import { fetchCraftingGoals } from '@/api/crafting'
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

interface RealMaterialGoal {
  id: string
  resourceId: string
  quantity: number
  progress: number
  completed: boolean
  resource: MaterialOption
}

const goalsQuery = useQuery({
  queryKey: computed(() => [
    'material-goals',
    realm.value,
    session.user?.id ?? 'guest',
    lang.value,
  ]),
  queryFn: () => fetchMaterialGoals(lang.value, realm.value),
  enabled: computed(() => session.signedIn),
})
const inventoryQuery = useQuery({
  queryKey: computed(() => ['material-inventory', realm.value, session.user?.id ?? 'guest']),
  queryFn: () => fetchMaterialInventory(realm.value),
  enabled: computed(() => session.signedIn),
})
const craftingQuery = useQuery({
  queryKey: computed(() => [
    'crafting-goals',
    realm.value,
    session.user?.id ?? 'guest',
    lang.value,
  ]),
  queryFn: () => fetchCraftingGoals(lang.value, realm.value),
  enabled: computed(() => session.signedIn),
})

const materialGoals = computed<RealMaterialGoal[]>(() =>
  session.signedIn ? (goalsQuery.data.value?.materials ?? []) : guest.materialGoals,
)

interface InventoryRow {
  uniqueName: string
  name: string
  imageUrl: string | null
  required: number
  collected: number
  original: number
}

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

const rows = ref<InventoryRow[]>([])
const dirty = ref(false)

function buildRows(): InventoryRow[] {
  const map = new Map<
    string,
    { uniqueName: string; name: string; imageUrl: string | null; required: number }
  >()
  const add = (uniqueName: string, name: string, imageUrl: string | null, required: number) => {
    const existing = map.get(uniqueName)
    if (existing) existing.required += required
    else map.set(uniqueName, { uniqueName, name, imageUrl, required })
  }
  for (const goal of materialGoals.value)
    add(goal.resource.uniqueName, goal.resource.name, goal.resource.imageUrl, goal.quantity)
  const craftingGoals = session.signedIn
    ? (craftingQuery.data.value?.goals ?? [])
    : guest.craftingGoals
  for (const goal of craftingGoals) {
    for (const material of goal.materials)
      add(material.uniqueName, material.name, material.imageUrl, material.count)
  }
  const inventoryItems = session.signedIn
    ? (inventoryQuery.data.value?.items ?? []).map((item) => ({
        uniqueName: item.uniqueName,
        quantity: item.quantity,
      }))
    : guest.inventory
  for (const item of inventoryItems) {
    if (!map.has(item.uniqueName)) {
      const related = (
        craftingGoals as Array<{
          materials: Array<{ uniqueName: string; name: string; imageUrl: string | null }>
        }>
      )
        .flatMap((goal) => goal.materials)
        .find((material) => material.uniqueName === item.uniqueName)
      map.set(item.uniqueName, {
        uniqueName: item.uniqueName,
        name: related?.name ?? item.uniqueName.split('/').pop() ?? item.uniqueName,
        imageUrl: related?.imageUrl ?? null,
        required: 0,
      })
    }
  }
  return [...map.values()]
    .map((entry) => {
      const collected = inventoryMap.value.get(entry.uniqueName) ?? 0
      return { ...entry, collected, original: collected }
    })
    .sort((a, b) => Number(b.required > 0) - Number(a.required > 0) || a.name.localeCompare(b.name))
}

watch(
  [materialGoals, inventoryMap, craftingQuery.data],
  () => {
    rows.value = buildRows()
    dirty.value = false
  },
  { immediate: true, deep: true },
)

function onCollectedInput(row: InventoryRow, value: string | number) {
  const parsed = Number(value)
  row.collected = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0
  dirty.value = rows.value.some((entry) => entry.collected !== entry.original)
}

async function refreshAll() {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['material-goals'] }),
    queryClient.invalidateQueries({ queryKey: ['material-inventory'] }),
    queryClient.invalidateQueries({ queryKey: ['crafting-goals'] }),
  ])
}

async function saveInventory() {
  try {
    if (session.signedIn) {
      const items = rows.value.map((row) => ({
        uniqueName: row.uniqueName,
        quantity: row.collected,
      }))
      await updateMaterialInventory(items, realm.value)
      await refreshAll()
    } else {
      for (const row of rows.value) guest.setInventory(row.uniqueName, row.collected)
    }
    dirty.value = false
    toast.add({ color: 'success', title: t('planning.inventorySaved') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

// ---------- Material goals ----------
function goalPatch(goal: RealMaterialGoal, patch: MaterialGoalPatch) {
  if (!session.signedIn) {
    guest.patchMaterial(goal.id, patch)
    return Promise.resolve()
  }
  return updateMaterialGoal(lang.value, goal.id, patch).then(refreshAll)
}

async function changeProgress(goal: RealMaterialGoal, delta: number) {
  const next = Math.max(0, Math.min(goal.quantity, goal.progress + delta))
  if (next === goal.progress) return
  try {
    await goalPatch(goal, { progress: next, completed: next >= goal.quantity })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

async function toggleDone(goal: RealMaterialGoal) {
  try {
    await goalPatch(goal, {
      completed: !goal.completed,
      progress: goal.completed ? Math.min(goal.progress, goal.quantity - 1) : goal.quantity,
    })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

async function removeGoal(goal: RealMaterialGoal) {
  try {
    if (!session.signedIn) guest.removeMaterial(goal.id)
    else {
      await deleteMaterialGoal(lang.value, goal.id)
      await refreshAll()
    }
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

// ---------- Add material modal ----------
const addOpen = ref(false)
const optionSearch = ref('')
const appliedSearch = ref('')
const optionPage = ref(1)
const addingId = ref<string | null>(null)
let searchTimer: number | undefined
watch(optionSearch, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedSearch.value = value.trim()
    optionPage.value = 1
  }, 300)
})
const optionsQuery = useQuery({
  queryKey: computed(() => [
    'material-options',
    realm.value,
    lang.value,
    appliedSearch.value,
    optionPage.value,
    addOpen.value,
  ]),
  queryFn: () =>
    fetchMaterialOptions(lang.value, {
      q: appliedSearch.value || undefined,
      page: optionPage.value,
    }),
  enabled: computed(() => addOpen.value),
})

function openAdd() {
  addOpen.value = true
  optionPage.value = 1
}

async function addMaterial(option: MaterialOption) {
  addingId.value = option.id
  try {
    if (session.signedIn) {
      await createMaterialGoal(lang.value, {
        realm: realm.value,
        resourceId: option.id,
        quantity: 1,
      })
      await refreshAll()
    } else {
      guest.addMaterial(option, 1)
    }
    toast.add({ color: 'success', title: t('planning.addSuccess'), description: option.name })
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
        <h3 class="text-sm font-semibold text-highlighted">
          {{ t('planning.materialGoalsTitle') }}
        </h3>
        <UBadge color="neutral" variant="soft" size="sm">{{ materialGoals.length }}</UBadge>
      </div>
      <UButton size="sm" variant="outline" icon="i-tabler-plus" @click="openAdd">
        {{ t('planning.addMaterial') }}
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
      v-else-if="!materialGoals.length"
      class="rounded-xl border border-dashed border-default bg-elevated/20 px-4 py-2">
      <EmptyState compact icon="i-tabler-packages" :title="t('planning.materialGoalsEmpty')">
        <UButton size="sm" icon="i-tabler-plus" @click="openAdd">
          {{ t('planning.addMaterial') }}
        </UButton>
      </EmptyState>
    </div>
    <div v-else class="space-y-2">
      <div
        v-for="goal in materialGoals"
        :key="goal.id"
        class="flex items-center gap-2.5 rounded-xl border border-default bg-elevated/25 px-3 py-2.5"
        :class="goal.completed ? 'opacity-70' : ''">
        <div
          class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
          <img
            v-if="goal.resource.imageUrl"
            :src="goal.resource.imageUrl"
            alt=""
            class="size-full object-contain"
            loading="lazy" />
          <UIcon v-else name="i-tabler-packages" class="size-4 text-muted" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="truncate text-sm font-medium text-default">
              {{ goal.resource.name }}
            </span>
            <UBadge size="sm" color="neutral" variant="subtle">
              {{ goal.resource.typeName }}
            </UBadge>
            <UBadge
              v-if="goal.resource.source === 'crafting'"
              size="sm"
              color="info"
              variant="subtle">
              {{ t('library.hasRecipe') }}
            </UBadge>
          </div>
          <div class="mt-1.5 flex items-center gap-2">
            <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-default">
              <div
                class="h-full rounded-full bg-primary/70 transition-[width]"
                :style="{
                  width: `${Math.min(100, Math.round((goal.progress / Math.max(1, goal.quantity)) * 100))}%`,
                }" />
            </div>
            <span class="shrink-0 font-mono text-[11px] text-muted">
              {{ goal.progress }}/{{ goal.quantity }}
            </span>
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-0.5">
          <UButton
            icon="i-tabler-minus"
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="goal.progress <= 0"
            @click="changeProgress(goal, -1)" />
          <UButton
            icon="i-tabler-plus"
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="goal.progress >= goal.quantity"
            @click="changeProgress(goal, 1)" />
          <UButton
            :icon="goal.completed ? 'i-tabler-arrow-back-up' : 'i-tabler-check'"
            size="xs"
            :color="goal.completed ? 'neutral' : 'success'"
            variant="subtle"
            @click="toggleDone(goal)" />
          <UButton
            icon="i-tabler-trash"
            size="xs"
            color="neutral"
            variant="ghost"
            @click="removeGoal(goal)" />
        </div>
      </div>
    </div>

    <div class="rounded-xl border border-default bg-elevated/25 p-3">
      <div class="flex items-center gap-2">
        <div class="text-sm font-semibold text-highlighted">{{ t('planning.inventory') }}</div>
        <span class="text-[11px] text-muted">{{ rows.length }}</span>
        <UButton
          class="ml-auto"
          size="xs"
          :disabled="!dirty"
          :loading="false"
          @click="saveInventory">
          {{ t('planning.saveInventory') }}
        </UButton>
      </div>
      <div
        class="mt-2 grid grid-cols-[minmax(0,1fr)_56px_80px] items-center gap-2 border-b border-default px-1 pb-1 text-[10px] text-muted">
        <span>{{ t('planning.requiredMaterials') }}</span>
        <span class="text-right">{{ t('planning.required') }}</span>
        <span class="text-right">{{ t('planning.collected') }}</span>
      </div>
      <div v-if="!rows.length" class="py-5 text-center text-xs text-muted">
        {{ t('planning.materialGoalsEmpty') }}
      </div>
      <div v-else class="mt-1.5 space-y-1">
        <div
          v-for="row in rows"
          :key="row.uniqueName"
          class="grid grid-cols-[minmax(0,1fr)_56px_80px] items-center gap-2 rounded-md px-1 py-1 text-xs"
          :class="row.required > 0 && row.collected >= row.required ? 'bg-emerald-500/8' : ''">
          <div class="flex min-w-0 items-center gap-1.5">
            <img
              v-if="row.imageUrl"
              :src="row.imageUrl"
              alt=""
              class="size-5 shrink-0 object-contain"
              loading="lazy" />
            <span class="truncate text-default">{{ row.name }}</span>
          </div>
          <span
            class="text-right font-mono text-[11px]"
            :class="
              row.required > 0 && row.collected >= row.required
                ? 'text-emerald-600 dark:text-emerald-300'
                : 'text-muted'
            ">
            {{ row.required || '—' }}
          </span>
          <input
            :value="row.collected"
            type="number"
            min="0"
            class="h-6 w-full rounded border border-default bg-default/60 px-1.5 text-right font-mono text-[11px] text-default outline-none focus:border-primary"
            @input="onCollectedInput(row, ($event.target as HTMLInputElement).value)" />
        </div>
      </div>
    </div>

    <UModal
      v-model:open="addOpen"
      :title="t('planning.addMaterial')"
      :ui="{ content: 'max-w-2xl' }">
      <template #body>
        <div class="flex items-center gap-2">
          <UInput
            v-model="optionSearch"
            icon="i-tabler-search"
            size="sm"
            class="w-64"
            :placeholder="t('planning.searchMaterial')" />
          <span class="ml-auto text-[11px] text-muted">
            {{ t('common.total', { total: optionsQuery.data.value?.total ?? 0 }) }}
          </span>
        </div>
        <LoadingBlock v-if="optionsQuery.isPending.value" compact :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="optionsQuery.isError.value"
          compact
          :message="getApiErrorMessage(optionsQuery.error.value)"
          @retry="optionsQuery.refetch()" />
        <EmptyState
          v-else-if="!optionsQuery.data.value?.items.length"
          compact
          icon="i-tabler-packages"
          :title="t('planning.searchEmpty')" />
        <div v-else class="wf-scroll mt-2 max-h-[400px] overflow-y-auto pr-1">
          <div class="grid grid-cols-2 gap-2">
            <div
              v-for="option in optionsQuery.data.value.items"
              :key="option.id"
              class="flex items-center gap-2.5 rounded-lg border border-default bg-elevated/35 px-2.5 py-2">
              <div
                class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
                <img
                  v-if="option.imageUrl"
                  :src="option.imageUrl"
                  alt=""
                  class="size-full object-contain"
                  loading="lazy" />
                <UIcon v-else name="i-tabler-packages" class="size-4 text-muted" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-medium text-default">{{ option.name }}</div>
                <div class="mt-0.5 truncate text-[10px] text-muted">
                  {{ option.typeName }}
                  <template v-if="option.source === 'crafting'">
                    · {{ t('library.hasRecipe') }}
                  </template>
                </div>
              </div>
              <UButton size="xs" :loading="addingId === option.id" @click="addMaterial(option)">
                {{ t('planning.addToPlan') }}
              </UButton>
            </div>
          </div>
          <PaginationBar
            :page="optionsQuery.data.value.page"
            :total-pages="optionsQuery.data.value.totalPages"
            :total="optionsQuery.data.value.total"
            @update:page="optionPage = $event" />
        </div>
      </template>
    </UModal>
  </div>
</template>
