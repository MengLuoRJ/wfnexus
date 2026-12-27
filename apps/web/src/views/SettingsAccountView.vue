<script setup lang="ts">
import { computed, ref } from 'vue'
import { useHead } from '@unhead/vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryKey, sessionQueryOptions } from '@/api/auth'
import { getApiErrorCode } from '@/api/http'
import { fetchMe, updateNickname, type PlayerSpace } from '@/api/me'
import { isOfflineSessionMode } from '@/lib/offline/session'
import AccountFeedbackPanel from '@/components/AccountFeedbackPanel.vue'
import AccountMessagesPanel from '@/components/AccountMessagesPanel.vue'
import AccountSecurityPanel from '@/components/AccountSecurityPanel.vue'
import AccountDeletionPanel from '@/components/AccountDeletionPanel.vue'
import SettingsExperienceCard from '@/components/SettingsExperienceCard.vue'
import SettingsRewardCard from '@/components/SettingsRewardCard.vue'
import {
  NICKNAME_ISSUE_KEYS,
  getNicknameIssue,
  normalizeNickname,
} from '@/lib/nickname'

type AccountTab = 'profile' | 'spaces' | 'security' | 'messages' | 'feedback'

const NICKNAME_SERVER_ERROR_KEYS: Record<string, string> = {
  NICKNAME_TOO_SHORT: 'settings.nicknameErrors.tooShort',
  NICKNAME_TOO_LONG: 'settings.nicknameErrors.tooLong',
  NICKNAME_INVALID_CHARS: 'settings.nicknameErrors.invalidChars',
  NICKNAME_INVALID_EDGE: 'settings.nicknameErrors.invalidEdge',
  NICKNAME_UNCHANGED: 'settings.nicknameErrors.unchanged',
  NICKNAME_TAKEN: 'settings.nicknameErrors.taken',
  NICKNAME_COOLDOWN: 'settings.nicknameErrors.cooldown',
}

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const toast = useToast()

