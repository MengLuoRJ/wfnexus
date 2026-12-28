<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import { usePreferencesStore, type PlanningDisplayMode } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import { useGuestPlanningStore } from '@/stores/guestPlanning'
import PageHeader from '@/components/PageHeader.vue'
import PlanningTodosPanel from './planning/PlanningTodosPanel.vue'
import PlanningCraftingPanel from './planning/PlanningCraftingPanel.vue'
import PlanningMaterialsPanel from './planning/PlanningMaterialsPanel.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const session = useSessionStore()
const guest = useGuestPlanningStore()

const planTab = ref<'todos' | 'plan'>('todos')
const displayModes: PlanningDisplayMode[] = ['both', 'tabs', 'todos', 'plan']

function modeLabel(mode: PlanningDisplayMode): string {
  switch (mode) {
    case 'both':
      return t('planning.displayBoth')
    case 'tabs':
      return t('planning.displayTabs')
    case 'todos':
      return t('planning.displayTodos')
    default:
      return t('planning.displayPlan')
  }
}

function syncTabFromQuery() {
  const value = route.query.tab
  planTab.value =
    value === 'plan' || value === 'crafting' || value === 'materials' ? 'plan' : 'todos'
}
watch(() => route.query.tab, syncTabFromQuery, { immediate: true })

const displayMode = computed(() => preferences.planningDisplayMode)
const showTodos = computed(
  () =>
    displayMode.value === 'both' ||
    displayMode.value === 'todos' ||
    (displayMode.value === 'tabs' && planTab.value === 'todos'),
)
const showPlan = computed(
  () =>
    displayMode.value === 'both' ||
    displayMode.value === 'plan' ||
    (displayMode.value === 'tabs' && planTab.value === 'plan'),
)

function setTab(next: 'todos' | 'plan') {
  planTab.value = next
  void router.replace({
    path: '/planning',
    query: { ...(route.query as Record<string, string>), tab: next === 'plan' ? 'plan' : 'todos' },
  })
}

onMounted(() => {
  guest.load(preferences.realm)
})

watch(
  () => preferences.realm,
  (realm) => {
    guest.load(realm)
  },
)

async function mergeGuest() {
  if (!guest.loaded || !session.signedIn || !guest.hasData) return
  try {
    const result = await guest.mergeToAccount(
      preferences.realm,
      preferences.locale === 'en-US' ? 'en' : 'zh-CN',
    )
    if (!result) return
    await queryClient.invalidateQueries()
    toast.add({
      color: 'success',
      title: t('planning.mergeDone'),
      description: `${t('planning.tabTodos')} ${result.todos} · ${t('planning.tabCrafting')} ${result.goals} · ${t('planning.tabMaterials')} ${result.materials}`,
    })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', {
        message: error instanceof Error ? error.message : String(error),
      }),
    })
  }
}

watch(
  () => [guest.loaded, session.signedIn, guest.hasData, preferences.realm] as const,
  () => {
    void mergeGuest()
  },
)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('planning.title')" :subtitle="t('planning.subtitle')">
      <div
        class="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-default bg-elevated/60 p-0.5"
        role="group"
        :aria-label="t('planning.displayModeLabel')">
        <button
          v-for="mode in displayModes"
          :key="mode"
          type="button"
          class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
          :class="
            displayMode === mode
              ? 'bg-primary text-inverted shadow-sm'
              : 'text-muted hover:text-highlighted'
          "
          :aria-pressed="displayMode === mode"
          @click="preferences.setPlanningDisplayMode(mode)">
          {{ modeLabel(mode) }}
        </button>
      </div>
      <UButton to="/worldstate" variant="outline" color="neutral" size="sm" icon="i-tabler-world">
        {{ t('planning.openWorldState') }}
      </UButton>
    </PageHeader>

    <div
      v-if="!session.signedIn"
      class="mb-4 flex shrink-0 flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex items-start gap-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info">
          <UIcon name="i-tabler-cloud-off" class="size-5" />
        </span>
        <div>
          <p class="text-sm font-medium text-highlighted">{{ t('planning.modeGuest') }}</p>
          <p class="mt-0.5 text-xs text-muted">{{ t('planning.guestPlanningHint') }}</p>
        </div>
      </div>
      <UButton to="/login" size="sm" icon="i-tabler-login" class="shrink-0">
        {{ t('planning.guestLogin') }}
      </UButton>
    </div>

    <div
      v-if="displayMode === 'tabs'"
      class="mb-4 flex shrink-0 rounded-xl border border-default bg-elevated/40 p-1"
      role="tablist">
      <button
        type="button"
        role="tab"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
        :class="
          planTab === 'todos'
            ? 'bg-primary text-inverted shadow-sm'
            : 'text-muted hover:text-highlighted'
        "
        :aria-selected="planTab === 'todos'"
        @click="setTab('todos')">
        <UIcon name="i-tabler-list-check" class="size-4" />
        {{ t('planning.tabTodos') }}
      </button>
      <button
        type="button"
        role="tab"
        class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors"
        :class="
          planTab === 'plan'
            ? 'bg-primary text-inverted shadow-sm'
            : 'text-muted hover:text-highlighted'
        "
        :aria-selected="planTab === 'plan'"
        @click="setTab('plan')">
        <UIcon name="i-tabler-hammer" class="size-4" />
        {{ t('planning.tabPlan') }}
      </button>
    </div>

    <div
      v-if="guest.loaded"
      class="wf-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-0.5"
      :class="
        showTodos && showPlan
          ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]'
          : 'flex flex-col'
      ">
      <section v-if="showTodos" class="flex min-w-0 flex-col gap-3">
        <div class="min-w-0">
          <h2 class="text-lg font-semibold tracking-tight text-highlighted">
            {{ t('planning.sectionTodos') }}
          </h2>
          <p class="mt-0.5 text-xs text-muted">{{ t('planning.sectionTodosDesc') }}</p>
        </div>
        <PlanningTodosPanel :key="`todos-${preferences.realm}`" />
      </section>

      <section v-if="showPlan" class="flex min-w-0 flex-col gap-3">
        <div class="min-w-0">
          <h2 class="text-lg font-semibold tracking-tight text-highlighted">
            {{ t('planning.sectionPlan') }}
          </h2>
          <p class="mt-0.5 text-xs text-muted">{{ t('planning.sectionPlanDesc') }}</p>
        </div>
        <div class="flex flex-col gap-5">
          <PlanningCraftingPanel :key="`crafting-${preferences.realm}`" />
          <PlanningMaterialsPanel :key="`materials-${preferences.realm}`" />
        </div>
      </section>
    </div>
  </div>
</template>
