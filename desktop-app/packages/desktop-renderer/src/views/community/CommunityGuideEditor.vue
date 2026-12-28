<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  createCommunityGuide,
  getCommunityErrorInfo,
  searchCommunityTargets,
  updateCommunityGuide,
  type CommunityGuideDeclaration,
  type CommunityGuideDto,
  type CommunityTargetSearchDto,
} from '@/api/community'
import { usePreferencesStore } from '@/stores/preferences'
import { useSessionStore } from '@/stores/session'
import LoadingBlock from '@/components/LoadingBlock.vue'
import EmptyState from '@/components/EmptyState.vue'

const props = defineProps<{ open: boolean; editGuide?: CommunityGuideDto | null }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; saved: [guide: CommunityGuideDto] }>()
const { t } = useI18n()
const preferences = usePreferencesStore()
const session = useSessionStore()

const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const realm = computed(() => preferences.realm)

const target = ref<CommunityTargetSearchDto | null>(null)
const targetSearch = ref('')
const appliedSearch = ref('')
const title = ref('')
const summary = ref('')
const authorName = ref('')
const url = ref('')
const declaration = ref<CommunityGuideDeclaration>('recommender')
const saving = ref(false)
const error = ref('')

let timer: number | undefined
watch(targetSearch, (value) => {
  if (timer !== undefined) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    appliedSearch.value = value.trim()
  }, 300)
})

const targetQuery = useQuery({
  queryKey: computed(() => [
    'community-target-search',
    realm.value,
    lang.value,
    appliedSearch.value,
    props.open,
  ]),
  queryFn: () =>
    searchCommunityTargets({ realm: realm.value, lang: lang.value, q: appliedSearch.value || 'a' }),
  enabled: computed(
    () => props.open && !props.editGuide && !target.value && appliedSearch.value.length > 0,
  ),
})

const declarationItems = computed(() => [
  { value: 'recommender', label: t('community.declarationRecommender') },
  { value: 'creator', label: t('community.declarationCreator') },
])

watch(
  () => props.open,
  (open) => {
    if (!open) return
    error.value = ''
    if (props.editGuide) {
      const guide = props.editGuide
      target.value = {
        kind: guide.target.kind,
        id: guide.target.id,
        name: guide.target.name,
        nameEn: guide.target.nameEn,
        categoryName: null,
        imageUrl: null,
      }
      title.value = guide.title
      summary.value = guide.summary
      authorName.value = guide.authorName
      url.value = guide.url
      declaration.value = guide.declaration
    } else {
      target.value = null
      targetSearch.value = ''
      appliedSearch.value = ''
      title.value = ''
      summary.value = ''
      authorName.value = session.displayName || ''
      url.value = ''
      declaration.value = 'recommender'
    }
  },
  { immediate: true },
)

async function save() {
  error.value = ''
  if (!target.value) {
    error.value = t('community.targetEmpty')
    return
  }
  if (
    !title.value.trim() ||
    !summary.value.trim() ||
    !authorName.value.trim() ||
    !url.value.trim()
  ) {
    error.value = t('common.error')
    return
  }
  saving.value = true
  try {
    let saved: CommunityGuideDto
    if (props.editGuide) {
      saved = await updateCommunityGuide(
        props.editGuide.id,
        {
          title: title.value.trim(),
          summary: summary.value.trim(),
          authorName: authorName.value.trim(),
          url: url.value.trim(),
          declaration: declaration.value,
        },
        { lang: lang.value },
      )
    } else {
      saved = await createCommunityGuide(
        {
          realm: realm.value,
          targetKind: target.value.kind,
          targetId: target.value.id,
          title: title.value.trim(),
          summary: summary.value.trim(),
          authorName: authorName.value.trim(),
          url: url.value.trim(),
          declaration: declaration.value,
        },
        { lang: lang.value },
      )
    }
    emit('saved', saved)
    emit('update:open', false)
  } catch (value) {
    error.value = getCommunityErrorInfo(value).message || t('community.loadFailed')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="t('community.createGuide')"
    :ui="{ content: 'max-w-2xl' }"
    @update:open="emit('update:open', $event)">
    <template #body>
      <div class="flex flex-col gap-3">
        <div v-if="!target" class="rounded-lg border border-default bg-elevated/35 p-2.5">
          <div class="text-[11px] font-medium text-muted">{{ t('community.target') }}</div>
          <UInput
            v-model="targetSearch"
            icon="i-tabler-search"
            size="sm"
            class="mt-1.5 w-full"
            :placeholder="t('community.targetSearch')" />
          <LoadingBlock v-if="targetQuery.isFetching.value" compact :label="t('common.loading')" />
          <div
            v-else-if="appliedSearch && targetQuery.data.value?.items.length"
            class="wf-scroll mt-2 flex max-h-40 flex-col gap-1 overflow-y-auto">
            <button
              v-for="item in targetQuery.data.value.items"
              :key="`${item.kind}-${item.id}`"
              type="button"
              class="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-elevated"
              @click="target = item">
              <img
                v-if="item.imageUrl"
                :src="item.imageUrl"
                alt=""
                class="size-7 shrink-0 object-contain"
                loading="lazy" />
              <UIcon v-else name="i-tabler-target" class="size-4 shrink-0 text-muted" />
              <span class="min-w-0 flex-1 truncate text-default">{{ item.name }}</span>
              <UBadge size="sm" color="neutral" variant="subtle">{{ item.kind }}</UBadge>
            </button>
          </div>
          <EmptyState
            v-else-if="appliedSearch"
            compact
            icon="i-tabler-target"
            :title="t('common.empty')" />
        </div>
        <div
          v-else
          class="flex items-center gap-2 rounded-lg border border-default bg-elevated/35 px-2.5 py-2">
          <UIcon name="i-tabler-target" class="size-4 text-primary" />
          <span class="min-w-0 flex-1 truncate text-xs font-medium text-default">
            {{ target.name }}
          </span>
          <UButton
            v-if="!editGuide"
            size="xs"
            color="neutral"
            variant="ghost"
            @click="target = null">
            {{ t('common.edit') }}
          </UButton>
        </div>

        <UFormField :label="t('community.titleLabel')">
          <UInput
            v-model="title"
            size="sm"
            class="w-full"
            :placeholder="t('community.guideTitlePlaceholder')"
            maxlength="120" />
        </UFormField>
        <UFormField :label="t('community.summaryLabel')">
          <UTextarea
            v-model="summary"
            :rows="5"
            class="w-full"
            :placeholder="t('community.guideBodyPlaceholder')"
            maxlength="2000" />
        </UFormField>
        <div class="grid grid-cols-2 gap-2">
          <UFormField :label="t('community.author')">
            <UInput v-model="authorName" size="sm" class="w-full" maxlength="80" />
          </UFormField>
          <UFormField :label="t('community.declaration')">
            <USelect v-model="declaration" :items="declarationItems" size="sm" class="w-full" />
          </UFormField>
        </div>
        <UFormField label="URL">
          <UInput v-model="url" size="sm" class="w-full" placeholder="https://" />
        </UFormField>
        <p v-if="error" class="rounded-md bg-error/10 px-2.5 py-1.5 text-xs text-error">
          {{ error }}
        </p>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          :disabled="saving"
          @click="emit('update:open', false)">
          {{ t('common.cancel') }}
        </UButton>
        <UButton size="sm" :loading="saving" @click="save">{{ t('community.publish') }}</UButton>
      </div>
    </template>
  </UModal>
</template>