useHead({ title: computed(() => t('meta.settingsTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const sessionUser = computed(() => session.value?.user ?? null)
const offlineMode = computed(() => isOfflineSessionMode())

const { data: me, isPending, isError, refetch } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
  enabled: computed(() => Boolean(sessionUser.value)),
})

const spaces = computed(() => me.value?.spaces ?? [])

const activeTab = computed<AccountTab>(() => {
  if (offlineMode.value) return 'profile'
  const value = route.query.tab
  if (value === 'spaces' || value === 'security' || value === 'messages' || value === 'feedback') {
    return value
  }
  return 'profile'
})

const tabs = computed<Array<{ key: AccountTab; label: string; icon: string }>>(() => {
  const all: Array<{ key: AccountTab; label: string; icon: string }> = [
    { key: 'profile', label: t('settings.tabProfile'), icon: 'i-tabler-user-circle' },
    { key: 'spaces', label: t('settings.tabSpaces'), icon: 'i-tabler-database' },
    { key: 'security', label: t('settings.tabSecurity'), icon: 'i-tabler-shield-check' },
    { key: 'messages', label: t('settings.tabMessages'), icon: 'i-tabler-mail' },
    { key: 'feedback', label: t('settings.tabFeedback'), icon: 'i-tabler-lifebuoy' },
  ]
  return offlineMode.value ? all.filter((tab) => tab.key === 'profile') : all
})

const displayName = computed(() => me.value?.user.nickname || me.value?.user.name || '')
const nicknameLocked = computed(() => Boolean(me.value?.user.nicknameNextChangeAt))
const nicknameCooldownText = computed(() => {
  const next = me.value?.user.nicknameNextChangeAt
  if (!next) return ''
  const date = new Date(next)
  if (Number.isNaN(date.getTime())) return ''
  return t('settings.nicknameCooldown', {
    date: new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(date),
  })
})

const nicknameOpen = ref(false)
const nicknameInput = ref('')
const nicknameSaving = ref(false)
const nicknameError = ref('')

function openNicknameDialog() {
  if (offlineMode.value) return
  nicknameInput.value = displayName.value
  nicknameError.value = ''
  nicknameOpen.value = true
}

async function saveNickname() {
  if (nicknameSaving.value || offlineMode.value) return
  const issue = getNicknameIssue(nicknameInput.value)
  if (issue) {
    nicknameError.value = t(NICKNAME_ISSUE_KEYS[issue])
    return
  }
  const nickname = normalizeNickname(nicknameInput.value)
  if (nickname.toLowerCase() === displayName.value.toLowerCase()) {
    nicknameError.value = t('settings.nicknameErrors.unchanged')
    return
  }
  nicknameSaving.value = true
  nicknameError.value = ''
  try {
    await updateNickname(nickname)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['me'] }),
      queryClient.invalidateQueries({ queryKey: sessionQueryKey }),
    ])
    toast.add({
      title: t('settings.nicknameUpdated'),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    nicknameOpen.value = false
  } catch (error) {
    const code = getApiErrorCode(error)
    const key = code ? NICKNAME_SERVER_ERROR_KEYS[code] : undefined
    nicknameError.value = key ? t(key) : t('settings.nicknameErrors.failed')
  } finally {
    nicknameSaving.value = false
  }
}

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
        <UIcon name="i-tabler-user" class="size-6" />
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
          <RouterLink
            v-if="!offlineMode"
            :to="{ name: 'market-me' }"
            class="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap text-toned transition-colors hover:bg-elevated/80 hover:text-highlighted"
            data-testid="account-nav-market"
          >
            <UIcon name="i-tabler-building-store" class="size-4 shrink-0" />
            <span>{{ t('settings.tabMarket') }}</span>
          </RouterLink>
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
              icon="i-tabler-alert-circle"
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
            <UAlert
              v-if="offlineMode"
              color="warning"
              variant="subtle"
              icon="i-tabler-wifi-off"
              :title="t('offlineCache.offlineAccountTitle')"
              :description="t('offlineCache.offlineAccountDescription')"
              data-testid="account-offline-notice"
            />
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
                  <dd class="mt-1 flex flex-wrap items-center gap-2 text-sm text-highlighted">
                    <span>{{ displayName }}</span>
                    <UButton
                      v-if="!nicknameLocked && !offlineMode"
                      variant="outline"
                      color="neutral"
                      size="xs"
                      icon="i-tabler-pencil"
                      data-testid="nickname-edit"
                      @click="openNicknameDialog"
                    >
                      {{ t('settings.nicknameEdit') }}
                    </UButton>
                  </dd>
                  <p
                    v-if="nicknameLocked"
                    class="mt-1 text-xs text-muted"
                    data-testid="nickname-cooldown"
                  >
                    {{ nicknameCooldownText }}
                  </p>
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
                <div v-if="!offlineMode">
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

            <div v-if="!offlineMode" class="grid gap-4 md:grid-cols-2">
              <SettingsRewardCard kind="prestige" />
              <SettingsRewardCard kind="points" />
            </div>

            <SettingsExperienceCard v-if="!offlineMode" />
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

          <div v-else-if="activeTab === 'security'" class="space-y-5">
            <AccountSecurityPanel :email="me.user.email" />
            <AccountDeletionPanel />
          </div>

          <AccountMessagesPanel v-else-if="activeTab === 'messages'" />

          <AccountFeedbackPanel v-else />
        </template>
      </section>
    </div>

    <UModal
      v-model:open="nicknameOpen"
      :title="t('settings.nicknameModalTitle')"
      :description="t('settings.nicknameModalDescription')"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="saveNickname">
          <div>
            <label for="nickname-input" class="mb-1 block text-xs font-medium text-muted">
              {{ t('settings.nickname') }}
            </label>
            <UInput
              id="nickname-input"
              v-model="nicknameInput"
              :maxlength="16"
              class="w-full"
              :placeholder="t('settings.nicknamePlaceholder')"
              data-testid="nickname-input"
            />
            <p class="mt-1 text-xs leading-5 text-muted">{{ t('settings.nicknameRules') }}</p>
          </div>
          <UAlert
            v-if="nicknameError"
            color="error"
            variant="subtle"
            icon="i-tabler-alert-circle"
            :description="nicknameError"
            data-testid="nickname-error"
          />
          <div class="flex justify-end gap-2">
            <UButton
              variant="outline"
              color="neutral"
              :disabled="nicknameSaving"
              data-testid="nickname-cancel"
              @click="nicknameOpen = false"
            >
              {{ t('settings.nicknameCancel') }}
            </UButton>
            <UButton type="submit" :loading="nicknameSaving" data-testid="nickname-save">
              {{ nicknameSaving ? t('settings.nicknameSaving') : t('settings.nicknameSave') }}
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
