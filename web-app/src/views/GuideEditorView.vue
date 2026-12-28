<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  createCommunityGuide,
  deleteCommunityGuide,
  fetchCommunityGuide,
  getCommunityErrorInfo,
  searchCommunityTargets,
  updateCommunityGuide,
  type CommunityGuideDeclaration,
  type CommunityGuideDto,
  type CommunityRealm,
  type CommunityTargetKind,
  type CommunityTargetSearchDto,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import { communityErrorMessage } from '@/lib/community'
import { normalizeOptionalQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

interface SelectedTarget {
  kind: CommunityTargetKind
  id: string
  name: string
  nameEn?: string
}

const TARGET_KINDS: CommunityTargetKind[] = ['item', 'mod', 'resource', 'codex']
function parseKind(value: unknown): CommunityTargetKind | null {
  return typeof value === 'string' && (TARGET_KINDS as string[]).includes(value)
    ? (value as CommunityTargetKind)
    : null
}

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const isEdit = computed(() => route.name === 'community-guide-edit')
const editId = computed(() => {
  const value = route.params.id
  return typeof value === 'string' ? value.trim() : ''
})

function readTargetFromQuery(): SelectedTarget | null {
  const kind = parseKind(route.query.targetKind)
  const id = normalizeOptionalQuery(route.query.targetId)
  if (!kind || !id) return null
  return { kind, id, name: normalizeOptionalQuery(route.query.targetName) || id }
}

const selectedTarget = ref<SelectedTarget | null>(isEdit.value ? null : readTargetFromQuery())

watch(
  () => [route.query.targetKind, route.query.targetId, route.query.targetName],
  () => {
    if (isEdit.value) return
    const parsed = readTargetFromQuery()
    if (!parsed) {
      selectedTarget.value = null
      return
    }
    const current = selectedTarget.value
    if (current && current.kind === parsed.kind && current.id === parsed.id) return
    selectedTarget.value = parsed
  },
)

const showTargetPicker = computed(() => !isEdit.value && !selectedTarget.value)

const targetSearchInput = ref('')
const targetSearchQuery = ref('')
let targetSearchTimer: number | undefined
watch(targetSearchInput, (value) => {
  if (targetSearchTimer !== undefined) window.clearTimeout(targetSearchTimer)
  targetSearchTimer = window.setTimeout(() => {
    targetSearchQuery.value = value.trim()
  }, 250)
})
onBeforeUnmount(() => {
  if (targetSearchTimer !== undefined) window.clearTimeout(targetSearchTimer)
})
const targetKindFilter = ref<CommunityTargetKind | 'all'>('all')

const targetSearchResult = useQuery({
  queryKey: computed(() =>
    communityKeys.targetSearch(
      realm.value,
      apiLang.value,
      targetSearchQuery.value,
      targetKindFilter.value === 'all' ? null : targetKindFilter.value,
    ),
  ),
  queryFn: () =>
    searchCommunityTargets({
      realm: realm.value,
      lang: apiLang.value,
      q: targetSearchQuery.value,
      kind: targetKindFilter.value === 'all' ? null : targetKindFilter.value,
    }),
  enabled: computed(
    () => Boolean(user.value) && showTargetPicker.value && targetSearchQuery.value.length > 0,
  ),
  placeholderData: keepPreviousData,
  retry: 1,
})
const targetResults = computed(() => targetSearchResult.data.value?.items ?? [])

function chooseTarget(result: CommunityTargetSearchDto) {
  selectedTarget.value = { kind: result.kind, id: result.id, name: result.name, nameEn: result.nameEn }
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  next.targetKind = result.kind
  next.targetId = result.id
  next.targetName = result.name
  void router.replace({ query: next })
}

function clearTarget() {
  selectedTarget.value = null
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value && !['targetKind', 'targetId', 'targetName'].includes(key)) {
      next[key] = value
    }
  }
  void router.replace({ query: next })
}

