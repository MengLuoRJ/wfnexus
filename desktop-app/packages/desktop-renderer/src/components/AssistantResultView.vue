<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AssistantResult } from '@wfnexus/desktop-shared/types/desktop.type'

const props = defineProps<{ result: AssistantResult }>()
const { t } = useI18n()

const sceneMessage = computed(() => {
  const message = props.result.message
  if (!message || message === 'ocr-empty') return t('assistant.noText')
  if (message === 'ocr-failed') return t('assistant.ocrFailedHint')
  return message
})

const sceneLabel = computed(() => {
  if (props.result.scene === 'relic') return t('assistant.sceneRelic')
  if (props.result.scene === 'riven') return t('assistant.sceneRiven')
  return t('assistant.sceneUnknown')
})

function formatTime(iso: string): string {
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : iso
}
</script>

<template>
  <div class="flex flex-col gap-3 text-xs">
    <div class="flex flex-wrap items-center gap-2">
      <UBadge size="sm" color="primary" variant="subtle">{{ sceneLabel }}</UBadge>
      <span class="text-[11px] text-muted">{{ formatTime(result.capturedAt) }}</span>
      <span class="text-[11px] text-muted">· {{ (result.durationMs / 1000).toFixed(2) }}s</span>
      <span class="min-w-0 truncate text-[11px] text-muted">· {{ result.sourceName }}</span>
    </div>

    <div v-if="result.scene === 'relic'" class="flex flex-col gap-1.5">
      <div
        v-if="!result.relic?.items.length"
        class="rounded-md bg-default/50 px-2.5 py-2 text-[11px] text-muted">
        {{ sceneMessage }}
      </div>
      <div
        v-for="(item, index) in result.relic?.items ?? []"
        :key="`${item.rawText}-${index}`"
        class="flex items-center gap-3 rounded-lg border border-default bg-default/35 px-3 py-2">
        <div
          class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-elevated">
          <img v-if="item.iconUrl" :src="item.iconUrl" alt="" class="size-full object-contain" />
          <UIcon v-else name="i-tabler-gift" class="size-5 text-muted" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm font-medium text-default">
            {{ item.name || item.rawText }}
          </div>
          <div class="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span v-if="item.rawText !== item.name" class="truncate">
              {{ t('assistant.lines') }}: {{ item.rawText }}
            </span>
            <span v-if="item.ducats" class="text-amber-300">
              {{ item.ducats }} {{ t('assistant.ducats') }}
            </span>
            <span v-if="item.matched">
              {{ t('assistant.matchConfidence') }} {{ Math.round(item.confidence * 100) }}%
            </span>
            <UBadge v-else size="sm" color="neutral" variant="subtle">
              {{ t('assistant.notMatched') }}
            </UBadge>
          </div>
          <div v-if="!item.matched && item.candidates?.length" class="mt-1 text-[11px] text-muted">
            {{ t('assistant.candidates') }}: {{ item.candidates.join(' · ') }}
          </div>
        </div>
        <div class="shrink-0 text-right">
          <div
            v-if="item.priceStatus === 'ok' && item.platinum !== null"
            class="text-base font-semibold text-primary">
            {{ item.platinum }}
            <span class="text-[10px] font-normal text-muted">p</span>
          </div>
          <div v-else class="text-[11px] text-muted">
            {{
              item.priceStatus === 'error'
                ? t('assistant.priceError')
                : t('assistant.priceUnavailable')
            }}
          </div>
          <div class="mt-0.5 text-[10px] text-muted">{{ t('assistant.price') }}</div>
        </div>
      </div>
      <p class="text-[10px] leading-relaxed text-muted">{{ t('assistant.priceNote') }}</p>
    </div>

    <div v-else-if="result.scene === 'riven'" class="flex flex-col gap-2">
      <div class="rounded-lg border border-default bg-default/35 p-3">
        <div class="text-[10px] uppercase tracking-wide text-muted">
          {{ t('assistant.rivenWeapon') }}
        </div>
        <div class="mt-0.5 text-sm font-semibold text-fuchsia-300">
          {{
            result.riven?.weaponName || result.riven?.weaponRaw || t('assistant.rivenWeaponUnknown')
          }}
        </div>
        <div class="mt-1 flex flex-wrap gap-3 text-[11px] text-muted">
          <span v-if="result.riven?.weaponRaw && result.riven?.weaponName">
            {{ t('assistant.lines') }}: {{ result.riven.weaponRaw }}
          </span>
          <span v-if="result.riven?.rank !== null && result.riven?.rank !== undefined">
            {{ t('assistant.rivenRank') }} {{ result.riven.rank }}
          </span>
          <span v-if="result.riven?.polarity">{{ result.riven.polarity }}</span>
        </div>
      </div>
      <div v-if="result.riven?.stats.length" class="grid grid-cols-2 gap-1.5">
        <div
          v-for="(stat, index) in result.riven.stats"
          :key="index"
          class="flex items-center justify-between gap-2 rounded-md border border-default bg-default/35 px-2.5 py-1.5">
          <div class="min-w-0">
            <div class="truncate text-xs font-medium text-default">
              {{ stat.name || stat.rawText }}
            </div>
            <div v-if="stat.name" class="truncate text-[10px] text-muted">{{ stat.rawText }}</div>
          </div>
          <span
            class="shrink-0 font-mono text-xs font-semibold"
            :class="(stat.value ?? 0) >= 0 ? 'text-primary' : 'text-rose-300'">
            {{ stat.value !== null ? `${stat.value > 0 ? '+' : ''}${stat.value}` : '' }}
          </span>
        </div>
      </div>
      <p class="text-[10px] leading-relaxed text-muted">
        {{ t('assistant.rivenScoreHint') }} · {{ t('assistant.rivenPriceNote') }}
      </p>
    </div>

    <div v-else class="rounded-lg border border-amber-500/25 bg-amber-500/8 p-3">
      <div class="text-xs font-medium text-default">
        {{ sceneMessage || t('assistant.unknownSceneHint') }}
      </div>
      <p class="mt-1 text-[11px] leading-relaxed text-muted">
        {{ t('assistant.lowConfidenceHint') }}
      </p>
    </div>

    <details class="rounded-lg border border-default bg-default/30 p-2.5">
      <summary class="cursor-pointer select-none text-[11px] font-medium text-muted">
        {{ t('assistant.lines') }} ({{ result.lines.length }})
      </summary>
      <pre
        class="wf-selectable mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-default"
        >{{ result.ocrText || sceneMessage }}</pre>
    </details>
  </div>
</template>
