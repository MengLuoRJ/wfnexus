<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { authClient, sessionQueryKey, sessionQueryOptions } from '@/api/auth'
import {
  CODEX_SECTION_ICONS,
  CODEX_SECTION_KEYS,
  CODEX_SECTION_ROUTES,
  isCodexRouteName,
} from '@/lib/codex'
import { revokeWebPushDeviceOnLogout } from '@/lib/webPush'
import { useNotificationsStore } from '@/stores/notifications'
import { usePreferencesStore } from '@/stores/preferences'
import OfflineCacheButton from '@/components/OfflineCacheButton.vue'
import { clearOfflineSession, clearAccountOfflineData, isOfflineSessionMode, offlineSessionState } from '@/lib/offline/session'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const notifications = useNotificationsStore()
const { data: session, isPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const signingOut = ref(false)
const mobileMenuOpen = ref(false)
const codexMenuOpen = ref(false)
const codexNavWrapper = ref<HTMLElement | null>(null)
const codexTrigger = ref<HTMLElement | null>(null)
const codexMenuLeft = ref(0)
let codexCloseTimer: number | undefined
const userMenuOpen = ref(false)
const userMenuRef = ref<HTMLElement | null>(null)
let userMenuCloseTimer: number | undefined

const displayName = computed(() => {
  const current = user.value as (NonNullable<typeof user.value> & { nickname?: string | null }) | null
  return current?.nickname || current?.name || ''
})

const isAdmin = computed(() => {
  const current = user.value as (NonNullable<typeof user.value> & { role?: string }) | null
  return current?.role === 'admin' && !isOfflineSessionMode()
})

const isChineseLocale = computed(() => preferences.locale !== 'en-US')

type AdminTab = 'realtime' | 'users' | 'audit' | 'messages' | 'moderation' | 'tickets'

const adminTabs: Array<{ key: AdminTab; icon: string }> = [
  { key: 'realtime', icon: 'i-tabler-activity' },
  { key: 'users', icon: 'i-tabler-users' },
  { key: 'audit', icon: 'i-tabler-script' },
  { key: 'messages', icon: 'i-tabler-send' },
  { key: 'moderation', icon: 'i-tabler-shield-exclamation' },
  { key: 'tickets', icon: 'i-tabler-lifebuoy' },
]

const activeAdminTab = computed<AdminTab>(() => {
  const value = route.query.tab
  if (
    value === 'users' ||
    value === 'audit' ||
    value === 'messages' ||
    value === 'moderation' ||
    value === 'tickets'
  ) {
    return value
  }
  return 'realtime'
})

const adminMenuItems = computed<
  Array<{ key: AdminTab; label: string; icon: string; to: RouteLocationRaw; active: boolean }>
>(() =>
  adminTabs.map((tab) => ({
    ...tab,
    label: t(`adminCenter.tabs.${tab.key}`),
    to: tab.key === 'realtime' ? { name: 'admin-center' } : { name: 'admin-center', query: { tab: tab.key } },
    active: route.name === 'admin-center' && activeAdminTab.value === tab.key,
  })),
)

function clearUserMenuCloseTimer() {
  if (userMenuCloseTimer !== undefined) {
    window.clearTimeout(userMenuCloseTimer)
    userMenuCloseTimer = undefined
  }
}

function openUserMenu() {
  clearUserMenuCloseTimer()
  userMenuOpen.value = true
}

function scheduleUserMenuClose() {
  clearUserMenuCloseTimer()
  userMenuCloseTimer = window.setTimeout(() => {
    userMenuOpen.value = false
    userMenuCloseTimer = undefined
  }, 140)
}

function closeUserMenu() {
  clearUserMenuCloseTimer()
  userMenuOpen.value = false
}

function toggleUserMenu() {
  if (userMenuOpen.value) closeUserMenu()
  else openUserMenu()
}

function onUserMenuFocusOut(event: FocusEvent) {
  const wrapperEl = userMenuRef.value
  const next = event.relatedTarget
  if (wrapperEl && next instanceof Node && wrapperEl.contains(next)) return
  closeUserMenu()
}

const codexBoards = computed(() =>
  CODEX_SECTION_KEYS.map((key) => ({
    key,
    route: CODEX_SECTION_ROUTES[key],
    label: t(`codexHub.sections.${key}`),
    description: t(`codexHub.sectionDescriptions.${key}`),
    icon: CODEX_SECTION_ICONS[key],
  })),
)

function positionCodexMenu() {
  const wrapperEl = codexNavWrapper.value
  const triggerEl = codexTrigger.value
  if (!wrapperEl || !triggerEl) return
  const wrapperRect = wrapperEl.getBoundingClientRect()
  const triggerRect = triggerEl.getBoundingClientRect()
  codexMenuLeft.value = Math.max(0, triggerRect.left - wrapperRect.left)
}

function clearCodexCloseTimer() {
  if (codexCloseTimer !== undefined) {
    window.clearTimeout(codexCloseTimer)
    codexCloseTimer = undefined
  }
}

function openCodexMenu() {
  clearCodexCloseTimer()
  positionCodexMenu()
  codexMenuOpen.value = true
}

function scheduleCodexClose() {
  clearCodexCloseTimer()
  codexCloseTimer = window.setTimeout(() => {
    codexMenuOpen.value = false
    codexCloseTimer = undefined
  }, 140)
}

function closeCodexMenu() {
  clearCodexCloseTimer()
  codexMenuOpen.value = false
}

function onCodexFocusOut(event: FocusEvent) {
  const wrapperEl = codexNavWrapper.value
  const next = event.relatedTarget
  if (wrapperEl && next instanceof Node && wrapperEl.contains(next)) return
  closeCodexMenu()
}

onBeforeUnmount(() => {
  clearCodexCloseTimer()
  clearUserMenuCloseTimer()
})

watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false
    closeCodexMenu()
    closeUserMenu()
  },
)

