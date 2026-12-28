<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import { updateNickname } from '@/api/me'
import { createCheckin, fetchCheckins, fetchExperience } from '@/api/experience'
import {
  changePasswordWithCode,
  fetchAccountSessions,
  fetchLoginHistory,
  requestPasswordChangeCode,
} from '@/api/security'
import { getApiErrorMessage, getApiErrorCode, getHttpStatus } from '@/api/http'
import { WEB_APP_URL } from '@/lib/env'
import { useSessionStore } from '@/stores/session'
import PageHeader from '@/components/PageHeader.vue'
import LoadingBlock from '@/components/LoadingBlock.vue'
import EmptyState from '@/components/EmptyState.vue'

const { t } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const session = useSessionStore()

const user = computed(() => session.user)
const nickname = ref('')
const savingNickname = ref(false)
const nicknameError = ref('')
const checkingIn = ref(false)

const checkinsQuery = useQuery({
  queryKey: computed(() => ['checkins', session.user?.id]),
  queryFn: () => fetchCheckins(1),
  enabled: computed(() => session.signedIn),
})
const experienceQuery = useQuery({
  queryKey: computed(() => ['experience', session.user?.id]),
  queryFn: () => fetchExperience(1),
  enabled: computed(() => session.signedIn),
})
const checkins = computed(() => checkinsQuery.data.value ?? null)
const experience = computed(() => experienceQuery.data.value ?? null)

const sessionsQuery = useQuery({
  queryKey: computed(() => ['account-sessions', session.user?.id]),
  queryFn: fetchAccountSessions,
  enabled: computed(() => session.signedIn),
})
const historyQuery = useQuery({
  queryKey: computed(() => ['login-history', session.user?.id]),
  queryFn: () => fetchLoginHistory(1),
  enabled: computed(() => session.signedIn),
})

const codeSending = ref(false)
const passwordSaving = ref(false)
const passwordForm = ref({ code: '', newPassword: '' })
const codeCooldown = ref(0)
const passwordError = ref('')

async function refreshAccountData() {
  await queryClient.invalidateQueries({ queryKey: ['checkins'] })
  await queryClient.invalidateQueries({ queryKey: ['experience'] })
}

async function saveNickname() {
  const value = nickname.value.trim()
  if (!value || value === (user.value?.nickname ?? '')) return
  savingNickname.value = true
  nicknameError.value = ''
  try {
    const response = await updateNickname(value)
    session.updateNickname(
      response.nickname,
      response.nicknameChangedAt,
      response.nicknameNextChangeAt,
    )
    nickname.value = response.nickname
    toast.add({ color: 'success', title: t('account.nicknameSaved') })
  } catch (error) {
    nicknameError.value = getApiErrorMessage(error)
  } finally {
    savingNickname.value = false
  }
}

async function checkIn() {
  if (checkingIn.value) return
  checkingIn.value = true
  try {
    const result = await createCheckin()
    toast.add({
      color: 'success',
      title: t('account.checkInSuccess'),
      description: `+${result.checkin.xpAwarded} XP`,
    })
  } catch (error) {
    if (getHttpStatus(error) === 409 || getApiErrorCode(error) === 'ALREADY_CHECKED_IN') {
      toast.add({ color: 'info', title: t('account.checkInAgain') })
    } else {
      toast.add({ color: 'error', title: getApiErrorMessage(error) })
    }
  } finally {
    await refreshAccountData()
    checkingIn.value = false
  }
}

async function requestCode() {
  if (codeSending.value || codeCooldown.value > 0) return
  codeSending.value = true
  passwordError.value = ''
  try {
    const result = await requestPasswordChangeCode()
    codeCooldown.value = Math.max(1, result.cooldownSeconds || 60)
    toast.add({
      color: 'success',
      title: t('account.codeSent'),
      description: `${result.expiresInSeconds}s`,
    })
    const timer = window.setInterval(() => {
      codeCooldown.value -= 1
      if (codeCooldown.value <= 0) window.clearInterval(timer)
    }, 1000)
  } catch (error) {
    passwordError.value = getApiErrorMessage(error)
  } finally {
    codeSending.value = false
  }
}