const guideQuery = useQuery({
  queryKey: computed(() => communityKeys.guide(realm.value, apiLang.value, editId.value)),
  queryFn: () => fetchCommunityGuide(editId.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(user.value) && isEdit.value && Boolean(editId.value)),
  retry: 1,
})
const guide = computed<CommunityGuideDto | null>(() => guideQuery.data.value ?? null)
const locked = computed(() => guide.value?.status === 'hidden')

const title = ref('')
const summary = ref('')
const authorName = ref('')
const url = ref('')
const declaration = ref<CommunityGuideDeclaration>('creator')
const initializedKey = ref<string | null>(null)
const submitAttempted = ref(false)
const submitting = ref(false)
const saveError = ref('')
const deleting = ref(false)

watch(
  guide,
  () => {
    if (!isEdit.value) return
    const loaded = guide.value
    if (!loaded) return
    const key = `${loaded.id}:${loaded.updatedAt}`
    if (initializedKey.value === key) return
    initializedKey.value = key
    title.value = loaded.title
    summary.value = loaded.summary
    authorName.value = loaded.authorName
    url.value = loaded.url
    declaration.value = loaded.declaration
    submitAttempted.value = false
    saveError.value = ''
  },
  { immediate: true },
)

const currentTarget = computed<SelectedTarget | null>(() =>
  isEdit.value
    ? guide.value
      ? { kind: guide.value.target.kind, id: guide.value.target.id, name: guide.value.target.name }
      : null
    : selectedTarget.value,
)

function validHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

const titleError = computed(() =>
  submitAttempted.value && !title.value.trim() ? t('community.guides.titleRequired') : '',
)
const summaryError = computed(() =>
  submitAttempted.value && !summary.value.trim() ? t('community.guides.summaryRequired') : '',
)
const authorError = computed(() =>
  submitAttempted.value && !authorName.value.trim() ? t('community.guides.authorRequired') : '',
)
const urlError = computed(() =>
  submitAttempted.value && !validHttpUrl(url.value.trim()) ? t('community.guides.urlRequired') : '',
)
const targetError = computed(() =>
  submitAttempted.value && !isEdit.value && !selectedTarget.value
    ? t('community.editor.guideTargetRequired')
    : '',
)

const canSubmit = computed(
  () =>
    Boolean(currentTarget.value) &&
    !locked.value &&
    !submitting.value &&
    !deleting.value &&
    Boolean(title.value.trim()) &&
    Boolean(summary.value.trim()) &&
    Boolean(authorName.value.trim()) &&
    validHttpUrl(url.value.trim()),
)

const headerTitle = computed(() =>
  isEdit.value ? t('community.editor.guideEditTitle') : t('community.editor.guideCreateTitle'),
)
const backLink = computed(() =>
  isEdit.value
    ? { name: 'community-guide-detail', params: { id: editId.value } }
    : { name: 'community', query: { tab: 'guides' } },
)

useHead({ title: headerTitle })

function statusClass(status: string): string {
  if (status === 'approved') return 'border-success/40 bg-success/10 text-success'
  if (status === 'pending') return 'border-warning/40 bg-warning/10 text-warning'
  return 'border-error/40 bg-error/10 text-error'
}

function describeLoadError(): string {
  const info = getCommunityErrorInfo(guideQuery.error.value)
  if (info.code === 'GUIDE_NOT_FOUND') return t('community.detail.notFoundDescription')
  if (info.status === 403) return t('community.detail.noPermission')
  return communityErrorMessage(guideQuery.error.value, (key) => t(key))
}

