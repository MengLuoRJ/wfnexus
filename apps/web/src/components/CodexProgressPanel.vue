<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  deleteCodexProgress,
  upsertCodexProgress,
  type CodexProgress,
} from '@/api/codex'
import { getHttpStatus } from '@/api/http'
import { clampScannedCount, MAX_SCANNED_COUNT, parseScannedCount } from '@/lib/codex'

const props = defineProps<{
  entryId: string
  scansRequired: number | null
  progress: CodexProgress | null
  userId: string | null
}>()

const { t } = useI18n()
const route = useRoute()
const queryClient = useQueryClient()

const scanDraft = ref(clampScannedCount(props.progress?.scannedCount ?? 0))
const feedback = ref<'saved' | 'failed' | 'loginRequired' | null>(null)

watch(
  () => [props.entryId, props.progress?.scannedCount] as const,
  () => {
    scanDraft.value = clampScannedCount(props.progress?.scannedCount ?? 0)
  },
)

watch(
  () => props.entryId,
  () => {
    feedback.value = null
  },
)

const savedCount = computed(() => props.progress?.scannedCount ?? 0)
const dirty = computed(() => scanDraft.value !== savedCount.value)
const unlocked = computed(() => props.progress?.unlocked ?? false)

const mutation = useMutation({
  mutationFn: async (action: 'increment' | 'saveScans' | 'toggleUnlock' | 'clear') => {
    if (action === 'clear') {
      await deleteCodexProgress(props.entryId)
      return
    }
    if (action === 'toggleUnlock') {
      await upsertCodexProgress({ entryId: props.entryId, unlocked: !unlocked.value })
      return
    }
    const next =
      action === 'increment'
        ? clampScannedCount(savedCount.value + 1)
        : parseScannedCount(scanDraft.value)
    if (next === null) throw new Error('INVALID_SCANNED_COUNT')
    await upsertCodexProgress({ entryId: props.entryId, scannedCount: next })
  },
  onSuccess: async () => {
    feedback.value = 'saved'
    await queryClient.invalidateQueries({ queryKey: ['codex', 'progress'] })
  },
  onError: (error) => {
    feedback.value = getHttpStatus(error) === 401 ? 'loginRequired' : 'failed'
  },
})

const pending = computed(() => mutation.isPending.value)

function submit(action: 'increment' | 'saveScans' | 'toggleUnlock' | 'clear') {
  if (pending.value) return
  feedback.value = null
  if (action === 'saveScans' && parseScannedCount(scanDraft.value) === null) {
    feedback.value = 'failed'
    return
  }
  mutation.mutate(action)
}

function onScanInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value
  const parsed = raw === '' ? 0 : Number(raw)
  scanDraft.value = clampScannedCount(parsed)
}

const statusLabel = computed(() => {
  if (props.scansRequired && props.scansRequired > 0) {
    return t('codex.progress.scansOfRequired', {
      current: savedCount.value,
      required: props.scansRequired,
    })
  }
  return t('codex.progress.scansOnly', { current: savedCount.value })
})
</script>

<template>
  <section class="rounded-xl border border-default p-4" data-testid="codex-progress">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
        <UIcon name="i-lucide-bookmark-check" class="size-4 text-primary" />
        {{ t('codex.progress.title') }}
      </h3>
      <UBadge
        v-if="userId && unlocked"
        color="success"
        variant="soft"
        size="sm"
        data-testid="codex-unlocked-badge"
      >
        {{ t('codex.progress.unlockedBadge') }}
      </UBadge>
    </div>

    <div v-if="!userId" class="mt-3 space-y-3">
      <p class="text-sm leading-6 text-muted">{{ t('codex.progress.guestDescription') }}</p>
      <UButton
        :to="{ name: 'login', query: { redirect: route.fullPath } }"
        size="sm"
        variant="soft"
        data-testid="codex-progress-login"
      >
        {{ t('codex.progress.login') }}
      </UButton>
    </div>

    <div v-else class="mt-3 space-y-3">
      <p class="text-sm text-toned" data-testid="codex-progress-status">
        {{ statusLabel }}
      </p>

      <div class="flex flex-wrap items-end gap-2">
        <div>
          <label for="codex-scan-count" class="mb-1 block text-xs font-medium text-muted">
            {{ t('codex.progress.scansLabel') }}
          </label>
          <input
            id="codex-scan-count"
            :value="scanDraft"
            type="number"
            min="0"
            :max="MAX_SCANNED_COUNT"
            step="1"
            inputmode="numeric"
            class="w-24 rounded-md border border-default bg-default px-2.5 py-2 text-sm tabular-nums text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            :aria-label="t('codex.progress.scansLabel')"
            data-testid="codex-scan-input"
            @input="onScanInput"
          />
        </div>
        <UButton
          size="sm"
          variant="soft"
          icon="i-lucide-plus"
          :disabled="pending || savedCount >= MAX_SCANNED_COUNT"
          data-testid="codex-scan-add"
          @click="submit('increment')"
        >
          {{ t('codex.progress.scanPlusOne') }}
        </UButton>
        <UButton
          size="sm"
          variant="outline"
          color="neutral"
          :disabled="pending || !dirty"
          data-testid="codex-scan-save"
          @click="submit('saveScans')"
        >
          {{ t('codex.progress.saveScans') }}
        </UButton>
        <UButton
          size="sm"
          :color="unlocked ? 'neutral' : 'success'"
          variant="soft"
          :icon="unlocked ? 'i-lucide-lock-open' : 'i-lucide-lock'"
          :disabled="pending"
          data-testid="codex-unlock-toggle"
          @click="submit('toggleUnlock')"
        >
          {{ unlocked ? t('codex.progress.markLocked') : t('codex.progress.markUnlocked') }}
        </UButton>
        <UButton
          size="sm"
          variant="ghost"
          color="error"
          icon="i-lucide-trash-2"
          :disabled="pending || !progress"
          data-testid="codex-progress-clear"
          @click="submit('clear')"
        >
          {{ t('codex.progress.clear') }}
        </UButton>
      </div>

      <p
        v-if="feedback"
        class="text-xs"
        :class="feedback === 'saved' ? 'text-success' : 'text-error'"
        data-testid="codex-progress-feedback"
      >
        {{
          feedback === 'saved'
            ? t('codex.progress.saved')
            : feedback === 'loginRequired'
              ? t('codex.progress.loginRequired')
              : t('codex.progress.saveFailed')
        }}
      </p>
    </div>
  </section>
</template>
