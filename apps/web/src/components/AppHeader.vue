<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { authClient, sessionQueryKey, sessionQueryOptions } from '@/api/auth'
import {
  CODEX_SECTION_ICONS,
  CODEX_SECTION_KEYS,
  CODEX_SECTION_ROUTES,
  isCodexRouteName,
} from '@/lib/codex'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const { data: session, isPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)
const signingOut = ref(false)
const mobileMenuOpen = ref(false)
const codexMenuOpen = ref(false)
const codexNavWrapper = ref<HTMLElement | null>(null)
const codexTrigger = ref<HTMLElement | null>(null)
const codexMenuLeft = ref(0)
let codexCloseTimer: number | undefined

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

onBeforeUnmount(clearCodexCloseTimer)

watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false
    closeCodexMenu()
  },
)

const navItems = computed(() => {
  const items: { name: string; label: string }[] = [
    { name: 'home', label: t('nav.home') },
    { name: 'world-state', label: t('nav.worldState') },
    { name: 'fissures', label: t('nav.fissuresRelics') },
    { name: 'riven', label: t('nav.riven') },
    { name: 'codex-home', label: t('nav.codex') },
    { name: 'planning', label: t('nav.planning') },
    { name: 'community', label: t('nav.community') },
  ]
  if (user.value) {
    items.push({ name: 'account-settings', label: t('nav.accountSettings') })
  }
  return items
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
  return route.name === name
}

async function handleSignOut() {
  if (signingOut.value) return
  signingOut.value = true
  try {
    await authClient.signOut()
  } finally {
    queryClient.setQueryData(sessionQueryKey, null)
    queryClient.removeQueries({ queryKey: ['me'] })
    queryClient.removeQueries({ queryKey: ['todos'] })
    queryClient.removeQueries({ queryKey: ['codex'] })
    queryClient.removeQueries({ queryKey: ['crafting', 'goals'] })
    queryClient.removeQueries({ queryKey: ['planning', 'materials'] })
    queryClient.removeQueries({ queryKey: ['community'] })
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
                name="i-lucide-chevron-down"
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
          :aria-label="t('nav.switchLanguageLabel')"
          data-testid="language-switch"
        >
          <button
            type="button"
            class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
            :class="
              preferences.locale === 'zh-CN'
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="preferences.locale === 'zh-CN'"
            data-testid="language-zh"
            @click="preferences.setLocale('zh-CN')"
          >
            {{ t('nav.languageZh') }}
          </button>
          <button
            type="button"
            class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
            :class="
              preferences.locale === 'en-US'
                ? 'bg-primary text-inverted shadow-sm'
                : 'text-muted hover:text-highlighted'
            "
            :aria-pressed="preferences.locale === 'en-US'"
            data-testid="language-en"
            @click="preferences.setLocale('en-US')"
          >
            {{ t('nav.languageEn') }}
          </button>
        </div>

        <div
          v-if="isPending"
          class="hidden h-8 w-24 animate-pulse rounded-md bg-elevated sm:block"
          aria-hidden="true"
        />

        <template v-else-if="user">
          <UBadge color="neutral" variant="soft" class="hidden xl:inline-flex">
            {{ user.name }}
          </UBadge>
          <UButton
            variant="outline"
            color="neutral"
            size="sm"
            class="hidden sm:inline-flex"
            :loading="signingOut"
            @click="handleSignOut"
          >
            {{ t('nav.logout') }}
          </UButton>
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
          icon="i-lucide-menu"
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
            <UIcon v-if="isNavActive(item.name)" name="i-lucide-check" class="size-4" />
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
              {{ user.name }}
            </p>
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