async function submit() {
  submitAttempted.value = true
  saveError.value = ''
  if (!canSubmit.value) return
  submitting.value = true
  try {
    const payload = {
      title: title.value.trim(),
      summary: summary.value.trim(),
      authorName: authorName.value.trim(),
      url: url.value.trim(),
      declaration: declaration.value,
    }
    let savedId: string
    if (isEdit.value) {
      const updated = await updateCommunityGuide(editId.value, payload, { lang: apiLang.value })
      savedId = updated.id
      toast.add({ title: t('community.guides.updated'), color: 'success' })
    } else if (currentTarget.value) {
      const created = await createCommunityGuide(
        {
          realm: realm.value,
          targetKind: currentTarget.value.kind,
          targetId: currentTarget.value.id,
          ...payload,
        },
        { lang: apiLang.value },
      )
      savedId = created.id
      toast.add({ title: t('community.guides.created'), color: 'success' })
    } else {
      return
    }
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community-guide-detail', params: { id: savedId } })
  } catch (error) {
    saveError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    submitting.value = false
  }
}

async function removeGuide() {
  if (!isEdit.value || deleting.value || submitting.value) return
  deleting.value = true
  saveError.value = ''
  try {
    await deleteCommunityGuide(editId.value)
    toast.add({ title: t('community.editor.toast.guideDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community', query: { tab: 'guides' } })
  } catch (error) {
    saveError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="space-y-6" data-testid="guide-editor-page">
    <div>
      <RouterLink
        :to="backLink"
        class="inline-flex items-center gap-1 text-sm text-muted transition hover:text-highlighted"
      >
        <UIcon name="i-tabler-arrow-left" class="size-4" />
        {{ t('community.back') }}
      </RouterLink>
      <h1 class="mt-1 text-2xl font-semibold text-highlighted">{{ headerTitle }}</h1>
    </div>

    <div v-if="sessionPending" class="h-64 animate-pulse rounded-2xl bg-elevated/60" />

    <div
      v-else-if="!user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid="guide-editor-guest"
    >
      <div>
        <p class="font-medium text-highlighted">{{ t('community.guides.loginTitle') }}</p>
        <p class="mt-0.5 text-sm text-muted">{{ t('community.guestDescription') }}</p>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <UButton :to="{ name: 'login', query: { redirect: route.fullPath } }" size="sm" icon="i-tabler-login">
          {{ t('community.guides.loginAction') }}
        </UButton>
        <UButton :to="{ name: 'register', query: { redirect: route.fullPath } }" size="sm" variant="outline" color="neutral">
          {{ t('community.register') }}
        </UButton>
      </div>
    </div>

    <template v-else>
      <div v-if="isEdit && guideQuery.isPending.value" class="h-64 animate-pulse rounded-2xl bg-elevated/60" />
      <div
        v-else-if="isEdit && guideQuery.isError.value"
        class="rounded-2xl border border-error/40 bg-error/5 p-5"
        data-testid="guide-editor-load-error"
      >
        <p class="font-medium text-highlighted">{{ t('community.loadError') }}</p>
        <p class="mt-1 text-sm text-muted">{{ describeLoadError() }}</p>
        <div class="mt-3 flex gap-2">
          <UButton size="sm" variant="outline" color="neutral" @click="guideQuery.refetch()">
            {{ t('common.retry') }}
          </UButton>
          <UButton :to="{ name: 'community', query: { tab: 'guides' } }" size="sm" variant="outline" color="neutral">
            {{ t('community.backToCommunity') }}
          </UButton>
        </div>
      </div>

      <section
        v-else-if="showTargetPicker"
        class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
        data-testid="guide-target-picker"
      >
        <div>
          <h2 class="text-lg font-semibold text-highlighted">{{ t('community.editor.guideTargetLabel') }}</h2>
          <p class="mt-0.5 text-sm text-muted">{{ t('community.editor.guideTargetPlaceholder') }}</p>
        </div>
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <UInput
            v-model="targetSearchInput"
            icon="i-tabler-search"
            :placeholder="t('community.editor.guideTargetPlaceholder')"
            class="w-full lg:max-w-sm"
            autocomplete="off"
            data-testid="guide-target-search"
          />
          <div class="flex flex-wrap gap-1.5">
            <UButton
              size="sm"
              :variant="targetKindFilter === 'all' ? 'solid' : 'outline'"
              :color="targetKindFilter === 'all' ? 'primary' : 'neutral'"
              @click="targetKindFilter = 'all'"
            >
              {{ t('community.editor.targetKindAll') }}
            </UButton>
            <UButton
              v-for="kind in TARGET_KINDS"
              :key="kind"
              size="sm"
              :variant="targetKindFilter === kind ? 'solid' : 'outline'"
              :color="targetKindFilter === kind ? 'primary' : 'neutral'"
              @click="targetKindFilter = kind"
            >
              {{ t(`community.editor.targetKind${kind.charAt(0).toUpperCase()}${kind.slice(1)}`) }}
            </UButton>
          </div>
        </div>
        <p v-if="!targetSearchQuery" class="rounded-xl border border-dashed border-default p-4 text-sm text-muted">
          {{ t('community.empty.targetSearch') }}
        </p>
        <p v-else-if="targetResults.length === 0" class="rounded-xl border border-dashed border-default p-4 text-sm text-muted">
          {{ t('community.empty.noTargetSearch') }}
        </p>
        <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="item in targetResults"
            :key="`${item.kind}:${item.id}`"
            type="button"
            class="flex items-center gap-3 rounded-xl border border-default bg-default/60 p-3 text-left transition hover:border-primary/50"
            @click="chooseTarget(item)"
          >
            <CatalogImage :src="item.imageUrl" :alt="item.name" class="size-11 shrink-0" icon="i-tabler-book-2" />
            <div class="min-w-0">
              <p class="truncate font-medium text-highlighted">{{ item.name }}</p>
              <p class="truncate text-xs text-muted">{{ t(`community.targetKinds.${item.kind}`) }}</p>
            </div>
          </button>
        </div>
      </section>

      <template v-else-if="currentTarget">
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/20 p-4">
          <div class="flex items-center gap-2">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-elevated text-muted"><UIcon name="i-tabler-book-2" class="size-5" /></span>
            <div>
              <p class="text-xs text-muted">{{ t('community.editor.guideTargetSelected') }}</p>
              <p class="font-medium text-highlighted">{{ currentTarget.name }}</p>
            </div>
          </div>
          <div v-if="!isEdit" class="flex flex-wrap gap-2">
            <UButton size="sm" variant="outline" color="neutral" icon="i-tabler-repeat" @click="clearTarget">
              {{ t('community.editor.guideTargetChange') }}
            </UButton>
          </div>
          <span v-else class="text-xs text-muted">{{ t('community.editor.guideTargetLockedNote') }}</span>
        </div>

        <div
          v-if="guide && guide.status !== 'hidden'"
          class="rounded-2xl border p-4 text-sm"
          :class="statusClass(guide.status)"
          data-testid="guide-editor-status"
        >
          <p class="font-medium">{{ t(`community.status.${guide.status}`) }}</p>
          <p v-if="guide.status === 'pending'" class="mt-0.5">{{ t('community.guides.pendingNotice') }}</p>
          <p v-else-if="guide.status === 'rejected'" class="mt-0.5">{{ t('community.guides.rejectedNotice') }}</p>
          <p v-else-if="guide.status === 'approved'" class="mt-0.5">{{ t('community.editor.publishedNote') }}</p>
          <p v-if="guide.reviewNote" class="mt-1 text-xs">
            {{ t('community.shortReviews.reviewNote') }}：{{ guide.reviewNote }}
          </p>
        </div>
        <div
          v-if="locked"
          class="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning"
          data-testid="guide-editor-hidden-notice"
        >
          {{ t('community.editor.hiddenNotice') }}
        </div>

        <section class="space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5">
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="guide-title" class="mb-1 block text-sm font-medium text-highlighted">
                {{ t('community.guides.titleLabel') }}
              </label>
              <UInput
                id="guide-title"
                v-model="title"
                :placeholder="t('community.guides.titlePlaceholder')"
                maxlength="100"
                class="w-full"
                :disabled="locked"
                data-testid="guide-title"
              />
              <p v-if="titleError" class="mt-1 text-xs text-error">{{ titleError }}</p>
            </div>
            <div>
              <label for="guide-author" class="mb-1 block text-sm font-medium text-highlighted">
                {{ t('community.guides.authorLabel') }}
              </label>
              <UInput
                id="guide-author"
                v-model="authorName"
                :placeholder="t('community.guides.authorPlaceholder')"
                maxlength="80"
                class="w-full"
                :disabled="locked"
                data-testid="guide-author"
              />
              <p v-if="authorError" class="mt-1 text-xs text-error">{{ authorError }}</p>
            </div>
          </div>

          <div>
            <label for="guide-summary" class="mb-1 block text-sm font-medium text-highlighted">
              {{ t('community.guides.summaryLabel') }}
            </label>
            <textarea
              id="guide-summary"
              v-model="summary"
              rows="4"
              maxlength="500"
              :placeholder="t('community.guides.summaryPlaceholder')"
              :disabled="locked"
              class="w-full rounded-lg border border-default bg-default px-3 py-2 text-sm text-highlighted outline-none transition placeholder:text-muted focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
              data-testid="guide-summary"
            />
            <div class="mt-1 flex items-center justify-between gap-2">
              <p v-if="summaryError" class="text-xs text-error">{{ summaryError }}</p>
              <span class="ml-auto text-xs text-muted">
                {{ t('community.guides.charCount', { count: Array.from(summary).length, max: 500 }) }}
              </span>
            </div>
          </div>

          <div>
            <label for="guide-url" class="mb-1 block text-sm font-medium text-highlighted">
              {{ t('community.guides.urlLabel') }}
            </label>
            <UInput
              id="guide-url"
              v-model="url"
              :placeholder="t('community.guides.urlPlaceholder')"
              maxlength="1000"
              class="w-full"
              :disabled="locked"
              data-testid="guide-url"
            />
            <p v-if="urlError" class="mt-1 text-xs text-error">{{ urlError }}</p>
          </div>

          <div>
            <p class="mb-1 text-sm font-medium text-highlighted">
              {{ t('community.guides.declarationLabel') }}
            </p>
            <div class="flex flex-wrap gap-2" role="radiogroup">
              <UButton
                size="sm"
                :variant="declaration === 'creator' ? 'solid' : 'outline'"
                :color="declaration === 'creator' ? 'primary' : 'neutral'"
                :disabled="locked"
                :aria-checked="declaration === 'creator'"
                role="radio"
                data-testid="guide-declaration-creator"
                @click="declaration = 'creator'"
              >
                {{ t('community.guides.declarationCreator') }}
              </UButton>
              <UButton
                size="sm"
                :variant="declaration === 'recommender' ? 'solid' : 'outline'"
                :color="declaration === 'recommender' ? 'primary' : 'neutral'"
                :disabled="locked"
                :aria-checked="declaration === 'recommender'"
                role="radio"
                data-testid="guide-declaration-recommender"
                @click="declaration = 'recommender'"
              >
                {{ t('community.guides.declarationRecommender') }}
              </UButton>
            </div>
          </div>

          <p v-if="targetError" class="text-xs text-error">{{ targetError }}</p>
          <p v-if="saveError" class="text-xs text-error" data-testid="guide-save-error">{{ saveError }}</p>

          <div class="flex flex-wrap items-center gap-2">
            <UButton
              :loading="submitting"
              :disabled="submitting || deleting || locked"
              icon="i-tabler-send"
              data-testid="guide-submit"
              @click="submit"
            >
              {{ isEdit ? t('community.guides.save') : t('community.guides.submit') }}
            </UButton>
            <UButton
              v-if="isEdit"
              variant="outline"
              color="error"
              icon="i-tabler-trash"
              :loading="deleting"
              :disabled="submitting || deleting"
              data-testid="guide-delete"
              @click="removeGuide"
            >
              {{ t('community.detail.delete') }}
            </UButton>
          </div>
        </section>
      </template>
    </template>
  </div>
</template>