watch(user, (value) => {
  if (!value) closeUserMenu()
})

const navItems = computed(() => {
  return [
    { name: 'home', label: t('nav.home') },
    { name: 'world-state', label: t('nav.worldState') },
    { name: 'planning', label: t('nav.planning') },
    { name: 'fissures', label: t('nav.fissuresRelics') },
    { name: 'codex-home', label: t('nav.codex') },
    { name: 'community', label: t('nav.community') },
    { name: 'riven', label: t('nav.riven') },
    { name: 'market-home', label: t('nav.market') },
  ]
})

const navBeforeCodex = computed(() => {
  const index = navItems.value.findIndex((item) => item.name === 'codex-home')
  return navItems.value.slice(0, index)
})

const navAfterCodex = computed(() => {
  const index = navItems.value.findIndex((item) => item.name === 'codex-home')
  return navItems.value.slice(index + 1)
})

const codexNavLabel = computed(() => t('nav.codex'))

function isNavActive(name: string): boolean {
  if (name === 'codex-home') {
    return (
      route.name === 'codex-home' ||
      (typeof route.name === 'string' && (route.name.startsWith('codex-') || isCodexRouteName(route.name)))
    )
  }
  if (name === 'community') {
    return (
      route.name === 'community' ||
      (typeof route.name === 'string' && route.name.startsWith('community-'))
    )
  }
  if (name === 'market-home') {
    return typeof route.name === 'string' && route.name.startsWith('market-')
  }
  return route.name === name
}