async function changePassword() {
  if (!passwordForm.value.code.trim() || passwordForm.value.newPassword.length < 8) {
    passwordError.value = t('auth.passwordTooShort')
    return
  }
  passwordSaving.value = true
  passwordError.value = ''
  try {
    await changePasswordWithCode({
      code: passwordForm.value.code.trim(),
      newPassword: passwordForm.value.newPassword,
    })
    toast.add({ color: 'success', title: t('account.passwordChanged') })
    passwordForm.value = { code: '', newPassword: '' }
    await session.signOut()
  } catch (error) {
    passwordError.value = getApiErrorMessage(error)
  } finally {
    passwordSaving.value = false
  }
}

function openWeb(path: string) {
  void window.wfnexus?.app.openExternal(`${WEB_APP_URL}${path}`)
}

function sourceLabel(source: string): string {
  if (source === 'checkin' || source === 'daily_checkin') return t('account.sourceCheckin')
  return t('account.sourceOther')
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : iso
}

function deviceFromUa(ua: string | null): string {
  if (!ua) return t('account.unknownDevice')
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua)
      ? 'macOS'
      : /Android/i.test(ua)
        ? 'Android'
        : /iPhone|iPad/i.test(ua)
          ? 'iOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Unknown'
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'App'
  return `${os} · ${browser}`
}

