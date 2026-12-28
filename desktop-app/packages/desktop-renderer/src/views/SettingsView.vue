<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables/useToast'
import type {
  AppSettings,
  CaptureMode,
  CaptureSource,
} from '@wfnexus/desktop-shared/types/desktop.type'
import {
  ipcAppOpenDataDir,
  ipcSettingsGetSnapshot,
  ipcSettingsOnChanged,
  ipcSettingsUpdate,
  ipcUpdaterCheck,
  ipcUpdaterDownload,
  ipcUpdaterInstall,
} from '@/ipcs'
import { getApiErrorMessage } from '@/api/http'
import { useAppStore } from '@/stores/app'
import { useOfflineStore } from '@/stores/offline'
import { usePreferencesStore } from '@/stores/preferences'
import PageHeader from '@/components/PageHeader.vue'

type SettingsTab = 'general' | 'assistant' | 'data'

const { t } = useI18n()
const route = useRoute()
const toast = useToast()
const appStore = useAppStore()
const preferences = usePreferencesStore()
const offline = useOfflineStore()

const activeTab = ref<SettingsTab>('general')
const settings = ref<AppSettings | null>(null)
const saving = ref(false)
const hotkeyDraft = ref('F5')
const updating = ref(false)
let stopSettings: (() => void) | null = null

const tabs = computed<Array<{ key: SettingsTab; label: string; icon: string }>>(() => [
  { key: 'general', label: t('settings.tabGeneral'), icon: 'i-tabler-adjustments-horizontal' },
  { key: 'assistant', label: t('settings.tabAssistant'), icon: 'i-tabler-scan-eye' },
  { key: 'data', label: t('settings.tabData'), icon: 'i-tabler-database' },
])

const info = computed(() => appStore.info)
const updater = computed(() => appStore.updater)
const realmItems = computed(() => [
  { value: 'global', label: t('sidebar.realmGlobal') },
  { value: 'cn', label: t('sidebar.realmCn') },
])
const localeItems = computed(() => [
  { value: 'zh-CN', label: t('sidebar.langZh') },
  { value: 'en-US', label: t('sidebar.langEn') },
])
const themeOptions = computed(() => [
  { value: 'system', label: t('settings.themeSystem'), icon: 'i-tabler-device-desktop' },
  { value: 'dark', label: t('settings.themeDark'), icon: 'i-tabler-moon' },
  { value: 'light', label: t('settings.themeLight'), icon: 'i-tabler-sun' },
])
const modeItems = computed(() => [
  { value: 'auto', label: t('settings.captureModeAuto') },
  { value: 'relic', label: t('settings.captureModeRelic') },
  { value: 'riven', label: t('settings.captureModeRiven') },
])
const sourceItems = computed(() => [
  { value: 'window', label: t('settings.captureSourceWindow') },
  { value: 'screen', label: t('settings.captureSourceScreen') },
])

const osLabel = computed(() => {
  const current = info.value
  if (!current) return '—'
  const version = current.osVersion || ''
  const arch =
    current.arch === 'x64'
      ? 'x64'
      : current.arch === 'arm64'
        ? 'ARM64'
        : current.arch === 'ia32'
          ? 'x86'
          : current.arch
  if (current.platform === 'win32') {
    const build = Number(version.split('.')[2] ?? 0)
    const name = build >= 22000 ? 'Windows 11' : build >= 10240 ? 'Windows 10' : 'Windows'
    return build > 0 ? `${name} (Build ${build}) · ${arch}` : `${name} · ${arch}`
  }
  if (current.platform === 'darwin') {
    return `macOS ${version} · ${arch}`
  }
  return `Linux ${version} · ${arch}`
})

const LEGAL_LINKS = {
  privacy: 'https://wfnexus.net/privacy',
  terms: 'https://wfnexus.net/terms',
  website: 'https://wfnexus.net',
  discord: 'https://discord.gg/C5Xd7waJ3Z',
  qq: 'https://qm.qq.com/cgi-bin/qm/qr?k=ompMGdocRdUcn8_kZoj5U047_mVcPuer&jump_from=webapi&authKey=KTYqzWHV87iNOZHbN+2kmuNR2rU2XiGZhQy1hdTxasr06y7Y3CMxQAJLadDVTRZQ',
} as const

function applySettings(next: AppSettings) {
  settings.value = { ...next }
  hotkeyDraft.value = next.assistantHotkey
}

