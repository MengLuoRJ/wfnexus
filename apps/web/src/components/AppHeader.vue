<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { authClient, sessionQueryKey, sessionQueryOptions } from '@/api/auth'
import { isCodexRouteName } from '@/lib/codex'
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

watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false
  },
)

const navItems = computed(() => {
  const items: { name: string; label: string }[] = [
    { name: 'home', label: t('nav.home') },
    { name: 'world-state', label: t('nav.worldState') },
    { name: 'fissures', label: t('nav.fissuresRelics') },
    { name: 'items', label: t('nav.items') },
    { name: 'mods', label: t('nav.mods') },
    { name: 'riven', label: t('nav.riven') },
    { name: 'resources', label: t('nav.resources') },
    { name: 'drops', label: t('nav.drops') },
    { name: 'codex-enemies', label: t('nav.codex') },
    { name: 'planning', label: t('nav.planning') },
    { name: 'community', label: t('nav.community') },
  ]
  if (user.value) {
    items.push({ name: 'account-settings', label: t('nav.accountSettings') })
  }
  return items
})

function isNavActive(name: string): boolean {
  if (name === 'codex-enemies') return isCodexRouteName(route.name)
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
        class="flex shrink-0 items-center gap-2.5 font-semibold text-highlighted"
      >
        <img
          src="/wfnexus-mark.svg"
          alt=""
          width="36"
          height="36"
          class="size-9 shrink-0 drop-shadow-sm"
          data-testid="brand-logo"
        />
        <span class="flex flex-col leading-none">
          <span class="text-base font-semibold text-highlighted">{{ t('common.appName') }}</span>
          <span class="mt-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted sm:text-[11px]">
            {{ t('common.brandFullName') }}
          </span>
        </span>
      </RouterLink>

      <nav class="ml-2 hidden min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] lg:flex [&::-webkit-scrollbar]:hidden">
        <UButton
          v-for="item in navItems"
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
        <RouterLink
          v-for="item in navItems"
          :key="item.name"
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
