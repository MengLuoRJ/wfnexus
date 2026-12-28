<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { usePreferencesStore } from '@/stores/preferences'
import { useNotificationsStore } from '@/stores/notifications'
import { useOfflineStore } from '@/stores/offline'
import { useSessionStore } from '@/stores/session'

defineOptions({ name: 'AppSidebar' })

const COLLAPSED_KEY = 'wfnexus.desktop.sidebarCollapsed'
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const preferences = usePreferencesStore()
const notifications = useNotificationsStore()
const offline = useOfflineStore()
const session = useSessionStore()

const collapsed = ref(false)
try {
  collapsed.value = localStorage.getItem(COLLAPSED_KEY) === '1'
} catch {
  collapsed.value = false
}

const navItems = computed(() => [
  { to: '/', key: 'nav.home', icon: 'i-tabler-home', exact: true },
  { to: '/worldstate', key: 'nav.worldState', icon: 'i-tabler-activity' },
  { to: '/custom-panels', key: 'nav.customPanels', icon: 'i-tabler-layout-dashboard' },
  { to: '/planning', key: 'nav.planning', icon: 'i-tabler-checklist' },
  { to: '/fissures-relics', key: 'nav.fissuresRelics', icon: 'i-tabler-flame' },
  { to: '/library', key: 'nav.library', icon: 'i-tabler-books' },
  { to: '/gamedata', key: 'nav.gamedata', icon: 'i-tabler-database-search' },
  { to: '/community', key: 'nav.community', icon: 'i-tabler-users-group' },
  { to: '/riven', key: 'nav.riven', icon: 'i-tabler-diamond' },
  { to: '/market', key: 'nav.market', icon: 'i-tabler-building-store' },
  { to: '/assistant', key: 'nav.assistant', icon: 'i-tabler-scan-eye' },
])

const unreadBadge = computed(() =>
  notifications.unreadCount > 99 ? '99+' : String(notifications.unreadCount),
)
const languageLabel = computed(() =>
  preferences.realm === 'cn' || preferences.preferredGlobalLocale === 'zh-CN'
    ? t('sidebar.langZh')
    : t('sidebar.langEn'),
)
const accountLabel = computed(() => (session.signedIn ? session.displayName : t('sidebar.login')))
const accountInitial = computed(() => {
  const name = session.displayName
  return name ? name.slice(0, 1).toUpperCase() : ''
})

const offlineMeta = computed(() => {
  switch (offline.status) {
    case 'updating':
      return {
        label: t('sidebar.offlineUpdating'),
        dot: 'bg-primary animate-pulse',
        pill: 'bg-primary/12 text-primary',
        icon: 'i-tabler-loader-2',
        iconClass: 'text-primary animate-spin',
      }
    case 'on':
      return {
        label: t('sidebar.offlineOn'),
        dot: 'bg-emerald-500',
        pill: 'bg-emerald-500/12 text-emerald-500',
        icon: 'i-tabler-database-check',
        iconClass: 'text-emerald-500',
      }
    case 'stale':
      return {
        label: t('sidebar.offlineStale'),
        dot: 'bg-amber-500',
        pill: 'bg-amber-500/12 text-amber-500',
        icon: 'i-tabler-database-exclamation',
        iconClass: 'text-amber-500',
      }
    case 'error':
      return {
        label: t('sidebar.offlineError'),
        dot: 'bg-rose-500',
        pill: 'bg-rose-500/12 text-rose-500',
        icon: 'i-tabler-database-exclamation',
        iconClass: 'text-rose-500',
      }
    default:
      return {
        label: t('sidebar.offlineOff'),
        dot: 'bg-gray-400',
        pill: 'bg-default/70 text-muted',
        icon: 'i-tabler-database',
        iconClass: 'text-muted',
      }
  }
})

function isActive(item: { to: string; exact?: boolean }): boolean {
  if (item.exact) return route.path === '/'
  return route.path === item.to || route.path.startsWith(`${item.to}/`)
}

function toggleCollapsed() {
  collapsed.value = !collapsed.value
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed.value ? '1' : '0')
  } catch {
    // Collapsing still works for the current session.
  }
}

function setRealm(value: 'global' | 'cn') {
  if (preferences.realm !== value) preferences.setRealm(value)
}

function setLocale(value: 'zh-CN' | 'en-US') {
  if (preferences.realm === 'cn' || preferences.preferredGlobalLocale === value) return
  preferences.setLocale(value)
}

function openAccount() {
  void router.push(session.signedIn ? '/account' : '/login')
}

onMounted(() => {
  void offline.load()
})
</script>