function syncTabFromFocus() {
  const focus = route.query.focus
  if (focus === 'data' || focus === 'general' || focus === 'assistant') {
    activeTab.value = focus
    return
  }
  const tab = route.query.tab
  if (tab === 'general' || tab === 'assistant' || tab === 'data') {
    activeTab.value = tab
  }
}

onMounted(async () => {
  syncTabFromFocus()
  const response = await ipcSettingsGetSnapshot()
  if (response.ok) applySettings(response.data)
  stopSettings = ipcSettingsOnChanged((next) => applySettings(next))
  void offline.load()
  await nextTick()
})

watch(
  () => route.query.focus,
  () => {
    syncTabFromFocus()
  },
)

onBeforeUnmount(() => {
  stopSettings?.()
  stopSettings = null
})

async function savePatch(
  patch: Partial<AppSettings>,
  successKey = 'settings.saved',
): Promise<boolean> {
  saving.value = true
  try {
    const response = await ipcSettingsUpdate(patch)
    if (!response.ok) {
      toast.add({
        color: 'error',
        title: t('settings.saveFailed', { message: response.error.message ?? response.error.name }),
      })
      return false
    }
    applySettings(response.data)
    toast.add({ color: 'success', title: t(successKey) })
    return true
  } finally {
    saving.value = false
  }
}

function setRealm(value: string | number | undefined) {
  if (value === 'global' || value === 'cn') preferences.setRealm(value)
}
function setLocale(value: string | number | undefined) {
  if (value === 'zh-CN' || value === 'en-US') preferences.setLocale(value)
}

async function saveHotkey() {
  const value = hotkeyDraft.value.trim()
  if (!value) return
  const ok = await savePatch({ assistantHotkey: value }, 'settings.hotkeySaved')
  if (!ok) hotkeyDraft.value = settings.value?.assistantHotkey ?? 'F5'
}

