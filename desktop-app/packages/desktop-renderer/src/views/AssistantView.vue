<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables/useToast'
import type {
  AppSettings,
  AssistantResult,
  CaptureMode,
  CaptureSource,
} from '@wfnexus/desktop-shared/types/desktop.type'
import { ipcAssistantGetHudState, ipcSettingsGetSnapshot, ipcSettingsUpdate } from '@/ipcs'
import { useAppStore } from '@/stores/app'
import { useAssistantStore } from '@/stores/assistant'
import PageHeader from '@/components/PageHeader.vue'
import EmptyState from '@/components/EmptyState.vue'
import AssistantResultView from '@/components/AssistantResultView.vue'

const { t } = useI18n()
const toast = useToast()
const appStore = useAppStore()
const assistant = useAssistantStore()

const hotkey = ref('F5')
const captureMode = ref<CaptureMode>('auto')
const captureSource = ref<CaptureSource>('window')
const gameWindow = ref('Warframe')
const savingHotkey = ref(false)
const savingMode = ref(false)

const hotkeyRegistered = computed(() => appStore.hotkey.registered)
const currentResult = computed<AssistantResult | null>(() => assistant.result)

const modeItems = computed(() => [
  { value: 'auto', label: t('assistant.modeAuto') },
  { value: 'relic', label: t('assistant.modeRelic') },
  { value: 'riven', label: t('assistant.modeRiven') },
])
const sourceItems = computed(() => [
  { value: 'window', label: t('assistant.sourceWindow') },
  { value: 'screen', label: t('assistant.sourceScreen') },
])

function applySettings(settings: AppSettings) {
  hotkey.value = settings.assistantHotkey
  captureMode.value = settings.captureMode
  captureSource.value = settings.captureSource
  gameWindow.value = settings.assistantGameWindow
}

onMounted(async () => {
  const response = await ipcSettingsGetSnapshot()
  if (response.ok) applySettings(response.data)
  const hud = await ipcAssistantGetHudState()
  if (hud.ok && hud.data.result) assistant.restore(hud.data.result)
})

async function saveHotkey() {
  const value = hotkey.value.trim()
  if (!value) return
  savingHotkey.value = true
  try {
    const result = await ipcSettingsUpdate({ assistantHotkey: value })
    if (!result.ok) {
      toast.add({
        color: 'error',
        title: t('settings.saveFailed', { message: result.error.message ?? result.error.name }),
      })
      return
    }
    applySettings(result.data)
    toast.add({ color: 'success', title: t('assistant.hotkeySaved') })
  } finally {
    savingHotkey.value = false
  }
}

async function saveModePatch(patch: Partial<AppSettings>) {
  savingMode.value = true
  try {
    const result = await ipcSettingsUpdate(patch)
    if (!result.ok) {
      toast.add({
        color: 'error',
        title: t('settings.saveFailed', { message: result.error.message ?? result.error.name }),
      })
      return
    }
    applySettings(result.data)
  } finally {
    savingMode.value = false
  }
}

function updateCaptureMode(value: string | number | undefined) {
  const mode = value as CaptureMode
  captureMode.value = mode
  void saveModePatch({ captureMode: mode })
}
function updateCaptureSource(value: string | number | undefined) {
  const source = value as CaptureSource
  captureSource.value = source
  void saveModePatch({ captureSource: source })
}

async function startCapture() {
  try {
    await assistant.trigger()
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('assistant.captureFailed'),
      description: error instanceof Error ? error.message : String(error),
    })
  }
}