function spaceLabel(realm: string): string {
  return realm === 'cn' ? t('account.cnSpace') : t('account.globalSpace')
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('account.title')" :subtitle="t('account.subtitle')" />
    <div v-if="!session.signedIn" class="flex flex-1 items-center justify-center">
      <EmptyState
        icon="i-tabler-user-circle"
        :title="t('account.loginTitle')"
        :description="t('account.loginBody')">
        <UButton size="sm" to="/login">{{ t('common.goLogin') }}</UButton>
      </EmptyState>
    </div>
    <div
      v-else-if="user"
      class="wf-scroll -mr-2 grid min-h-0 flex-1 grid-cols-2 content-start gap-4 overflow-y-auto pr-2">
      <!-- Profile -->
      <section class="rounded-xl border border-default bg-elevated/35 p-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-default">{{ t('account.profile') }}</h2>
          <UButton
            size="xs"
            color="error"
            variant="subtle"
            icon="i-tabler-logout"
            @click="session.signOut()">
            {{ t('account.signOut') }}
          </UButton>
        </div>
        <div class="mt-3 flex items-center gap-3">
          <div
            class="flex size-14 items-center justify-center rounded-full bg-primary/15 text-xl font-semibold text-primary">
            {{ (user.nickname || user.name || 'T').slice(0, 1).toUpperCase() }}
          </div>
          <div class="min-w-0 flex-1">
            <div class="truncate text-base font-semibold text-default">
              {{ user.nickname || user.name }}
            </div>
            <div class="truncate text-xs text-muted">{{ user.email }}</div>
            <div class="mt-1 flex flex-wrap gap-1">
              <UBadge
                size="sm"
                :color="user.emailVerified ? 'success' : 'warning'"
                variant="subtle">
                {{ user.emailVerified ? t('auth.verifyEmailTitle') : t('auth.unverifiedBanner') }}
              </UBadge>
              <UBadge
                size="sm"
                :color="user.twoFactorEnabled ? 'success' : 'neutral'"
                variant="subtle">
                2FA ·
                {{
                  user.twoFactorEnabled
                    ? t('account.twoFactorEnabled')
                    : t('account.twoFactorDisabled')
                }}
              </UBadge>
              <UBadge v-if="user.role === 'admin'" size="sm" color="warning" variant="subtle">
                {{ t('account.roleAdmin') }}
              </UBadge>
            </div>
          </div>
        </div>
        <div class="mt-3 flex items-center gap-2">
          <UInput
            v-model="nickname"
            size="sm"
            class="flex-1"
            :placeholder="user.nickname || t('account.nicknamePlaceholder')"
            maxlength="32" />
          <UButton
            size="sm"
            :loading="savingNickname"
            :disabled="!nickname.trim() || nickname.trim() === (user.nickname || '')"
            @click="saveNickname">
            {{ t('account.saveNickname') }}
          </UButton>
        </div>
        <p v-if="nicknameError" class="mt-1 text-[11px] text-error">{{ nicknameError }}</p>
        <div class="mt-3 rounded-lg bg-default/50 px-2.5 py-2 text-[11px] text-muted">
          <div>
            {{ t('account.email') }}:
            <span class="wf-selectable text-default">{{ user.email }}</span>
          </div>
          <div class="mt-1">
            {{ t('account.twoFactor') }}:
            <span class="text-default">
              {{
                user.twoFactorEnabled
                  ? t('account.twoFactorEnabled')
                  : t('account.twoFactorDisabled')
              }}
            </span>
          </div>
        </div>
        <UButton
          class="mt-3"
          size="xs"
          color="neutral"
          variant="subtle"
          icon="i-tabler-external-link"
          @click="openWeb('/settings/account')">
          {{ t('account.openWeb') }}
        </UButton>
      </section>

      <!-- Spaces -->
      <section class="rounded-xl border border-default bg-elevated/35 p-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-default">{{ t('account.accountSpaces') }}</h2>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-tabler-refresh"
            @click="session.refreshMe()">
            {{ t('common.refresh') }}
          </UButton>
        </div>
        <div class="mt-3 flex flex-col gap-2">
          <div
            v-for="space in session.me?.spaces ?? []"
            :key="space.id"
            class="flex items-center gap-2.5 rounded-lg border border-default bg-default/40 px-3 py-2">
            <UIcon
              :name="space.realm === 'global' ? 'i-tabler-world' : 'i-tabler-building-community'"
              class="size-4 text-primary" />
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-default">{{ spaceLabel(space.realm) }}</div>
              <div class="text-[10px] text-muted">
                {{ space.realm === 'global' ? 'wfnexus.net' : 'CN' }} · {{ space.binding.status }}
              </div>
            </div>
            <UBadge
              size="sm"
              :color="space.status === 'active' ? 'success' : 'neutral'"
              variant="subtle">
              {{ space.status === 'active' ? t('account.active') : t('account.comingSoon') }}
            </UBadge>
          </div>
          <div v-if="!(session.me?.spaces ?? []).length" class="text-[11px] text-muted">
            {{ session.offlineProfile ? t('common.offline') : t('common.noData') }}
          </div>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="subtle"
            icon="i-tabler-download"
            @click="openWeb('/settings/account')">
            {{ t('account.dataExport') }}
          </UButton>
          <UButton
            size="xs"
            color="error"
            variant="subtle"
            icon="i-tabler-user-off"
            @click="openWeb('/settings/account')">
            {{ t('account.deleteOnWeb') }}
          </UButton>
        </div>
      </section>

      <!-- Experience & check-in -->
      <section class="col-span-2 rounded-xl border border-default bg-elevated/35 p-4">
        <div class="flex flex-wrap items-center gap-3">
          <div>
            <h2 class="text-sm font-semibold text-default">{{ t('account.experience') }}</h2>
            <p v-if="checkins" class="mt-0.5 text-[11px] text-muted">
              {{ t('account.nextReset', { time: formatTime(checkins.nextResetAt) }) }}
            </p>
          </div>
          <div class="ml-auto flex items-center gap-5 text-right">
            <div>
              <div class="text-[10px] text-muted">{{ t('account.totalExperience') }}</div>
              <div class="font-mono text-xl font-semibold text-primary">
                {{ experience?.totalXp ?? '—' }}
              </div>
            </div>
            <UButton
              size="sm"
              :color="checkins?.checkedIn ? 'success' : 'primary'"
              :variant="checkins?.checkedIn ? 'subtle' : 'solid'"
              :loading="checkingIn"
              :disabled="checkins?.checkedIn || !checkins"
              :icon="checkins?.checkedIn ? 'i-tabler-circle-check' : 'i-tabler-calendar-check'"
              @click="checkIn">
              {{ checkins?.checkedIn ? t('account.checkedIn') : t('account.checkIn') }}
            </UButton>
          </div>
        </div>
        <div class="mt-3 grid grid-cols-2 gap-4">
          <div>
            <div class="mb-1.5 text-[11px] font-medium text-muted">
              {{ t('account.checkInHistory') }}
            </div>
            <div v-if="!checkins?.items.length" class="text-[11px] text-muted">
              {{ t('account.noCheckins') }}
            </div>
            <div v-else class="flex flex-col gap-1">
              <div
                v-for="item in checkins.items.slice(0, 6)"
                :key="item.id"
                class="flex items-center justify-between gap-2 rounded-md bg-default/50 px-2.5 py-1.5 text-[11px]">
                <span class="text-default">{{ item.checkinDate }}</span>
                <span class="text-muted">+{{ item.xpAwarded }} XP · {{ item.streak }}d</span>
              </div>
            </div>
          </div>
          <div>
            <div class="mb-1.5 text-[11px] font-medium text-muted">{{ t('account.ledger') }}</div>
            <div v-if="!experience?.items.length" class="text-[11px] text-muted">
              {{ t('account.noLedger') }}
            </div>
            <div v-else class="flex flex-col gap-1">
              <div
                v-for="item in experience.items.slice(0, 6)"
                :key="item.id"
                class="flex items-center justify-between gap-2 rounded-md bg-default/50 px-2.5 py-1.5 text-[11px]">
                <span class="text-default">
                  {{ sourceLabel(item.source) }}
                  <span class="text-muted">· {{ formatTime(item.createdAt) }}</span>
                </span>
                <span class="shrink-0 font-mono text-primary">+{{ item.amount }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Security -->
      <section class="rounded-xl border border-default bg-elevated/35 p-4">
        <h2 class="text-sm font-semibold text-default">{{ t('account.security') }}</h2>
        <div class="mt-3 rounded-lg border border-default bg-default/35 p-3">
          <div class="mb-2 text-xs font-medium text-default">{{ t('account.changePassword') }}</div>
          <div class="flex flex-col gap-2">
            <div class="flex items-center gap-2">
              <UInput
                v-model="passwordForm.code"
                size="sm"
                class="flex-1"
                :placeholder="t('account.emailCode')"
                autocomplete="one-time-code" />
              <UButton
                size="sm"
                color="neutral"
                variant="subtle"
                :loading="codeSending"
                :disabled="codeCooldown > 0"
                @click="requestCode">
                {{ codeCooldown > 0 ? `${codeCooldown}s` : t('account.sendCode') }}
              </UButton>
            </div>
            <div class="flex items-center gap-2">
              <UInput
                v-model="passwordForm.newPassword"
                type="password"
                size="sm"
                class="flex-1"
                :placeholder="t('account.newPassword')"
                autocomplete="new-password" />
              <UButton size="sm" :loading="passwordSaving" @click="changePassword">
                {{ t('account.changePasswordSubmit') }}
              </UButton>
            </div>
            <p v-if="passwordError" class="text-[11px] text-error">{{ passwordError }}</p>
          </div>
        </div>
        <p class="mt-2 text-[10px] leading-relaxed text-muted">
          {{ t('account.deleteAccountHint') }}
        </p>
      </section>

      <!-- Sessions / login history -->
      <section class="rounded-xl border border-default bg-elevated/35 p-4">
        <h2 class="text-sm font-semibold text-default">{{ t('account.sessions') }}</h2>
        <LoadingBlock v-if="sessionsQuery.isPending.value" compact :label="t('common.loading')" />
        <div
          v-else-if="!sessionsQuery.data.value?.items.length"
          class="mt-2 text-[11px] text-muted">
          {{ t('account.noSessions') }}
        </div>
        <div v-else class="mt-2 flex flex-col gap-1">
          <div
            v-for="item in sessionsQuery.data.value.items.slice(0, 6)"
            :key="item.id"
            class="flex items-center gap-2 rounded-md bg-default/50 px-2.5 py-1.5 text-[11px]">
            <UIcon
              :name="item.current ? 'i-tabler-device-desktop' : 'i-tabler-device-mobile'"
              class="size-3.5 shrink-0 text-muted" />
            <div class="min-w-0 flex-1">
              <div class="truncate text-default">
                {{ deviceFromUa(item.userAgent) }}
                <span v-if="item.current" class="ml-1 text-primary">
                  · {{ t('account.currentSession') }}
                </span>
              </div>
              <div class="truncate text-[10px] text-muted">
                {{ formatTime(item.lastActiveAt)
                }}{{ item.ipAddress ? ` · ${item.ipAddress}` : '' }}
              </div>
            </div>
          </div>
        </div>
        <h3 class="mt-3 text-xs font-medium text-muted">{{ t('account.loginHistory') }}</h3>
        <div v-if="!historyQuery.data.value?.items.length" class="mt-1 text-[11px] text-muted">
          {{ t('account.noHistory') }}
        </div>
        <div v-else class="mt-1 flex flex-col gap-1">
          <div
            v-for="item in historyQuery.data.value.items.slice(0, 5)"
            :key="item.id"
            class="flex items-center justify-between gap-2 text-[11px] text-muted">
            <span class="truncate">
              {{ deviceFromUa(item.userAgent) }}{{ item.ipAddress ? ` · ${item.ipAddress}` : '' }}
            </span>
            <span class="shrink-0">{{ formatTime(item.createdAt) }}</span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
