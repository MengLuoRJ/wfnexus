<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import { fetchMe, type PlayerSpace } from '@/api/me'
import AccountFeedbackPanel from '@/components/AccountFeedbackPanel.vue'
import AccountMessagesPanel from '@/components/AccountMessagesPanel.vue'
import AccountSecurityPanel from '@/components/AccountSecurityPanel.vue'
import SettingsExperienceCard from '@/components/SettingsExperienceCard.vue'

type AccountTab = 'profile' | 'spaces' | 'security' | 'messages' | 'feedback'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

useHead({ title: computed(() => t('meta.settingsTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const sessionUser = computed(() => session.value?.user ?? null)

const { data: me, isPending, isError, refetch } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
  enabled: computed(() => Boolean(sessionUser.value)),
})

const spaces = computed(() => me.value?.spaces ?? [])
const isAdmin = computed(() => me.value?.user.role === 'admin')

const activeTab = computed<AccountTab>(() => {
  const value = route.query.tab
  if (value === 'spaces') return isAdmin.value ? 'profile' : 'spaces'
  if (value === 'feedback') return isAdmin.value ? 'profile' : 'feedback'
  if (value === 'security' || value === 'messages') return value
  return 'profile'
})

const tabs = computed<Array<{ key: AccountTab; label: string; icon: string }>>(() => {
  const items: Array<{ key: AccountTab; label: string; icon: string }> = [
    { key: 'profile', label: t('settings.tabProfile'), icon: 'i-lucide-circle-user-round' },
  ]
  if (!isAdmin.value) {
    items.push({ key: 'spaces', label: t('settings.tabSpaces'), icon: 'i-lucide-database' })
  }
  items.push(
    { key: 'security', label: t('settings.tabSecurity'), icon: 'i-lucide-shield-check' },
    { key: 'messages', label: t('settings.tabMessages'), icon: 'i-lucide-mail' },
  )
  if (!isAdmin.value) {
    items.push({ key: 'feedback', label: t('settings.tabFeedback'), icon: 'i-lucide-life-buoy' })
  }
  return items
})

const displayName = computed(() => me.value?.user.nickname || me.value?.user.name || '')

async function selectTab(tab: AccountTab) {
  if (activeTab.value === tab) return
  await router.replace({
    name: 'account',
    query: tab === 'profile' ? {} : { tab },
  })
}

function realmTitle(space: PlayerSpace) {
  return space.realm === 'global' ? t('settings.realmGlobal') : t('settings.realmCn')
}

function realmDescription(space: PlayerSpace) {
  return space.realm === 'global'
    ? t('settings.realmGlobalDescription')
    : t('settings.realmCnDescription')
}
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-5" data-testid="account-center-page">
    <div class="flex items-center gap-3">
      <span
        class="flex size-12 shrink-0 items-center justify-center rounded-full border border-default bg-elevated/70 text-toned"
        aria-hidden="true"
      >
        <UIcon name="i-lucide-user-round" class="size-6" />
      </span>
      <div class="min-w-0">
        <h1 class="truncate text-xl font-bold tracking-tight text-highlighted">
          {{ displayName || t('settings.title') }}
        </h1>
        <p class="mt-0.5 truncate text-sm text-muted">{{ me?.user.email ?? '' }}</p>
      </div>
    </div>

    <div class="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside class="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <nav
          class="flex gap-1.5 overflow-x-auto rounded-xl border border-default bg-elevated/20 p-2 lg:flex-col lg:overflow-visible"
          :aria-label="t('settings.tabsLabel')"
          data-testid="account-center-nav"
        >
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === tab.key
                ? 'bg-primary/10 text-primary'
                : 'text-toned hover:bg-elevated/80 hover:text-highlighted'
            "
            :aria-current="activeTab === tab.key ? 'page' : undefined"
            :data-testid="`account-tab-${tab.key}`"
            @click="selectTab(tab.key)"
          >
            <UIcon :name="tab.icon" class="size-4 shrink-0" />
            <span>{{ tab.label }}</span>
          </button>
        </nav>
      </aside>

      <section class="min-w-0 space-y-5">
        <UCard v-if="isPending && !me">
          <p class="text-sm text-muted">{{ t('settings.loadingSpaces') }}</p>
        </UCard>

        <UCard v-else-if="isError && !me">
          <div class="space-y-4">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :title="t('settings.loadFailedTitle')"
              :description="t('settings.loadFailedDescription')"
            />
            <UButton variant="outline" color="neutral" @click="refetch()">
              {{ t('common.retry') }}
            </UButton>
          </div>
        </UCard>

        <template v-else-if="me">
          <template v-if="activeTab === 'profile'">
            <UCard>
              <template #header>
                <h2 class="font-semibold text-highlighted">{{ t('settings.profileTitle') }}</h2>
                <p class="mt-1 text-sm text-muted">{{ t('settings.profileDescription') }}</p>
              </template>

              <dl class="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt class="text-xs font-medium tracking-wide text-muted uppercase">
                    {{ t('settings.nickname') }}
                  </dt>
                  <dd class="mt-1 text-sm text-highlighted">{{ displayName }}</dd>
                </div>
                <div>
                  <dt class="text-xs font-medium tracking-wide text-muted uppercase">
                    {{ t('settings.email') }}
                  </dt>
                  <dd class="mt-1 flex flex-wrap items-center gap-2 text-sm text-highlighted">
                    <span class="break-all">{{ me.user.email }}</span>
                    <UBadge :color="me.user.emailVerified ? 'success' : 'warning'" variant="soft" size="sm">
                      {{ me.user.emailVerified ? t('settings.emailVerified') : t('settings.emailUnverified') }}
                    </UBadge>
                  </dd>
                </div>
                <div>
                  <dt class="text-xs font-medium tracking-wide text-muted uppercase">
                    {{ t('settings.role') }}
                  </dt>
                  <dd class="mt-1">
                    <UBadge :color="me.user.role === 'admin' ? 'secondary' : 'neutral'" variant="soft" size="sm">
                      {{ me.user.role === 'admin' ? t('settings.roleAdmin') : t('settings.roleUser') }}
                    </UBadge>
                  </dd>
                </div>
              </dl>
            </UCard>

            <SettingsExperienceCard v-if="!isAdmin" />
          </template>

          <template v-else-if="activeTab === 'spaces'">
            <UCard>
              <template #header>
                <h2 class="font-semibold text-highlighted">{{ t('settings.spacesTitle') }}</h2>
                <p class="mt-1 text-sm text-muted">{{ t('settings.spacesDescription') }}</p>
              </template>

              <div class="grid gap-4 md:grid-cols-2">
                <article
                  v-for="space in spaces"
                  :key="space.id"
                  class="flex flex-col rounded-xl border border-default p-5"
                  :class="space.status === 'coming_soon' ? 'bg-elevated/30' : ''"
                >
                  <div class="flex items-start justify-between gap-3">
                    <h3 class="font-semibold text-highlighted">{{ realmTitle(space) }}</h3>
                    <UBadge
                      :color="space.status === 'active' ? 'success' : 'neutral'"
                      variant="soft"
                      class="shrink-0"
                    >
                      {{ space.status === 'active' ? t('settings.statusActive') : t('settings.statusComingSoon') }}
                    </UBadge>
                  </div>

                  <p class="mt-2 text-sm text-muted">{{ realmDescription(space) }}</p>

                  <div class="mt-4 flex flex-wrap items-center gap-2">
                    <UBadge color="neutral" variant="outline">
                      {{ t('settings.bindingUnbound') }}
                    </UBadge>
                    <span v-if="space.status === 'active'" class="text-xs text-muted">
                      {{ t('settings.currentFocus') }}
                    </span>
                  </div>

                  <div class="mt-4">
                    <span class="text-xs text-muted">{{ t('settings.spaceId') }}</span>
                    <p class="mt-0.5 font-mono text-xs break-all text-muted">{{ space.id }}</p>
                  </div>

                  <p class="mt-4 text-xs leading-5 text-muted">{{ t('settings.bindingNote') }}</p>

                  <div class="mt-auto pt-5">
                    <div class="border-t border-default pt-4">
                      <UButton block variant="outline" color="neutral" disabled>
                        {{
                          space.status === 'active'
                            ? t('settings.enterSpace')
                            : t('settings.spaceNotAvailable')
                        }}
                      </UButton>
                      <p class="mt-2 text-center text-xs text-muted">{{ t('settings.spaceContentNote') }}</p>
                    </div>
                  </div>
                </article>
              </div>
            </UCard>
          </template>

          <AccountSecurityPanel v-else-if="activeTab === 'security'" :email="me.user.email" />

          <AccountMessagesPanel v-else-if="activeTab === 'messages'" />

          <AccountFeedbackPanel v-else />
        </template>
      </section>
    </div>
  </div>
</template>