async function clearResult() {
  await assistant.clear()
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <PageHeader :title="t('assistant.title')" :subtitle="t('assistant.subtitle')">
      <UButton icon="i-tabler-scan-eye" size="sm" :loading="assistant.busy" @click="startCapture">
        {{
          assistant.busy
            ? assistant.processing
              ? t('assistant.processing')
              : t('assistant.capturing')
            : t('assistant.startCapture')
        }}
        <template v-if="!assistant.busy" #trailing>
          <UKbd size="sm">{{ appStore.hotkeyLabel }}</UKbd>
        </template>
      </UButton>
    </PageHeader>

    <div class="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)] gap-4">
      <div class="wf-scroll flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
        <div class="rounded-xl border border-default bg-elevated/35 p-3">
          <div class="flex items-center gap-2 text-xs font-semibold text-default">
            <UIcon name="i-tabler-keyboard" class="size-4 text-primary" />
            {{ t('assistant.hotkeyTitle') }}
          </div>
          <p class="mt-1 text-[11px] leading-relaxed text-muted">{{ t('assistant.hotkeyHint') }}</p>
          <div class="mt-2 flex items-center gap-2">
            <UInput
              v-model="hotkey"
              size="sm"
              class="flex-1"
              placeholder="F5"
              @keyup.enter="saveHotkey" />
            <UButton size="sm" :loading="savingHotkey" @click="saveHotkey">
              {{ t('assistant.hotkeySave') }}
            </UButton>
          </div>
          <div
            class="mt-2 flex items-center gap-1.5 text-[11px]"
            :class="hotkeyRegistered ? 'text-emerald-400' : 'text-amber-400'">
            <UIcon
              :name="hotkeyRegistered ? 'i-tabler-circle-check' : 'i-tabler-alert-triangle'"
              class="size-3.5" />
            {{
              hotkeyRegistered
                ? t('assistant.hotkeyRegistered')
                : appStore.hotkey.error || t('assistant.hotkeyConflict')
            }}
          </div>
        </div>

        <div class="rounded-xl border border-default bg-elevated/35 p-3">
          <div class="text-xs font-semibold text-default">{{ t('assistant.captureMode') }}</div>
          <USelect
            :model-value="captureMode"
            :items="modeItems"
            size="sm"
            class="mt-2 w-full"
            :disabled="savingMode"
            @update:model-value="updateCaptureMode" />
          <div class="mt-3 text-xs font-semibold text-default">
            {{ t('assistant.captureSource') }}
          </div>
          <USelect
            :model-value="captureSource"
            :items="sourceItems"
            size="sm"
            class="mt-2 w-full"
            :disabled="savingMode"
            @update:model-value="updateCaptureSource" />
          <div class="mt-3 flex items-end gap-2">
            <UFormField :label="t('assistant.gameWindow')" class="flex-1">
              <UInput
                v-model="gameWindow"
                size="sm"
                class="w-full"
                @blur="
                  saveModePatch({
                    assistantGameWindow: gameWindow.trim() || 'Warframe, WF, 星际战甲',
                  })
                " />
            </UFormField>
          </div>
          <p class="mt-1 text-[10px] leading-relaxed text-muted">
            {{ t('assistant.gameWindowHint') }}
          </p>
        </div>

        <div class="rounded-xl border border-default bg-elevated/35 p-3">
          <div class="flex items-center gap-2 text-xs font-semibold text-default">
            <UIcon name="i-tabler-shield-lock" class="size-4 text-emerald-400" />
            {{ t('assistant.privacyTitle') }}
          </div>
          <p class="mt-1.5 text-[11px] leading-relaxed text-muted">
            {{ t('assistant.privacyBody') }}
          </p>
          <p
            class="mt-2 rounded-md bg-default/50 px-2 py-1.5 text-[11px] leading-relaxed text-muted">
            {{ t('assistant.permissionHint') }}
          </p>
        </div>

        <div
          v-if="assistant.history.length"
          class="rounded-xl border border-default bg-elevated/35 p-3">
          <div class="mb-2 text-xs font-semibold text-default">{{ t('assistant.lastResult') }}</div>
          <div class="flex flex-col gap-1">
            <button
              v-for="entry in assistant.history"
              :key="entry.requestId"
              type="button"
              class="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition-colors"
              :class="
                currentResult?.requestId === entry.requestId
                  ? 'bg-primary/12 text-primary'
                  : 'text-muted hover:bg-elevated hover:text-default'
              "
              @click="assistant.restore(entry)">
              <span class="truncate">
                {{
                  entry.scene === 'relic'
                    ? t('assistant.sceneRelic')
                    : entry.scene === 'riven'
                      ? t('assistant.sceneRiven')
                      : t('assistant.sceneUnknown')
                }}
              </span>
              <span class="shrink-0 text-[10px] opacity-70">
                {{ new Date(entry.capturedAt).toLocaleTimeString() }}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div class="flex min-h-0 flex-col rounded-xl border border-default bg-elevated/30 p-4">
        <div class="mb-3 flex shrink-0 items-center gap-2">
          <div class="text-sm font-semibold text-default">{{ t('assistant.lastResult') }}</div>
          <UButton
            v-if="currentResult"
            class="ml-auto"
            size="xs"
            color="neutral"
            variant="ghost"
            icon="i-tabler-trash"
            @click="clearResult">
            {{ t('common.cancel') }}
          </UButton>
          <span
            v-else-if="assistant.busy"
            class="ml-auto flex items-center gap-1 text-[11px] text-primary">
            <UIcon name="i-tabler-loader-2" class="size-3.5 animate-spin" />
            {{ assistant.processing ? t('assistant.processing') : t('assistant.capturing') }}
          </span>
        </div>
        <div
          v-if="assistant.busy && !currentResult"
          class="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-muted">
          <UIcon name="i-tabler-loader-2" class="size-6 animate-spin text-primary" />
          <span>
            {{ assistant.processing ? t('assistant.processing') : t('assistant.capturing') }}
          </span>
        </div>
        <div v-else-if="currentResult" class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
          <AssistantResultView :result="currentResult" />
        </div>
        <EmptyState
          v-else
          class="flex-1"
          icon="i-tabler-scan-eye"
          :title="t('assistant.noResult')"
          :description="t('assistant.noResultHint', { hotkey: appStore.hotkeyLabel })">
          <UButton size="sm" icon="i-tabler-scan-eye" @click="startCapture">
            {{ t('assistant.startCapture') }}
          </UButton>
        </EmptyState>
      </div>
    </div>
  </div>
</template>