<template>
  <aside
    class="flex shrink-0 flex-col border-r border-default bg-elevated/45 transition-[width] duration-150"
    :style="{ width: collapsed ? '64px' : '192px' }">
    <div v-if="appStore.isMac" class="wf-drag h-10 shrink-0 border-b border-default" />
    <div
      class="wf-drag flex h-10 shrink-0 items-center gap-2 border-b border-default px-3"
      :class="collapsed ? 'justify-center px-0' : ''">
      <img src="/logo.svg" alt="" class="size-6 shrink-0" draggable="false" />
      <div v-if="!collapsed" class="flex min-w-0 flex-col leading-none">
        <span class="truncate text-[13px] font-semibold tracking-wide">{{ t('app.name') }}</span>
        <span class="mt-0.5 truncate text-[9px] font-medium tracking-[0.18em] text-muted">
          {{ t('app.latin') }}
        </span>
      </div>
    </div>

    <nav class="wf-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2">
      <RouterLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        :title="t(item.key)"
        :aria-label="t(item.key)"
        class="group flex h-9 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors"
        :class="[
          isActive(item)
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default',
          collapsed ? 'justify-center px-0' : '',
        ]">
        <UIcon :name="item.icon" class="size-[18px] shrink-0" />
        <span v-if="!collapsed" class="min-w-0 flex-1 truncate">{{ t(item.key) }}</span>
        <span
          v-if="!collapsed && item.to === '/assistant'"
          class="rounded bg-elevated px-1 py-0.5 text-[10px] font-semibold text-muted">
          {{ appStore.hotkeyLabel }}
        </span>
      </RouterLink>
    </nav>

    <div class="mt-auto shrink-0 border-t border-default p-2">
      <div v-if="!collapsed" class="mb-2 flex flex-col gap-2 border-b border-default pb-2">
        <div>
          <div class="flex items-center gap-1.5 px-1 text-[10px] font-medium text-muted">
            <UIcon name="i-tabler-world" class="size-3.5" />
            {{ t('sidebar.realm') }}
          </div>
          <div
            class="mt-1 grid grid-cols-2 gap-0.5 rounded-full border border-default bg-default/50 p-0.5"
            role="group"
            :aria-label="t('sidebar.realm')">
            <button
              type="button"
              class="h-6 truncate rounded-full px-1 text-[11px] font-medium transition-colors"
              :class="
                preferences.realm === 'global'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:text-default'
              "
              :aria-pressed="preferences.realm === 'global'"
              @click="setRealm('global')">
              {{ t('sidebar.realmGlobal') }}
            </button>
            <button
              type="button"
              class="h-6 truncate rounded-full px-1 text-[11px] font-medium transition-colors"
              :class="
                preferences.realm === 'cn'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:text-default'
              "
              :aria-pressed="preferences.realm === 'cn'"
              @click="setRealm('cn')">
              {{ t('sidebar.realmCn') }}
            </button>
          </div>
        </div>
        <div>
          <div class="flex items-center gap-1.5 px-1 text-[10px] font-medium text-muted">
            <UIcon name="i-tabler-language" class="size-3.5" />
            {{ t('sidebar.language') }}
          </div>
          <div
            class="mt-1 grid grid-cols-2 gap-0.5 rounded-full border border-default bg-default/50 p-0.5"
            role="group"
            :aria-label="t('sidebar.language')"
            :title="preferences.realm === 'cn' ? t('settings.languageHint') : undefined">
            <button
              type="button"
              class="h-6 truncate rounded-full px-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed"
              :class="
                languageLabel === t('sidebar.langZh')
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:text-default'
              "
              :aria-pressed="languageLabel === t('sidebar.langZh')"
              :disabled="preferences.realm === 'cn'"
              @click="setLocale('zh-CN')">
              {{ t('sidebar.langZh') }}
            </button>
            <button
              type="button"
              class="h-6 truncate rounded-full px-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed"
              :class="
                languageLabel === t('sidebar.langEn')
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-muted hover:text-default'
              "
              :aria-pressed="languageLabel === t('sidebar.langEn')"
              :disabled="preferences.realm === 'cn'"
              @click="setLocale('en-US')">
              {{ t('sidebar.langEn') }}
            </button>
          </div>
        </div>
      </div>

      <div v-else class="mb-2 flex flex-col items-center gap-1.5 border-b border-default pb-2">
        <div
          class="flex w-11 flex-col gap-0.5 rounded-lg border border-default bg-default/50 p-0.5"
          role="group"
          :aria-label="t('sidebar.realm')">
          <button
            type="button"
            class="h-5 rounded-md text-[9px] font-medium leading-none transition-colors"
            :class="
              preferences.realm === 'global'
                ? 'bg-primary text-white'
                : 'text-muted hover:text-default'
            "
            :title="t('sidebar.realmGlobal')"
            :aria-pressed="preferences.realm === 'global'"
            @click="setRealm('global')">
            国际
          </button>
          <button
            type="button"
            class="h-5 rounded-md text-[9px] font-medium leading-none transition-colors"
            :class="
              preferences.realm === 'cn' ? 'bg-primary text-white' : 'text-muted hover:text-default'
            "
            :title="t('sidebar.realmCn')"
            :aria-pressed="preferences.realm === 'cn'"
            @click="setRealm('cn')">
            国服
          </button>
        </div>
        <div
          class="flex w-11 flex-col gap-0.5 rounded-lg border border-default bg-default/50 p-0.5"
          role="group"
          :aria-label="t('sidebar.language')">
          <button
            type="button"
            class="h-5 rounded-md text-[9px] font-medium leading-none transition-colors disabled:cursor-not-allowed"
            :class="
              languageLabel === t('sidebar.langZh')
                ? 'bg-primary text-white'
                : 'text-muted hover:text-default'
            "
            :title="t('sidebar.langZh')"
            :disabled="preferences.realm === 'cn'"
            @click="setLocale('zh-CN')">
            中
          </button>
          <button
            type="button"
            class="h-5 rounded-md text-[9px] font-medium leading-none transition-colors disabled:cursor-not-allowed"
            :class="
              languageLabel === t('sidebar.langEn')
                ? 'bg-primary text-white'
                : 'text-muted hover:text-default'
            "
            :title="t('sidebar.langEn')"
            :disabled="preferences.realm === 'cn'"
            @click="setLocale('en-US')">
            EN
          </button>
        </div>
      </div>

      <div class="flex flex-col gap-0.5">
        <button
          type="button"
          class="relative flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-muted transition-colors hover:bg-elevated hover:text-default"
          :class="collapsed ? 'justify-center px-0' : ''"
          :title="`${t('sidebar.offline')}: ${offlineMeta.label}`"
          :aria-label="`${t('sidebar.offline')}: ${offlineMeta.label}`"
          data-testid="sidebar-offline"
          @click="router.push({ path: '/settings', query: { focus: 'data' } })">
          <span class="relative flex size-4 shrink-0 items-center justify-center">
            <UIcon :name="offlineMeta.icon" class="size-4" :class="offlineMeta.iconClass" />
            <span
              v-if="collapsed"
              class="absolute -bottom-0.5 -right-0.5 size-1.5 rounded-full ring-2 ring-[var(--ui-bg-elevated)]"
              :class="offlineMeta.dot" />
          </span>
          <template v-if="!collapsed">
            <span class="min-w-0 flex-1 truncate">{{ t('sidebar.offline') }}</span>
            <span
              class="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
              :class="offlineMeta.pill"
              data-testid="sidebar-offline-status">
              <span class="size-1.5 rounded-full" :class="offlineMeta.dot" />
              {{ offlineMeta.label }}
            </span>
          </template>
        </button>

        <div class="my-1 border-t border-default" />

        <RouterLink
          to="/subscriptions"
          class="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-muted transition-colors hover:bg-elevated hover:text-default"
          :class="[
            collapsed ? 'justify-center px-0' : '',
            route.path.startsWith('/subscriptions') ? 'bg-primary/10 text-primary' : '',
          ]"
          :title="t('sidebar.notifications')"
          :aria-label="t('sidebar.notifications')">
          <span class="relative flex size-4 shrink-0 items-center justify-center">
            <UIcon name="i-tabler-bell" class="size-4" />
            <span
              v-if="notifications.unreadCount > 0 && collapsed"
              class="absolute -right-1 -top-1 size-2 rounded-full bg-red-500 ring-2 ring-[var(--ui-bg-elevated)]" />
          </span>
          <template v-if="!collapsed">
            <span class="min-w-0 flex-1 truncate">{{ t('sidebar.notifications') }}</span>
            <span
              v-if="notifications.unreadCount > 0"
              class="min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-white">
              {{ unreadBadge }}
            </span>
          </template>
        </RouterLink>

        <div class="my-1 border-t border-default" />

        <button
          type="button"
          class="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs transition-colors hover:bg-elevated"
          :class="[
            collapsed ? 'justify-center px-0' : '',
            route.path === '/account' || route.path === '/login'
              ? 'bg-primary/10 text-primary'
              : 'text-muted hover:text-default',
          ]"
          :title="`${t('sidebar.account')}: ${accountLabel}`"
          :aria-label="`${t('sidebar.account')}: ${accountLabel}`"
          @click="openAccount">
          <span
            class="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary">
            <template v-if="session.signedIn">{{ accountInitial }}</template>
            <UIcon v-else name="i-tabler-user-circle" class="size-4" />
          </span>
          <template v-if="!collapsed">
            <span class="truncate font-medium text-default">{{ accountLabel }}</span>
          </template>
        </button>
      </div>

      <button
        type="button"
        class="mt-1 flex h-8 w-full items-center justify-center gap-1.5 rounded-md border-t border-default pt-1 text-[11px] text-dimmed transition-colors hover:bg-elevated hover:text-default"
        :title="collapsed ? t('sidebar.expand') : t('sidebar.collapse')"
        :aria-label="collapsed ? t('sidebar.expand') : t('sidebar.collapse')"
        @click="toggleCollapsed">
        <UIcon
          :name="
            collapsed
              ? 'i-tabler-layout-sidebar-left-expand'
              : 'i-tabler-layout-sidebar-left-collapse'
          "
          class="size-4" />
        <span v-if="!collapsed">{{ t('sidebar.collapse') }}</span>
      </button>
    </div>
  </aside>
</template>