async function handleSignOut() {
  if (signingOut.value) return
  signingOut.value = true
  closeUserMenu()
  const offlineUserId = offlineSessionState.snapshot?.id
  if (offlineUserId) await clearAccountOfflineData(offlineUserId).catch(() => undefined)
  clearOfflineSession()
  try {
    await revokeWebPushDeviceOnLogout()
  } catch {
    // Ignore Web Push cleanup failures during sign-out.
  }
  try {
    await authClient.signOut()
  } finally {
    notifications.reset()
    queryClient.removeQueries({ queryKey: ['notifications'] })
    queryClient.removeQueries({ queryKey: ['notifications-unread'] })
    queryClient.removeQueries({ queryKey: ['subscriptions'] })
    queryClient.removeQueries({ queryKey: ['notification-devices'] })
    queryClient.removeQueries({ queryKey: ['notification-settings'] })
    queryClient.setQueryData(sessionQueryKey, null)
    queryClient.removeQueries({ queryKey: ['me'] })
    queryClient.removeQueries({ queryKey: ['todos'] })
    queryClient.removeQueries({ queryKey: ['codex'] })
    queryClient.removeQueries({ queryKey: ['crafting', 'goals'] })
    queryClient.removeQueries({ queryKey: ['planning', 'materials'] })
    queryClient.removeQueries({ queryKey: ['community'] })
    queryClient.removeQueries({ queryKey: ['market'] })
    queryClient.removeQueries({ queryKey: ['messages'] })
    signingOut.value = false
    await router.push({ name: 'home' })
  }
}
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-default bg-default/85 backdrop-blur">
    <div class="mx-auto flex w-full max-w-[1440px] items-center gap-2 px-4 py-2.5 sm:h-16 sm:gap-3 sm:px-6 sm:py-0">
      <RouterLink
        :to="{ name: 'home' }"
        class="flex shrink-0 items-center gap-[7px] font-semibold text-highlighted"
      >
        <img
          src="/wfnexus-mark.svg"
          alt=""
          width="36"
          height="36"
          class="size-9 shrink-0 drop-shadow-sm"
          data-testid="brand-logo"
        />
        <span class="flex flex-col items-center gap-px text-center leading-none">
          <span class="text-base leading-none font-semibold text-highlighted">{{ t('common.appName') }}</span>
          <span class="text-[10px] leading-none font-medium uppercase tracking-[0.12em] text-muted sm:text-[11px]">
            {{ t('common.brandFullName') }}
          </span>
        </span>
      </RouterLink>

      <div ref="codexNavWrapper" class="relative ml-2 hidden min-w-0 flex-1 lg:block">
        <nav class="flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <UButton
            v-for="item in navBeforeCodex"
            :key="item.name"
            :to="{ name: item.name }"
            variant="ghost"
            color="neutral"
            size="sm"
            class="shrink-0 px-2"
            :class="isNavActive(item.name) ? 'bg-primary/10 text-primary' : ''"
            :aria-current="isNavActive(item.name) ? 'page' : undefined"
          >
            {{ item.label }}
          </UButton>

          <div
            ref="codexTrigger"
            class="shrink-0"
            @mouseenter="openCodexMenu"
            @mouseleave="scheduleCodexClose"
          >
            <UButton
              :to="{ name: 'codex-home' }"
              variant="ghost"
              color="neutral"
              size="sm"
              class="shrink-0 px-2"
              :class="isNavActive('codex-home') ? 'bg-primary/10 text-primary' : ''"
              :aria-current="isNavActive('codex-home') ? 'page' : undefined"
              aria-haspopup="true"
              :aria-expanded="codexMenuOpen"
              aria-controls="codex-nav-dropdown"
              data-testid="nav-codex"
              @click="closeCodexMenu"
            >
              {{ codexNavLabel }}
              <UIcon
                name="i-tabler-chevron-down"
                class="size-3.5 transition-transform duration-200"
                :class="codexMenuOpen ? 'rotate-180' : ''"
              />
            </UButton>
          </div>

          <UButton
            v-for="item in navAfterCodex"
            :key="item.name"
            :to="{ name: item.name }"
            variant="ghost"
            color="neutral"
            size="sm"
            class="shrink-0 px-2"
            :class="isNavActive(item.name) ? 'bg-primary/10 text-primary' : ''"
            :aria-current="isNavActive(item.name) ? 'page' : undefined"
          >
            {{ item.label }}
          </UButton>
        </nav>

        <div
          v-show="codexMenuOpen"
          id="codex-nav-dropdown"
          class="absolute top-full z-50 pt-1.5"
          :style="{ left: `${codexMenuLeft}px` }"
          data-testid="nav-codex-dropdown"
          @mouseenter="openCodexMenu"
          @mouseleave="scheduleCodexClose"
          @focusin="openCodexMenu"
          @focusout="onCodexFocusOut"
          @keydown.escape="closeCodexMenu"
        >
          <div class="w-64 rounded-xl border border-default bg-default p-1.5 shadow-lg" role="menu">
            <RouterLink
              v-for="board in codexBoards"
              :key="board.key"
              :to="{ name: board.route }"
              role="menuitem"
              class="flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
              :class="route.name === board.route ? 'bg-primary/10' : ''"
              :data-testid="`nav-codex-${board.key}`"
              @click="closeCodexMenu"
            >
              <span
                class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
              >
                <UIcon :name="board.icon" class="size-4" />
              </span>
              <span class="min-w-0">
                <span class="block text-sm font-medium text-highlighted">{{ board.label }}</span>
                <span class="mt-0.5 block text-xs leading-4 text-muted">
                  {{ board.description }}
                </span>
              </span>
            </RouterLink>
          </div>
        </div>
      </div>

      <div class="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        <div
          class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
          role="group"
          :aria-label="t('nav.switchRealmLabel')"
          data-testid="realm-switch"
        >
          <button
            type="button"
            class="rounded-full px-2 py-1 text-[11px] font-medium transition-colors sm:px-2.5 sm:text-xs"
            :class="
              preferences.realm === 'global'
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="preferences.realm === 'global'"
            data-testid="realm-global"
            @click="preferences.setRealm('global')"
          >
            {{ t('nav.realmGlobal') }}
          </button>
          <button
            type="button"
            class="rounded-full px-2 py-1 text-[11px] font-medium transition-colors sm:px-2.5 sm:text-xs"
            :class="
              preferences.realm === 'cn'
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="preferences.realm === 'cn'"
            data-testid="realm-cn"
            @click="preferences.setRealm('cn')"
          >
            {{ t('nav.realmCn') }}
          </button>
        </div>

        <div
          class="inline-flex items-center rounded-full border border-default bg-elevated/60 p-0.5"
          role="group"
          :aria-label="t('nav.switchLanguageLabel')"
          data-testid="language-switch"
        >
          <button
            type="button"
            class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
            :class="
              isChineseLocale
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="isChineseLocale"
            data-testid="language-zh"
            @click="preferences.setLocale('zh-CN')"
          >
            {{ t('nav.languageZh') }}
          </button>
          <button
            type="button"
            class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            :class="
              preferences.locale === 'en-US'
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="preferences.locale === 'en-US'"
            :aria-disabled="preferences.realm === 'cn'"
            :disabled="preferences.realm === 'cn'"
            :title="preferences.realm === 'cn' ? t('nav.cnForcesZh') : undefined"
            data-testid="language-en"
            @click="preferences.setLocale('en-US')"
          >
            {{ t('nav.languageEn') }}
          </button>
        </div>

        <OfflineCacheButton />

        <div
          v-if="isPending"
          class="hidden h-8 w-24 animate-pulse rounded-md bg-elevated sm:block"
          aria-hidden="true"
        />

        <template v-else-if="user">
          <RouterLink
            :to="{ name: 'notifications' }"
            class="relative flex size-9 shrink-0 items-center justify-center rounded-full border border-default bg-elevated/70 text-toned transition-colors hover:border-primary/40 hover:bg-elevated hover:text-highlighted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            :aria-label="t('nav.notifications')"
            data-testid="header-notifications"
            @click="closeUserMenu"
          >
            <UIcon name="i-tabler-bell" class="size-5" />
            <span
              v-if="notifications.unreadCount > 0"
              class="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] leading-4 font-semibold text-white"
              data-testid="header-notifications-badge"
            >
              {{ notifications.unreadCount > 99 ? '99+' : notifications.unreadCount }}
            </span>
          </RouterLink>

          <div
            ref="userMenuRef"
            class="relative"
            @mouseenter="openUserMenu"
            @mouseleave="scheduleUserMenuClose"
            @focusin="openUserMenu"
            @focusout="onUserMenuFocusOut"
            @keydown.escape="closeUserMenu"
          >
            <button
              type="button"
              class="flex size-9 items-center justify-center rounded-full border border-default bg-elevated/70 text-toned transition-colors hover:border-primary/40 hover:bg-elevated hover:text-highlighted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              :aria-label="t('nav.personalCenter')"
              aria-haspopup="true"
              :aria-expanded="userMenuOpen"
              aria-controls="header-user-dropdown"
              data-testid="header-user-avatar"
              @click="toggleUserMenu"
            >
              <UIcon name="i-tabler-user" class="size-5" />
            </button>

            <div
              v-show="userMenuOpen"
              id="header-user-dropdown"
              class="absolute top-full right-0 z-50 pt-2"
              data-testid="header-user-dropdown"
              role="menu"
            >
              <div
                class="overflow-hidden rounded-2xl border border-default bg-default p-1.5 shadow-xl"
                :class="isAdmin ? 'w-72' : 'w-60'"
              >
                <div class="px-3 pt-2.5 pb-3">
                  <p class="text-[11px] font-medium tracking-wide text-muted uppercase">
                    {{ t('nav.nickname') }}
                  </p>
                  <p
                    class="mt-1 truncate text-base font-semibold text-highlighted"
                    :title="displayName"
                    data-testid="header-user-nickname"
                  >
                    {{ displayName }}
                  </p>
                </div>
                <div class="mx-1 mb-1 border-t border-default" />
                <RouterLink
                  :to="{ name: 'notifications' }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-notifications"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-bell" class="size-4" />
                  <span class="flex-1">{{ t('nav.notifications') }}</span>
                  <span
                    v-if="notifications.unreadCount > 0"
                    class="rounded-full bg-error/10 px-1.5 text-[11px] font-semibold text-error"
                  >
                    {{ notifications.unreadCount }}
                  </span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'subscriptions' }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-subscriptions"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-bell-ringing" class="size-4" />
                  <span>{{ t('nav.subscriptions') }}</span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'account' }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-highlighted transition-colors hover:bg-elevated focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-profile"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-user-circle" class="size-4 text-primary" />
                  <span>{{ t('nav.personalCenter') }}</span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'market-me' }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-market"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-building-store" class="size-4" />
                  <span>{{ t('settings.tabMarket') }}</span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'account', query: { tab: 'spaces' } }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-spaces"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-database" class="size-4" />
                  <span>{{ t('settings.tabSpaces') }}</span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'account', query: { tab: 'security' } }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-security"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-shield-check" class="size-4" />
                  <span>{{ t('settings.tabSecurity') }}</span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'account', query: { tab: 'messages' } }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-messages"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-mail" class="size-4" />
                  <span>{{ t('settings.tabMessages') }}</span>
                </RouterLink>
                <RouterLink
                  :to="{ name: 'account', query: { tab: 'feedback' } }"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none"
                  data-testid="header-menu-feedback"
                  @click="closeUserMenu"
                >
                  <UIcon name="i-tabler-lifebuoy" class="size-4" />
                  <span>{{ t('settings.tabFeedback') }}</span>
                </RouterLink>
                <template v-if="isAdmin">
                  <div class="mx-1 my-1 border-t border-default" />
                  <div class="rounded-xl bg-elevated/40 p-1.5" data-testid="header-menu-admin-section">
                    <p class="flex items-center gap-2 px-2 pt-1.5 pb-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
                      <UIcon name="i-tabler-shield-check" class="size-3.5 text-primary" />
                      <span>{{ t('adminCenter.navLabel') }}</span>
                    </p>
                    <div class="grid grid-cols-2 gap-0.5">
                      <RouterLink
                        v-for="item in adminMenuItems"
                        :key="item.key"
                        :to="item.to"
                        role="menuitem"
                        class="flex items-center gap-2 rounded-lg px-2 py-2 text-xs leading-4 font-medium transition-colors focus-visible:bg-elevated focus-visible:outline-none"
                        :class="
                          item.active
                            ? 'bg-primary/10 text-primary'
                            : 'text-toned hover:bg-elevated hover:text-highlighted'
                        "
                        :data-testid="`header-admin-${item.key}`"
                        @click="closeUserMenu"
                      >
                        <UIcon :name="item.icon" class="size-3.5 shrink-0" />
                        <span>{{ item.label }}</span>
                      </RouterLink>
                    </div>
                  </div>
                </template>
                <div class="mx-1 my-1 border-t border-default" />
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-toned transition-colors hover:bg-elevated hover:text-highlighted focus-visible:bg-elevated focus-visible:outline-none disabled:opacity-60"
                  :disabled="signingOut"
                  data-testid="header-menu-logout"
                  @click="handleSignOut"
                >
                  <UIcon name="i-tabler-logout" class="size-4" />
                  <span>{{ signingOut ? t('nav.signingOut') : t('nav.logout') }}</span>
                </button>
              </div>
            </div>
          </div>
        </template>

        <UButton
          v-else
          :to="{ name: 'login' }"
          size="sm"
          class="hidden sm:inline-flex"
          data-testid="header-login"
        >
          {{ t('nav.login') }}
        </UButton>

        <UButton
          variant="ghost"
          color="neutral"
          size="sm"
          icon="i-tabler-menu-2"
          class="lg:hidden"
          :aria-label="t('nav.menuLabel')"
          :aria-expanded="mobileMenuOpen"
          aria-controls="mobile-nav"
          data-testid="mobile-menu-toggle"
          @click="mobileMenuOpen = !mobileMenuOpen"
        />
      </div>
    </div>

    <div
      v-if="mobileMenuOpen"
      id="mobile-nav"
      class="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-default lg:hidden"
      data-testid="mobile-nav"
    >
      <nav class="mx-auto w-full max-w-[1440px] space-y-1 px-4 py-3 sm:px-6" :aria-label="t('nav.menuLabel')">
        <template v-for="item in navItems" :key="item.name">
          <RouterLink
            :to="{ name: item.name }"
            class="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors"
            :class="
              isNavActive(item.name)
                ? 'bg-primary/10 text-primary'
                : 'text-toned hover:bg-elevated'
            "
            :aria-current="isNavActive(item.name) ? 'page' : undefined"
            :data-testid="`mobile-nav-${item.name}`"
          >
            <span>{{ item.label }}</span>
            <UIcon v-if="isNavActive(item.name)" name="i-tabler-check" class="size-4" />
          </RouterLink>

          <div
            v-if="item.name === 'codex-home'"
            class="ms-3 space-y-0.5 border-s border-default ps-3"
            data-testid="mobile-nav-codex-boards"
          >
            <RouterLink
              v-for="board in codexBoards"
              :key="board.key"
              :to="{ name: board.route }"
              class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors"
              :class="
                route.name === board.route
                  ? 'bg-primary/10 text-primary'
                  : 'text-toned hover:bg-elevated'
              "
              :data-testid="`mobile-nav-codex-${board.key}`"
            >
              <UIcon :name="board.icon" class="size-4 shrink-0" />
              <span>{{ board.label }}</span>
            </RouterLink>
          </div>
        </template>

        <div class="mt-3 border-t border-default pt-3">
          <div v-if="isPending" class="h-8 animate-pulse rounded-md bg-elevated" />
          <template v-else-if="user">
            <p class="mb-2 truncate px-1 text-sm font-medium text-highlighted">
              {{ displayName }}
            </p>
            <UButton
              :to="{ name: 'account' }"
              variant="outline"
              color="neutral"
              size="sm"
              class="mb-2 w-full"
              data-testid="mobile-personal-center"
              @click="mobileMenuOpen = false"
            >
              {{ t('nav.personalCenter') }}
            </UButton>
            <UButton
              :to="{ name: 'notifications' }"
              variant="outline"
              color="neutral"
              size="sm"
              class="mb-2 w-full"
              icon="i-tabler-bell"
              data-testid="mobile-notifications"
              @click="mobileMenuOpen = false"
            >
              {{ t('nav.notifications') }}<template v-if="notifications.unreadCount > 0"> ({{ notifications.unreadCount }})</template>
            </UButton>
            <UButton
              :to="{ name: 'subscriptions' }"
              variant="outline"
              color="neutral"
              size="sm"
              class="mb-2 w-full"
              icon="i-tabler-bell-ringing"
              data-testid="mobile-subscriptions"
              @click="mobileMenuOpen = false"
            >
              {{ t('nav.subscriptions') }}
            </UButton>
            <UButton
              :to="{ name: 'market-me' }"
              variant="outline"
              color="neutral"
              size="sm"
              class="mb-2 w-full"
              icon="i-tabler-building-store"
              data-testid="mobile-market-center"
              @click="mobileMenuOpen = false"
            >
              {{ t('settings.tabMarket') }}
            </UButton>
            <UButton
              v-if="isAdmin"
              :to="{ name: 'admin-center' }"
              variant="outline"
              color="primary"
              size="sm"
              class="mb-2 w-full"
              icon="i-tabler-shield-check"
              data-testid="mobile-admin-center"
              @click="mobileMenuOpen = false"
            >
              {{ t('adminCenter.navLabel') }}
            </UButton>
            <UButton
              variant="outline"
              color="neutral"
              size="sm"
              class="w-full"
              :loading="signingOut"
              data-testid="mobile-logout"
              @click="handleSignOut"
            >
              {{ t('nav.logout') }}
            </UButton>
          </template>
          <div v-else>
            <UButton
              :to="{ name: 'login' }"
              size="sm"
              class="w-full"
              data-testid="mobile-login"
            >
              {{ t('nav.login') }}
            </UButton>
          </div>
        </div>
      </nav>
    </div>
  </header>
</template>
