<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AssistantResult } from '@wfnexus/desktop-shared/types/desktop.type'
import {
  ipcAssistantCloseHud,
  ipcAssistantGetHudState,
  ipcAssistantOnResult,
  ipcAssistantOpenDetail,
} from '@/ipcs'

const { t } = useI18n()
const result = ref<AssistantResult | null>(null)
let stopResult: (() => void) | null = null

const sceneMessage = computed(() => {
  const message = result.value?.message
  if (!message || message === 'ocr-empty') return t('assistant.noText')
  if (message === 'ocr-failed') return t('assistant.ocrFailedHint')
  return message
})

const title = computed(() => {
  if (!result.value) return t('assistant.hudTitle')
  if (result.value.scene === 'relic') return t('assistant.sceneRelic')
  if (result.value.scene === 'riven') return t('assistant.sceneRiven')
  return t('assistant.sceneUnknown')
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') void close()
}

async function close() {
  await ipcAssistantCloseHud()
}

async function openDetail() {
  if (!result.value) return
  await ipcAssistantOpenDetail(result.value.requestId)
}

onMounted(async () => {
  document.documentElement.classList.add('wf-hud-root')
  document.body.classList.add('wf-hud-body')
  window.addEventListener('keydown', onKeydown)
  stopResult = ipcAssistantOnResult((next) => {
    result.value = next
  })
  const state = await ipcAssistantGetHudState()
  if (state.ok && state.data.result) result.value = state.data.result
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  stopResult?.()
  document.documentElement.classList.remove('wf-hud-root')
  document.body.classList.remove('wf-hud-body')
})
</script>

<template>
  <div class="h-screen w-screen overflow-hidden bg-transparent p-2">
    <div
      class="flex h-full w-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0b1220]/96 text-slate-100 shadow-2xl">
      <div class="flex h-10 shrink-0 items-center gap-2 border-b border-white/10 px-3">
        <UIcon name="i-tabler-scan-eye" class="size-4 text-sky-400" />
        <span class="min-w-0 flex-1 truncate text-[13px] font-semibold">{{ title }}</span>
        <span v-if="result" class="shrink-0 text-[10px] text-slate-400">
          {{ (result.durationMs / 1000).toFixed(1) }}s
        </span>
        <button
          type="button"
          class="rounded p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
          :title="t('assistant.hudClose')"
          :aria-label="t('assistant.hudClose')"
          @click="close">
          <UIcon name="i-tabler-x" class="size-4" />
        </button>
      </div>

      <div
        v-if="!result"
        class="flex flex-1 items-center justify-center px-6 text-center text-xs text-slate-400">
        {{ t('assistant.hudEmpty') }}
      </div>

      <div v-else-if="result.scene === 'relic'" class="flex min-h-0 flex-1 flex-col px-3 py-2">
        <div v-if="result.relic?.items.length" class="flex min-h-0 flex-1 flex-col gap-1.5">
          <div
            v-for="(item, index) in result.relic.items"
            :key="`${item.rawText}-${index}`"
            class="flex items-center gap-2.5 rounded-lg border border-white/8 bg-white/5 px-2.5 py-1.5">
            <div
              class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded bg-white/8">
              <img
                v-if="item.iconUrl"
                :src="item.iconUrl"
                alt=""
                class="size-full object-contain" />
              <UIcon v-else name="i-tabler-gift" class="size-4 text-slate-400" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="truncate text-[13px] font-medium">
                {{ item.name || item.rawText }}
              </div>
              <div class="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                <span v-if="item.ducats" class="text-amber-300">
                  {{ item.ducats }} {{ t('assistant.ducats') }}
                </span>
                <span v-if="!item.matched">{{ t('assistant.notMatched') }}</span>
                <span v-else>{{ Math.round(item.confidence * 100) }}%</span>
              </div>
            </div>
            <div class="shrink-0 text-right">
              <div
                v-if="item.priceStatus === 'ok' && item.platinum !== null"
                class="text-[15px] font-semibold text-sky-300">
                {{ item.platinum }}
                <span class="text-[10px] font-normal text-slate-400">p</span>
              </div>
              <div v-else class="max-w-24 truncate text-[10px] text-slate-500">
                {{
                  item.priceStatus === 'error'
                    ? t('assistant.priceError')
                    : t('assistant.priceUnavailable')
                }}
              </div>
            </div>
          </div>
        </div>
        <div v-else class="flex flex-1 flex-col items-center justify-center gap-2 text-center">
          <UIcon name="i-tabler-text-recognition" class="size-7 text-slate-500" />
          <p class="text-xs text-slate-400">{{ sceneMessage }}</p>
          <p class="max-w-[320px] text-[11px] leading-relaxed text-slate-500">
            {{ t('assistant.unknownSceneHint') }}
          </p>
        </div>
        <div class="mt-2 flex shrink-0 items-center justify-between gap-2">
          <span class="min-w-0 truncate text-[10px] text-slate-500">
            {{ t('assistant.priceNote') }}
          </span>
          <button
            type="button"
            class="flex shrink-0 items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] text-sky-300 transition-colors hover:bg-sky-500/25"
            @click="openDetail">
            {{ t('assistant.hudOpenDetail') }}
            <UIcon name="i-tabler-arrow-up-right" class="size-3.5" />
          </button>
        </div>
      </div>

      <div
        v-else-if="result.scene === 'riven'"
        class="flex min-h-0 flex-1 flex-col gap-2 px-3 py-2">
        <div class="rounded-lg border border-white/8 bg-white/5 px-2.5 py-2">
          <div class="text-[10px] uppercase tracking-wide text-slate-500">
            {{ t('assistant.rivenWeapon') }}
          </div>
          <div class="mt-0.5 truncate text-[14px] font-semibold text-fuchsia-200">
            {{
              result.riven?.weaponName ||
              result.riven?.weaponRaw ||
              t('assistant.rivenWeaponUnknown')
            }}
          </div>
          <div class="mt-1 flex gap-3 text-[10px] text-slate-400">
            <span v-if="result.riven?.rank !== null && result.riven?.rank !== undefined">
              {{ t('assistant.rivenRank') }} {{ result.riven.rank }}
            </span>
            <span v-if="result.riven?.polarity">{{ result.riven.polarity }}</span>
          </div>
        </div>
        <div class="wf-scroll min-h-0 flex-1 overflow-y-auto">
          <div v-if="result.riven?.stats.length" class="flex flex-col gap-1">
            <div
              v-for="(stat, index) in result.riven.stats"
              :key="`${stat.rawText}-${index}`"
              class="flex items-center justify-between gap-2 rounded-md bg-white/4 px-2 py-1 text-[12px]">
              <span class="min-w-0 truncate text-slate-200">{{ stat.name || stat.rawText }}</span>
              <span
                class="shrink-0 font-mono font-semibold"
                :class="(stat.value ?? 0) >= 0 ? 'text-sky-300' : 'text-rose-300'">
                {{ stat.value !== null ? `${stat.value > 0 ? '+' : ''}${stat.value}` : '' }}
              </span>
            </div>
          </div>
          <div
            v-else
            class="flex h-full flex-col items-center justify-center gap-1.5 text-center text-xs text-slate-400">
            <UIcon name="i-tabler-diamond" class="size-6 text-slate-500" />
            <span>{{ sceneMessage }}</span>
          </div>
        </div>
        <div class="flex shrink-0 items-center justify-between gap-2">
          <span class="min-w-0 truncate text-[10px] text-slate-500">
            {{ t('assistant.rivenPriceNote') }}
          </span>
          <button
            type="button"
            class="flex shrink-0 items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] text-sky-300 transition-colors hover:bg-sky-500/25"
            @click="openDetail">
            {{ t('assistant.hudOpenDetail') }}
            <UIcon name="i-tabler-arrow-up-right" class="size-3.5" />
          </button>
        </div>
      </div>

      <div
        v-else
        class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <UIcon name="i-tabler-alert-circle" class="size-7 text-amber-400" />
        <p class="text-[13px] font-medium text-slate-200">
          {{ sceneMessage || t('assistant.unknownSceneHint') }}
        </p>
        <p class="text-[11px] leading-relaxed text-slate-500">
          {{ t('assistant.lowConfidenceHint') }}
        </p>
        <button
          type="button"
          class="mt-1 rounded-md bg-white/10 px-3 py-1 text-[11px] text-slate-200 transition-colors hover:bg-white/15"
          @click="openDetail">
          {{ t('assistant.hudOpenDetail') }}
        </button>
      </div>
    </div>
  </div>
</template>
