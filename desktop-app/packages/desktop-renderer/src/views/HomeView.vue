<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { fetchWorldState } from '@/api/worldstate'
import { fetchFissures } from '@/api/fissures'
import { computeClockOffset, formatDuration, remainingMs } from '@/lib/worldstate'
import { selectActiveFissures } from '@/lib/fissures'
import { useAppStore } from '@/stores/app'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import PageHeader from '@/components/PageHeader.vue'

const { t } = useI18n()
const preferences = usePreferencesStore()
const session = useSessionStore()
const appStore = useAppStore()

const now = ref(Date.now())
const clockOffset = ref(0)
let timer: number | undefined

const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const serverNow = computed(() => now.value + clockOffset.value)
const units = computed(() => ({
  d: t('common.days'),
  h: t('common.hours'),
  m: t('common.minutes'),
  s: t('common.seconds'),
}))

const worldQuery = useQuery({
  queryKey: computed(() => ['worldstate', preferences.realm, lang.value]),
  queryFn: () => fetchWorldState(lang.value),
  refetchInterval: 30_000,
})

const fissureQuery = useQuery({
  queryKey: computed(() => ['fissures', preferences.realm, lang.value]),
  queryFn: () => fetchFissures(lang.value),
  refetchInterval: 30_000,
})

watch(
  () => worldQuery.data.value?.meta.serverTime,
  (serverTime) => {
    if (serverTime) clockOffset.value = computeClockOffset(serverTime, Date.now())
  },
)

const world = computed(() => worldQuery.data.value ?? null)
const activeFissures = computed(() =>
  fissureQuery.data.value
    ? selectActiveFissures(fissureQuery.data.value.fissures, serverNow.value)
    : [],
)

function countdown(iso: string | null | undefined): string {
  const remaining = remainingMs(iso, serverNow.value)
  if (remaining === null) return '—'
  if (remaining <= 0) return t('common.ended')
  return formatDuration(remaining, units.value)
}

function clockTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const parsed = Date.parse(iso)
  if (!Number.isFinite(parsed)) return iso
  return new Date(parsed).toLocaleTimeString(preferences.locale === 'en-US' ? 'en-US' : 'zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

const greeting = computed(() => {
  if (!session.signedIn) return t('home.greetingGuest')
  const hour = new Date().getHours()
  if (hour < 12) return t('home.greetingMorning')
  if (hour < 18) return t('home.greetingAfternoon')
  return t('home.greetingEvening')
})

const voidTrader = computed(() => world.value?.voidTrader ?? null)
const sortie = computed(() => world.value?.sortie ?? null)
const archon = computed(() => world.value?.archonHunt ?? null)
const arbitration = computed(() => world.value?.arbitration ?? null)

const modules = computed(() => [
  {
    to: '/worldstate',
    icon: 'i-tabler-activity',
    title: t('home.cardLive'),
    desc: t('home.cardLiveDesc'),
    color: 'text-sky-400',
  },
  {
    to: '/library',
    icon: 'i-tabler-books',
    title: t('home.cardLibrary'),
    desc: t('home.cardLibraryDesc'),
    color: 'text-violet-400',
  },
  {
    to: '/planning',
    icon: 'i-tabler-checklist',
    title: t('home.cardPlanning'),
    desc: t('home.cardPlanningDesc'),
    color: 'text-emerald-400',
  },
  {
    to: '/assistant',
    icon: 'i-tabler-scan-eye',
    title: t('home.cardAssistant'),
    desc: t('home.cardAssistantDesc', { hotkey: appStore.hotkeyLabel }),
    color: 'text-cyan-400',
  },
  {
    to: '/riven',
    icon: 'i-tabler-diamond',
    title: t('home.cardRiven'),
    desc: t('home.cardRivenDesc'),
    color: 'text-fuchsia-400',
  },
  {
    to: '/community',
    icon: 'i-tabler-users-group',
    title: t('home.cardCommunity'),
    desc: t('home.cardCommunityDesc'),
    color: 'text-amber-400',
  },
  {
    to: '/market',
    icon: 'i-tabler-building-store',
    title: t('home.cardMarket'),
    desc: t('home.cardMarketDesc'),
    color: 'text-yellow-400',
  },
  {
    to: '/subscriptions',
    icon: 'i-tabler-bell',
    title: t('home.cardSubscriptions'),
    desc: t('home.cardSubscriptionsDesc'),
    color: 'text-rose-400',
  },
])

function openWebsite() {
  void window.wfnexus?.app.openExternal('https://wfnexus.net')
}

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now()
  }, 1000)
})
onBeforeUnmount(() => {
  if (timer !== undefined) window.clearInterval(timer)
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <PageHeader :title="greeting" :subtitle="t('home.subtitle')">
      <UButton
        v-if="session.signedIn"
        to="/assistant"
        icon="i-tabler-scan-eye"
        size="sm"
        color="primary"
        variant="soft">
        {{ t('assistant.startCapture') }}
        <template #trailing>
          <UKbd size="sm">{{ appStore.hotkeyLabel }}</UKbd>
        </template>
      </UButton>
      <UButton v-else to="/login" icon="i-tabler-login" size="sm" color="primary" variant="soft">
        {{ t('home.signInNow') }}
      </UButton>
    </PageHeader>

    <UAlert
      v-if="!session.signedIn"
      color="primary"
      variant="subtle"
      icon="i-tabler-info-circle"
      :title="t('home.guestHint')"
      :actions="[
        {
          label: t('home.signInNow'),
          to: '/login',
          color: 'primary',
          variant: 'solid',
          size: 'xs',
        },
      ]" />

    <UAlert
      v-if="!appStore.hotkey.registered"
      color="warning"
      variant="subtle"
      icon="i-tabler-keyboard-off"
      :title="t('home.hotkeyNotRegistered')"
      :description="appStore.hotkey.error || t('assistant.hotkeyConflict')"
      :actions="[
        {
          label: t('nav.settings'),
          to: '/settings?focus=assistant',
          color: 'warning',
          variant: 'subtle',
          size: 'xs',
        },
      ]" />

    <!-- Live summary -->
    <div class="grid grid-cols-4 gap-3">
      <div
        class="col-span-1 flex flex-col justify-between rounded-xl border border-default bg-elevated/40 p-4">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted">{{ t('home.worldTime') }}</span>
          <UIcon name="i-tabler-clock" class="size-4 text-sky-400" />
        </div>
        <div class="mt-3">
          <div class="font-mono text-3xl font-semibold tracking-tight text-default">
            {{ clockTime(world?.meta.serverTime ?? world?.world.time) }}
          </div>
          <div class="mt-1 truncate text-[11px] text-muted">
            {{ t('common.live') }} · {{ world?.world.buildLabel ?? '—' }}
          </div>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2 border-t border-default pt-3 text-[11px]">
          <div>
            <div class="text-muted">{{ t('home.dailyReset') }}</div>
            <div class="mt-0.5 font-medium tabular-nums text-default">
              {{ countdown(world?.world.dailyReset) }}
            </div>
          </div>
          <div>
            <div class="text-muted">{{ t('home.weeklyReset') }}</div>
            <div class="mt-0.5 font-medium tabular-nums text-default">
              {{ countdown(world?.world.weeklyReset) }}
            </div>
          </div>
        </div>
      </div>

      <div class="col-span-1 flex flex-col rounded-xl border border-default bg-elevated/40 p-4">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted">{{ t('home.sortie') }}</span>
          <UIcon name="i-tabler-swords" class="size-4 text-amber-400" />
        </div>
        <template v-if="sortie">
          <div class="mt-2 flex items-baseline gap-2">
            <span class="font-mono text-xl font-semibold text-default">
              {{ countdown(sortie.expiry) }}
            </span>
            <span class="text-[11px] text-muted">{{ sortie.faction || '' }}</span>
          </div>
          <div class="mt-2 flex flex-col gap-1 text-[11px] text-muted">
            <div
              v-for="mission in sortie.missions.slice(0, 3)"
              :key="mission.nodeKey"
              class="flex items-center justify-between gap-2">
              <span class="truncate">{{ mission.missionType }}</span>
              <span class="shrink-0 text-default">{{ mission.node }}</span>
            </div>
          </div>
        </template>
        <div v-else class="flex flex-1 items-center text-xs text-muted">
          {{ worldQuery.isPending.value ? t('common.loading') : t('home.notActive') }}
        </div>
      </div>

      <div class="col-span-1 flex flex-col rounded-xl border border-default bg-elevated/40 p-4">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted">{{ t('home.voidTrader') }}</span>
          <UIcon name="i-tabler-building-bank" class="size-4 text-violet-400" />
        </div>
        <template v-if="voidTrader">
          <div class="mt-3 flex items-center gap-2">
            <span
              class="size-2 rounded-full"
              :class="voidTrader.active ? 'bg-emerald-400' : 'bg-gray-400'" />
            <span class="text-sm font-semibold text-default">
              {{ voidTrader.active ? t('home.voidTraderHere') : t('home.voidTraderAway') }}
            </span>
          </div>
          <div class="mt-1 text-xs text-muted">{{ voidTrader.location }}</div>
          <div class="mt-auto grid grid-cols-2 gap-2 border-t border-default pt-3 text-[11px]">
            <div>
              <div class="text-muted">{{ t('live.arrival') }}</div>
              <div class="mt-0.5 font-medium tabular-nums">
                {{ countdown(voidTrader.activation) }}
              </div>
            </div>
            <div>
              <div class="text-muted">{{ t('live.departure') }}</div>
              <div class="mt-0.5 font-medium tabular-nums">{{ countdown(voidTrader.expiry) }}</div>
            </div>
          </div>
        </template>
        <div v-else class="flex flex-1 items-center text-xs text-muted">
          {{ t('home.notActive') }}
        </div>
      </div>

      <RouterLink
        to="/fissures-relics?tab=fissures"
        class="group col-span-1 flex flex-col rounded-xl border border-default bg-elevated/40 p-4 transition-colors hover:border-primary/40 hover:bg-elevated/70">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-muted">{{ t('home.activeFissures') }}</span>
          <UIcon name="i-tabler-flame" class="size-4 text-orange-400" />
        </div>
        <div class="mt-2 flex items-baseline gap-2">
          <span class="font-mono text-3xl font-semibold text-default">
            {{ activeFissures.length }}
          </span>
          <span class="text-xs text-muted">{{ t('common.live') }}</span>
        </div>
        <div class="mt-2 flex flex-col gap-1 text-[11px]">
          <div
            v-for="fissure in activeFissures.slice(0, 2)"
            :key="fissure.id"
            class="flex items-center justify-between gap-2 text-muted">
            <span class="truncate">{{ fissure.node }} · {{ fissure.missionType }}</span>
            <span class="shrink-0 tabular-nums">{{ countdown(fissure.expiry) }}</span>
          </div>
          <div v-if="activeFissures.length === 0" class="text-muted">
            {{ t('live.noFissures') }}
          </div>
        </div>
        <div
          class="mt-auto flex items-center justify-end pt-2 text-[11px] font-medium text-primary opacity-80 group-hover:opacity-100">
          {{ t('home.openFissures') }}
          <UIcon name="i-tabler-arrow-right" class="ml-1 size-3.5" />
        </div>
      </RouterLink>
    </div>

    <div class="grid grid-cols-3 gap-3">
      <div class="rounded-xl border border-default bg-elevated/30 p-3">
        <div class="flex items-center gap-2 text-xs font-medium text-muted">
          <UIcon name="i-tabler-crown" class="size-4 text-fuchsia-400" />
          {{ t('home.archonHunt') }}
        </div>
        <div class="mt-1.5 text-sm font-semibold tabular-nums text-default">
          {{ archon ? countdown(archon.expiry) : t('home.notActive') }}
        </div>
        <div v-if="archon" class="mt-1 truncate text-[11px] text-muted">
          {{ archon.missions.map((m) => m.missionType).join(' · ') }}
        </div>
      </div>
      <div class="rounded-xl border border-default bg-elevated/30 p-3">
        <div class="flex items-center gap-2 text-xs font-medium text-muted">
          <UIcon name="i-tabler-scale" class="size-4 text-emerald-400" />
          {{ t('home.arbitration') }}
        </div>
        <div class="mt-1.5 text-sm font-semibold tabular-nums text-default">
          {{ arbitration ? countdown(arbitration.expiry) : t('home.notActive') }}
        </div>
        <div v-if="arbitration" class="mt-1 truncate text-[11px] text-muted">
          {{ arbitration.node }} · {{ arbitration.missionType }} · {{ arbitration.faction }}
        </div>
      </div>
      <div class="rounded-xl border border-default bg-elevated/30 p-3">
        <div class="flex items-center gap-2 text-xs font-medium text-muted">
          <UIcon name="i-tabler-calendar-event" class="size-4 text-sky-400" />
          {{ t('home.dailyReset') }}
        </div>
        <div class="mt-1.5 text-sm font-semibold tabular-nums text-default">
          {{ countdown(world?.world.dailyReset) }}
        </div>
        <div class="mt-1 text-[11px] text-muted">
          {{ clockTime(world?.world.dailyReset) }} · {{ t('home.nextReset') }}
        </div>
      </div>
    </div>

    <div>
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-sm font-semibold text-default">{{ t('home.shortcuts') }}</h2>
        <button
          type="button"
          class="text-[11px] text-muted hover:text-primary"
          @click="openWebsite">
          {{ t('home.viewWeb') }}
          <UIcon name="i-tabler-arrow-up-right" class="inline size-3" />
        </button>
      </div>
      <div class="grid grid-cols-4 gap-3">
        <RouterLink
          v-for="item in modules"
          :key="item.to"
          :to="item.to"
          class="group flex items-start gap-3 rounded-xl border border-default bg-elevated/35 p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:bg-elevated/70">
          <div
            class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-default/70 border border-default">
            <UIcon :name="item.icon" class="size-5" :class="item.color" />
          </div>
          <div class="min-w-0">
            <div class="truncate text-[13px] font-semibold text-default group-hover:text-primary">
              {{ item.title }}
            </div>
            <div class="mt-0.5 text-[11px] leading-relaxed text-muted">{{ item.desc }}</div>
          </div>
        </RouterLink>
      </div>
    </div>
  </div>
</template>