async function toggleCloseToTray(value: boolean) {
  await savePatch({ closeToTray: value })
}
async function toggleAutoLaunch(value: boolean) {
  await savePatch({ autoLaunch: value })
}
async function toggleNotifications(value: boolean) {
  await savePatch({ notificationsEnabled: value })
}
async function setCaptureMode(value: string | number | undefined) {
  if (typeof value === 'string') await savePatch({ captureMode: value as CaptureMode })
}
async function setCaptureSource(value: string | number | undefined) {
  if (typeof value === 'string') await savePatch({ captureSource: value as CaptureSource })
}
async function saveGameWindow() {
  const value = (settings.value?.assistantGameWindow ?? '').trim() || 'Warframe'
  if (value === settings.value?.assistantGameWindow) return
  await savePatch({ assistantGameWindow: value })
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatTime(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : iso
}

async function enableOffline() {
  if (offline.enabled) return
  if (!window.confirm(t('settings.offlineCacheEnableConfirm'))) return
  try {
    await offline.enable()
    toast.add({ color: 'success', title: t('settings.offlineCacheUpdated') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}
async function refreshOffline() {
  try {
    await offline.refresh()
    toast.add({ color: 'success', title: t('settings.offlineCacheUpdated') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}
async function clearOffline() {
  if (!window.confirm(t('settings.offlineCacheClear') + '?')) return
  try {
    await offline.clear()
    toast.add({ color: 'success', title: t('settings.offlineCacheCleared') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}
function disableOfflineOnly() {
  offline.disable()
}

async function openDataDir() {
  const result = await ipcAppOpenDataDir()
  if (!result.ok) toast.add({ color: 'error', title: result.error.message ?? result.error.name })
}
function openWeb(url: string) {
  void window.wfnexus?.app.openExternal(url)
}

async function checkUpdate() {
  updating.value = true
  try {
    const result = await ipcUpdaterCheck()
    if (!result.ok) toast.add({ color: 'error', title: result.error.message ?? result.error.name })
  } finally {
    updating.value = false
  }
}
async function downloadUpdate() {
  updating.value = true
  try {
    const result = await ipcUpdaterDownload()
    if (!result.ok) toast.add({ color: 'error', title: result.error.message ?? result.error.name })
  } finally {
    updating.value = false
  }
}
async function installUpdate() {
  const result = await ipcUpdaterInstall()
  if (!result.ok) toast.add({ color: 'error', title: result.error.message ?? result.error.name })
}

const updateText = computed(() => {
  const status = updater.value
  if (!status) return ''
  if (status.kind === 'disabled') return t('settings.updateDisabled')
  if (status.kind === 'checking') return t('settings.updateChecking')
  if (status.kind === 'available')
    return t('settings.updateAvailable', { version: status.latestVersion ?? '' })
  if (status.kind === 'not-available') return t('settings.upToDate')
  if (status.kind === 'downloading')
    return t('settings.updateDownloading', { percent: status.percent ?? 0 })
  if (status.kind === 'downloaded') return t('settings.updateDownloaded')
  if (status.kind === 'error') return t('settings.updateError', { message: status.message ?? '' })
  return t('settings.upToDate')
})

const offlineRealmBlocked = computed(() => preferences.realm === 'cn')
const offlineStatusMeta = computed<{
  label: string
  color: 'primary' | 'success' | 'warning' | 'error' | 'neutral'
}>(() => {
  switch (offline.status) {
    case 'updating':
      return { label: t('sidebar.offlineUpdating'), color: 'primary' }
    case 'on':
      return { label: t('settings.offlineCacheOn'), color: 'success' }
    case 'stale':
      return { label: t('sidebar.offlineStale'), color: 'warning' }
    case 'error':
      return { label: t('sidebar.offlineError'), color: 'error' }
    default:
      return { label: t('settings.offlineCacheOff'), color: 'neutral' }
  }
})
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('settings.title')" :subtitle="t('settings.subtitle')" />

    <div class="mb-4 flex shrink-0 items-center gap-1 border-b border-default pb-2">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors"
        :class="
          activeTab === tab.key
            ? 'bg-primary/12 text-primary'
            : 'text-muted hover:bg-elevated hover:text-default'
        "
        @click="activeTab = tab.key">
        <UIcon :name="tab.icon" class="size-4" />
        {{ tab.label }}
      </button>
    </div>

    <div v-if="settings" class="wf-scroll -mr-2 min-h-0 flex-1 space-y-3 overflow-y-auto pr-2 pb-4">
      <template v-if="activeTab === 'general'">
        <!-- General -->
        <section id="settings-general" class="rounded-xl border border-default bg-elevated/35 p-4">
          <h2 class="text-sm font-semibold text-default">{{ t('settings.groupGeneral') }}</h2>
          <div class="mt-3 grid grid-cols-2 gap-4">
            <div
              class="flex items-center justify-between gap-3 rounded-lg bg-default/40 px-3 py-2.5">
              <div class="min-w-0">
                <div class="text-xs font-medium text-default">{{ t('settings.realm') }}</div>
                <div class="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {{ t('settings.realmHint') }}
                </div>
              </div>
              <USelect
                :model-value="preferences.realm"
                :items="realmItems"
                size="sm"
                class="w-28 shrink-0"
                @update:model-value="setRealm" />
            </div>
            <div
              class="flex items-center justify-between gap-3 rounded-lg bg-default/40 px-3 py-2.5">
              <div class="min-w-0">
                <div class="text-xs font-medium text-default">{{ t('settings.language') }}</div>
                <div class="mt-0.5 text-[11px] leading-relaxed text-muted">
                  {{ t('settings.languageHint') }}
                </div>
              </div>
              <USelect
                :model-value="preferences.preferredGlobalLocale"
                :items="localeItems"
                size="sm"
                class="w-28 shrink-0"
                :disabled="preferences.realm === 'cn'"
                @update:model-value="setLocale" />
            </div>
          </div>
        </section>

        <!-- Appearance -->
        <section
          id="settings-appearance"
          class="rounded-xl border border-default bg-elevated/35 p-4">
          <h2 class="text-sm font-semibold text-default">{{ t('settings.groupAppearance') }}</h2>
          <div class="mt-3 flex items-center gap-3">
            <span class="text-xs text-muted">{{ t('settings.theme') }}</span>
            <div class="flex items-center gap-1.5">
              <button
                v-for="option in themeOptions"
                :key="option.value"
                type="button"
                class="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors"
                :class="
                  preferences.theme === option.value
                    ? 'border-primary/50 bg-primary/12 text-primary'
                    : 'border-default bg-default/40 text-muted hover:text-default'
                "
                @click="preferences.setTheme(option.value as 'system' | 'dark' | 'light')">
                <UIcon :name="option.icon" class="size-4" />
                {{ option.label }}
              </button>
            </div>
          </div>
        </section>

        <!-- Desktop -->
        <section id="settings-desktop" class="rounded-xl border border-default bg-elevated/35 p-4">
          <h2 class="text-sm font-semibold text-default">{{ t('settings.groupDesktop') }}</h2>
          <div class="mt-2 divide-y divide-default">
            <div class="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div class="text-xs font-medium text-default">{{ t('settings.closeToTray') }}</div>
                <div class="mt-0.5 text-[11px] text-muted">{{ t('settings.closeToTrayHint') }}</div>
              </div>
              <USwitch
                :model-value="settings.closeToTray"
                :disabled="saving"
                @update:model-value="toggleCloseToTray" />
            </div>
            <div class="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div class="text-xs font-medium text-default">{{ t('settings.autoLaunch') }}</div>
                <div class="mt-0.5 text-[11px] text-muted">{{ t('settings.autoLaunchHint') }}</div>
              </div>
              <USwitch
                :model-value="settings.autoLaunch"
                :disabled="saving"
                @update:model-value="toggleAutoLaunch" />
            </div>
            <div class="flex items-center justify-between gap-4 py-2.5">
              <div>
                <div class="text-xs font-medium text-default">
                  {{ t('settings.notificationsEnabled') }}
                </div>
                <div class="mt-0.5 text-[11px] text-muted">
                  {{ t('settings.notificationsHint') }}
                </div>
              </div>
              <USwitch
                :model-value="settings.notificationsEnabled"
                :disabled="saving"
                @update:model-value="toggleNotifications" />
            </div>
          </div>
        </section>

        <!-- About -->
        <section id="settings-about" class="rounded-xl border border-default bg-elevated/35 p-4">
          <h2 class="text-sm font-semibold text-default">{{ t('settings.groupAbout') }}</h2>
          <div v-if="info" class="mt-3 flex items-start gap-4">
            <img src="/logo.svg" alt="" class="size-12 shrink-0" />
            <div class="min-w-0 flex-1">
              <div class="text-sm font-semibold text-default">{{ t('settings.aboutTitle') }}</div>
              <p class="mt-1 text-[11px] leading-relaxed text-muted">
                {{ t('settings.aboutBody') }}
              </p>
              <div class="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-[11px]">
                <div class="flex justify-between gap-2">
                  <span class="text-muted">{{ t('settings.version') }}</span>
                  <span class="font-mono text-default">{{ info.version }}</span>
                </div>
                <div class="flex justify-between gap-2">
                  <span class="text-muted">{{ t('settings.portableMode') }}</span>
                  <span class="text-default">
                    {{ info.portable ? t('settings.portableYes') : t('settings.portableNo') }}
                  </span>
                </div>
                <div class="flex justify-between gap-2 sm:col-span-2">
                  <span class="text-muted">{{ t('settings.operatingSystem') }}</span>
                  <span class="text-default">{{ osLabel }}</span>
                </div>
              </div>
              <div class="mt-3 rounded-lg bg-default/40 px-3 py-2.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs text-default">{{ updateText }}</span>
                  <div class="ml-auto flex gap-1.5">
                    <UButton
                      v-if="updater?.kind === 'disabled'"
                      size="xs"
                      color="neutral"
                      variant="ghost"
                      disabled>
                      {{ t('settings.updateDisabled') }}
                    </UButton>
                    <UButton
                      v-else-if="updater?.kind === 'available'"
                      size="xs"
                      :loading="updating"
                      @click="downloadUpdate">
                      {{ t('settings.downloadUpdate') }}
                    </UButton>
                    <UButton
                      v-else-if="updater?.kind === 'downloaded'"
                      size="xs"
                      color="success"
                      @click="installUpdate">
                      {{ t('settings.installUpdate') }}
                    </UButton>
                    <UButton
                      v-else
                      size="xs"
                      color="neutral"
                      variant="subtle"
                      icon="i-tabler-refresh"
                      :loading="updating || updater?.kind === 'checking'"
                      :disabled="updater?.portable"
                      @click="checkUpdate">
                      {{ t('settings.checkUpdate') }}
                    </UButton>
                  </div>
                </div>
                <p v-if="updater?.portable" class="mt-1 text-[10px] text-muted">
                  {{ t('settings.updatePortableHint') }}
                </p>
              </div>
            </div>
          </div>
        </section>

        <!-- Legal and community -->
        <section id="settings-legal" class="rounded-xl border border-default bg-elevated/35 p-4">
          <h2 class="text-sm font-semibold text-default">{{ t('settings.legalTitle') }}</h2>
          <p class="mt-1 text-[11px] leading-relaxed text-muted">{{ t('settings.legalHint') }}</p>
          <div class="mt-3 flex flex-wrap gap-2">
            <UButton
              size="sm"
              color="neutral"
              variant="subtle"
              icon="i-tabler-file-text"
              @click="openWeb(LEGAL_LINKS.terms)">
              {{ t('settings.legalTerms') }}
            </UButton>
            <UButton
              size="sm"
              color="neutral"
              variant="subtle"
              icon="i-tabler-shield-check"
              @click="openWeb(LEGAL_LINKS.privacy)">
              {{ t('settings.legalPrivacy') }}
            </UButton>
            <UButton
              size="sm"
              color="neutral"
              variant="subtle"
              icon="i-tabler-world"
              @click="openWeb(LEGAL_LINKS.website)">
              {{ t('settings.legalWebsite') }}
            </UButton>
            <UButton
              size="sm"
              color="neutral"
              variant="subtle"
              icon="i-tabler-brand-discord"
              @click="openWeb(LEGAL_LINKS.discord)">
              {{ t('settings.legalDiscord') }}
            </UButton>
            <UButton
              size="sm"
              color="neutral"
              variant="subtle"
              icon="i-tabler-users"
              @click="openWeb(LEGAL_LINKS.qq)">
              {{ t('settings.legalQq') }}
            </UButton>
          </div>
          <div class="mt-4 rounded-lg border border-default/70 bg-default/40 px-3 py-2.5">
            <p class="text-xs leading-6 text-muted">{{ t('settings.legalDisclaimer') }}</p>
            <p class="mt-2 text-[11px] text-muted">{{ t('settings.legalCopyright') }}</p>
          </div>
        </section>
      </template>

      <template v-else-if="activeTab === 'assistant'">
        <!-- Assistant -->
        <section
          id="settings-assistant"
          class="rounded-xl border border-default bg-elevated/35 p-4">
          <h2 class="text-sm font-semibold text-default">{{ t('settings.groupAssistant') }}</h2>
          <div class="mt-3 grid grid-cols-2 gap-4">
            <div>
              <div class="text-xs font-medium text-default">
                {{ t('settings.assistantHotkey') }}
              </div>
              <div class="mt-1 flex items-center gap-2">
                <UInput
                  v-model="hotkeyDraft"
                  size="sm"
                  class="w-36"
                  placeholder="F5"
                  @keyup.enter="saveHotkey" />
                <UButton size="sm" :loading="saving" @click="saveHotkey">
                  {{ t('common.save') }}
                </UButton>
              </div>
              <div
                class="mt-1.5 flex items-center gap-1.5 text-[11px]"
                :class="appStore.hotkey.registered ? 'text-emerald-400' : 'text-amber-400'">
                <UIcon
                  :name="
                    appStore.hotkey.registered ? 'i-tabler-circle-check' : 'i-tabler-alert-triangle'
                  "
                  class="size-3.5" />
                {{
                  t('settings.hotkeyStatus', {
                    status: appStore.hotkey.registered
                      ? t('settings.hotkeyRegistered')
                      : t('settings.hotkeyUnregistered'),
                  })
                }}
                <span v-if="appStore.hotkey.registered" class="text-muted">
                  · {{ appStore.hotkey.accelerator }}
                </span>
              </div>
              <p class="mt-1 text-[10px] leading-relaxed text-muted">
                {{ t('settings.assistantHotkeyHint') }}
              </p>
            </div>
            <div class="flex flex-col gap-3">
              <div class="flex items-center gap-2">
                <span class="w-28 shrink-0 text-xs text-muted">
                  {{ t('settings.captureMode') }}
                </span>
                <USelect
                  :model-value="settings.captureMode"
                  :items="modeItems"
                  size="sm"
                  class="w-40"
                  :disabled="saving"
                  @update:model-value="setCaptureMode" />
              </div>
              <div class="flex items-center gap-2">
                <span class="w-28 shrink-0 text-xs text-muted">
                  {{ t('settings.captureSource') }}
                </span>
                <USelect
                  :model-value="settings.captureSource"
                  :items="sourceItems"
                  size="sm"
                  class="w-40"
                  :disabled="saving"
                  @update:model-value="setCaptureSource" />
              </div>
              <div class="flex items-center gap-2">
                <span class="w-28 shrink-0 text-xs text-muted">{{ t('settings.gameWindow') }}</span>
                <UInput
                  v-model="settings.assistantGameWindow"
                  size="sm"
                  class="w-40"
                  @blur="saveGameWindow"
                  @keyup.enter="saveGameWindow" />
              </div>
            </div>
          </div>
        </section>
      </template>

      <template v-else>
        <!-- Data & cache -->
        <section id="settings-data" class="rounded-xl border border-default bg-elevated/35 p-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-sm font-semibold text-default">{{ t('settings.groupData') }}</h2>
            <UBadge
              size="sm"
              :color="offlineStatusMeta.color"
              variant="soft"
              data-testid="offline-status-badge">
              {{ offlineStatusMeta.label }}
            </UBadge>
          </div>
          <p class="mt-1 text-[11px] leading-relaxed text-muted">
            {{ t('settings.offlineCacheHint') }}
          </p>
          <div class="mt-3 rounded-lg border border-default bg-default/35 p-3">
            <div class="flex flex-wrap items-center gap-3 text-xs">
              <div>
                <span class="text-muted">{{ t('settings.offlineCacheStatus') }}:</span>
                <span class="font-medium" :class="`text-${offlineStatusMeta.color}`">
                  {{ offlineStatusMeta.label }}
                </span>
              </div>
              <div>
                <span class="text-muted">{{ t('settings.offlineCacheSize') }}:</span>
                <span class="font-medium text-default">{{ formatBytes(offline.totalBytes) }}</span>
                ({{ offline.packCount }})
              </div>
              <div>
                <span class="text-muted">{{ t('settings.offlineCacheLast') }}:</span>
                <span class="font-medium text-default">
                  {{ formatTime(offline.lastSuccessAt) }}
                </span>
              </div>
            </div>
            <p
              v-if="offlineRealmBlocked"
              class="mt-2 rounded-md bg-warning/10 px-2 py-1.5 text-[11px] text-warning">
              {{ t('errors.cnUnavailable') }}
            </p>
            <p
              v-if="offline.lastError"
              class="mt-2 break-words rounded-md bg-error/10 px-2 py-1.5 text-[11px] text-error">
              {{ offline.lastError }}
            </p>
            <div class="mt-2.5 flex flex-wrap gap-2">
              <UButton
                v-if="!offline.enabled"
                size="sm"
                :loading="offline.updating"
                :disabled="offlineRealmBlocked"
                icon="i-tabler-download"
                @click="enableOffline">
                {{ t('settings.offlineCacheOn') }}
              </UButton>
              <template v-else>
                <UButton
                  size="sm"
                  :loading="offline.updating"
                  icon="i-tabler-refresh"
                  @click="refreshOffline">
                  {{ t('settings.offlineCacheRefresh') }}
                </UButton>
                <UButton
                  size="sm"
                  color="neutral"
                  variant="subtle"
                  :disabled="offline.updating"
                  @click="disableOfflineOnly">
                  {{ t('common.cancel') }}
                </UButton>
              </template>
              <UButton
                size="sm"
                color="error"
                variant="subtle"
                :disabled="offline.updating || offline.packCount === 0"
                icon="i-tabler-trash"
                @click="clearOffline">
                {{ t('settings.offlineCacheClear') }}
              </UButton>
            </div>
          </div>
          <div v-if="info" class="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div class="rounded-lg bg-default/40 px-3 py-2">
              <div class="text-[11px] text-muted">{{ t('settings.dataDir') }}</div>
              <div class="wf-selectable mt-1 break-all font-mono text-[11px] text-default">
                {{ info.dataDir }}
              </div>
              <UButton
                class="mt-2"
                size="xs"
                color="neutral"
                variant="subtle"
                icon="i-tabler-folder-open"
                @click="openDataDir">
                {{ t('settings.openDataDir') }}
              </UButton>
            </div>
            <div class="rounded-lg bg-default/40 px-3 py-2">
              <div class="text-[11px] text-muted">{{ t('settings.logs') }}</div>
              <div class="wf-selectable mt-1 break-all font-mono text-[11px] text-default">
                {{ info.logsDir }}
              </div>
              <div class="mt-1.5 text-[10px] leading-relaxed text-muted">
                {{ t('settings.dataDirHint') }}
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
