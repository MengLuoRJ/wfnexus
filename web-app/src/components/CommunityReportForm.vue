<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  createCommunityReport,
  type CommunityRealm,
  type CommunityReportReason,
  type CommunityReportTargetType,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import { communityErrorMessage } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = withDefaults(
  defineProps<{
    targetType: CommunityReportTargetType
    targetId: string
    realm?: CommunityRealm
    testIdPrefix?: string
  }>(),
  { testIdPrefix: 'report' },
)

const { t } = useI18n()
const toast = useToast()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => props.realm ?? preferences.realm)

const open = ref(false)
const reason = ref<CommunityReportReason>('spam')
const details = ref('')
const submitting = ref(false)
const errorText = ref('')

const reasonOptions = computed(() => [
  { value: 'spam', label: t('community.report.reasons.spam') },
  { value: 'abuse', label: t('community.report.reasons.abuse') },
  { value: 'misleading', label: t('community.report.reasons.misleading') },
  { value: 'other', label: t('community.report.reasons.other') },
])

function onReasonSelect(value: unknown) {
  if (typeof value === 'string' && ['spam', 'abuse', 'misleading', 'other'].includes(value)) {
    reason.value = value as CommunityReportReason
  }
}

function close() {
  open.value = false
  errorText.value = ''
}

async function submit() {
  if (submitting.value) return
  submitting.value = true
  errorText.value = ''
  try {
    await createCommunityReport(
      {
        realm: realm.value,
        targetType: props.targetType,
        targetId: props.targetId,
        reason: reason.value,
        details: details.value.trim() || undefined,
      },
      { lang: apiLang.value },
    )
    toast.add({ title: t('community.report.success'), color: 'success' })
    reason.value = 'spam'
    details.value = ''
    open.value = false
  } catch (error) {
    errorText.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="min-w-0">
    <UButton
      v-if="!open"
      size="xs"
      variant="ghost"
      color="neutral"
      icon="i-tabler-flag"
      :data-testid="`${testIdPrefix}-trigger`"
      @click="open = true"
    >
      {{ t('community.report.trigger') }}
    </UButton>
    <form
      v-else
      class="mt-2 space-y-2 rounded-xl border border-warning/30 bg-warning/5 p-3"
      :data-testid="`${testIdPrefix}-form`"
      @submit.prevent="submit"
    >
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-medium text-highlighted">{{ t('community.report.title') }}</p>
        <UButton
          type="button"
          size="xs"
          variant="ghost"
          color="neutral"
          icon="i-tabler-x"
          :aria-label="t('community.report.cancel')"
          @click="close"
        />
      </div>
      <div class="block text-xs text-muted">
        <span>{{ t('community.report.reasonLabel') }}</span>
        <USelect
          :model-value="reason"
          :items="reasonOptions"
          value-key="value"
          label-key="label"
          size="sm"
          :aria-label="t('community.report.reasonLabel')"
          class="mt-1 w-full"
          :data-testid="`${testIdPrefix}-reason`"
          @update:model-value="onReasonSelect"
        />
      </div>
      <label class="block text-xs text-muted">
        {{ t('community.report.detailsLabel') }}
        <textarea
          v-model="details"
          rows="2"
          maxlength="500"
          class="mt-1 w-full rounded-lg border border-default bg-default px-2 py-1.5 text-sm text-default"
          :placeholder="t('community.report.detailsPlaceholder')"
          :data-testid="`${testIdPrefix}-details`"
        />
      </label>
      <p v-if="errorText" class="text-xs text-error" :data-testid="`${testIdPrefix}-error`">
        {{ errorText }}
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          type="submit"
          size="xs"
          color="warning"
          :loading="submitting"
          :data-testid="`${testIdPrefix}-submit`"
        >
          {{ t('community.report.submit') }}
        </UButton>
        <UButton type="button" size="xs" variant="ghost" color="neutral" @click="close">
          {{ t('community.report.cancel') }}
        </UButton>
      </div>
    </form>
  </div>
</template>
