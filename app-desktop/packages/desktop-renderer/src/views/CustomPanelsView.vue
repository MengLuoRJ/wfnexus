<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchWorldState } from '@/api/worldstate'
import { usePreferencesStore } from '@/stores/preferences'
import { computeClockOffset } from '@/lib/worldstate'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import WorldStateCustomDashboard from './worldstate/WorldStateCustomDashboard.vue'

const { t } = useI18n()
const router = useRouter()
const preferences = usePreferencesStore()
const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const dashboard = ref<InstanceType<typeof WorldStateCustomDashboard> | null>(null)

const worldQuery = useQuery({
  queryKey: computed(() => ['worldstate', preferences.realm, lang.value]),
  queryFn: () => fetchWorldState(lang.value),
  refetchInterval: 30_000,
})
const world = computed(() => worldQuery.data.value ?? null)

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
const clockOffset = ref(0)
watch(
  () => world.value?.meta.serverTime,
  (value) => {
    if (value) clockOffset.value = computeClockOffset(value, Date.now())
  },
)
const serverNow = computed(() => now.value + clockOffset.value)
const selectedCount = computed(() => dashboard.value?.selectedPanels.length ?? 0)
const pickerOpen = computed(() => dashboard.value?.panelPickerOpen ?? false)

function openWorldStateView(key: string) {
  void router.push({ path: '/worldstate', query: key === 'custom' ? {} : { view: key } })
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('nav.customPanels')" :subtitle="t('worldstate.desc.custom')">
      <UBadge color="neutral" variant="soft" size="sm">
        {{ t('worldstate.panels.selected', { count: selectedCount }) }}
      </UBadge>
      <UButton
        v-if="selectedCount > 0"
        variant="ghost"
        color="neutral"
        size="sm"
        @click="dashboard?.resetPanels()">
        {{ t('worldstate.panels.reset') }}
      </UButton>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        :aria-expanded="pickerOpen"
        @click="dashboard?.togglePanelPicker()">
        {{ pickerOpen ? t('worldstate.panels.collapse') : t('worldstate.panels.toggle') }}
      </UButton>
      <UButton
        variant="outline"
        color="neutral"
        size="sm"
        icon="i-tabler-refresh"
        :loading="worldQuery.isFetching.value"
        @click="worldQuery.refetch()">
        {{ worldQuery.isFetching.value ? t('worldstate.refreshing') : t('worldstate.refresh') }}
      </UButton>
      <UButton
        to="/worldstate"
        variant="outline"
        color="neutral"
        size="sm"
        icon="i-tabler-activity">
        {{ t('nav.worldState') }}
      </UButton>
    </PageHeader>
    <LoadingBlock v-if="worldQuery.isPending.value" :label="t('worldstate.loading')" />
    <ErrorBlock
      v-else-if="worldQuery.isError.value"
      :message="(worldQuery.error.value as Error)?.message"
      @retry="worldQuery.refetch()" />
    <div v-else-if="world" class="wf-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-4 pt-0.5">
      <WorldStateCustomDashboard
        ref="dashboard"
        :data="world"
        :server-now="serverNow"
        :show-heading="false"
        @open="openWorldStateView" />
    </div>
    <EmptyState v-else icon="i-tabler-layout-dashboard" :title="t('worldstate.notAvailable')" />
  </div>
</template>
