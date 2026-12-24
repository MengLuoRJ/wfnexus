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
  type CommunityGuideStatus,
  type CommunityRealm,
  type CommunityTargetKind,
  type CommunityTargetSearchDto,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import { communityErrorMessage } from '@/lib/community'
import { normalizeOptionalQuery } from '@/lib/database'
import { usePreferencesStore } from '@/stores/preferences'

type SaveStatus = 'draft' | 'published'

interface SelectedTarget {
  kind: CommunityTargetKind
  id: string
  name: string
  nameEn?: string
  categoryName?: string | null
  imageUrl?: string | null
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
  const name = normalizeOptionalQuery(route.query.targetName)
  return { kind, id, name: name || id }
}

const selectedTarget = ref<SelectedTarget | null>(
  isEdit.value ? null : readTargetFromQuery(),
)

function replaceQuery(patch: Record<string, string | undefined>) {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (typeof value === 'string' && value) next[key] = value
  }
  for (const [key, value] of Object.entries(patch)) {
    if (value) next[key] = value
    else delete next[key]
  }
  void router.replace({ query: next })
}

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

const targetSearchQueryResult = useQuery({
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
    () =>
      Boolean(user.value) &&
      showTargetPicker.value &&
      targetSearchQuery.value.length > 0,
  ),
  placeholderData: keepPreviousData,
  retry: 1,
})
const targetResults = computed(() => targetSearchQueryResult.data.value?.items ?? [])

function chooseTarget(result: CommunityTargetSearchDto) {
  selectedTarget.value = {
    kind: result.kind,
    id: result.id,
    name: result.name,
    nameEn: result.nameEn,
    categoryName: result.categoryName,
    imageUrl: result.imageUrl,
  }
  replaceQuery({
    targetKind: result.kind,
    targetId: result.id,
    targetName: result.name,
  })
}

function clearTarget() {
  selectedTarget.value = null
  replaceQuery({
    targetKind: undefined,
    targetId: undefined,
    targetName: undefined,
  })
}

const guideQuery = useQuery({
  queryKey: computed(() => communityKeys.guide(realm.value, apiLang.value, editId.value)),
  queryFn: () => fetchCommunityGuide(editId.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(user.value) && isEdit.value && Boolean(editId.value)),
  retry: 1,
})
const guide = computed(() => guideQuery.data.value ?? null)

const guideTitle = ref('')
const guideBody = ref('')
const initializedKey = ref<string | null>(null)
const submitAttempted = ref(false)
const savingStatus = ref<SaveStatus | null>(null)
const saveError = ref('')
const deleting = ref(false)

const serverStatus = computed<CommunityGuideStatus | null>(() =>
  isEdit.value ? (guide.value?.status ?? null) : null,
)
const locked = computed(() => serverStatus.value === 'hidden')
const isPublishedMode = computed(() => serverStatus.value === 'published')

watch(
  guide,
  () => {
    if (!isEdit.value) return
    const loaded = guide.value
    if (!loaded) return
    const key = `${loaded.id}:${loaded.updatedAt}`
    if (initializedKey.value === key) return
    initializedKey.value = key
    guideTitle.value = loaded.title
    guideBody.value = loaded.body
    submitAttempted.value = false
    saveError.value = ''
  },
  { immediate: true },
)

watch([isEdit, editId], () => {
  initializedKey.value = null
  if (!isEdit.value) {
    guideTitle.value = ''
    guideBody.value = ''
    submitAttempted.value = false
    saveError.value = ''
  }
})

const currentTarget = computed<SelectedTarget | null>(() => {
  if (isEdit.value) {
    const loaded = guide.value
    return loaded
      ? { kind: loaded.target.kind, id: loaded.target.id, name: loaded.target.name }
      : null
  }
  return selectedTarget.value
})

const titleError = computed(() =>
  submitAttempted.value && !guideTitle.value.trim()
    ? t('community.editor.guideTitleRequired')
    : '',
)
const bodyError = computed(() =>
  submitAttempted.value && !guideBody.value.trim()
    ? t('community.editor.guideBodyRequired')
    : '',
)
const targetError = computed(() =>
  submitAttempted.value && !isEdit.value && !selectedTarget.value
    ? t('community.editor.guideTargetRequired')
    : '',
)

const canSaveDraft = computed(
  () =>
    Boolean(currentTarget.value) &&
    !locked.value &&
    savingStatus.value === null &&
    !deleting.value,
)
const canPublish = computed(
  () =>
    canSaveDraft.value &&
    Boolean(guideTitle.value.trim()) &&
    Boolean(guideBody.value.trim()),
)

const headerTitle = computed(() =>
  isEdit.value
    ? t('community.editor.guideEditTitle')
    : t('community.editor.guideCreateTitle'),
)
const backLink = computed(() =>
  isEdit.value
    ? { name: 'community-guide-detail', params: { id: editId.value } }
    : { name: 'community' },
)

useHead({ title: headerTitle })

function targetKindLabel(kind: CommunityTargetKind): string {
  return t(`community.targetKinds.${kind}`)
}

function targetKindIcon(kind: CommunityTargetKind): string {
  if (kind === 'item') return 'i-tabler-package'
  if (kind === 'mod') return 'i-tabler-sparkles'
  if (kind === 'resource') return 'i-tabler-packages'
  return 'i-tabler-book-2'
}

function describeLoadError(): { title: string; message: string } {
  const info = getCommunityErrorInfo(guideQuery.error.value)
  if (info.code === 'GUIDE_NOT_FOUND') {
    return {
      title: t('community.detail.notFoundTitle'),
      message: t('community.detail.notFoundDescription'),
    }
  }
  if (info.status === 403) {
    return {
      title: t('community.detail.noPermission'),
      message: t('community.detail.noPermission'),
    }
  }
  return {
    title: t('community.loadError'),
    message: communityErrorMessage(guideQuery.error.value, (key) => t(key)),
  }
}

async function submit(status: SaveStatus) {
  submitAttempted.value = true
  saveError.value = ''
  const targetValue = selectedTarget.value
  if (!isEdit.value && !targetValue) return
  if (!guideTitle.value.trim() || !guideBody.value.trim()) return
  if (savingStatus.value !== null) return
  savingStatus.value = status
  try {
    const payload = {
      title: guideTitle.value.trim(),
      body: guideBody.value.trim(),
      status,
    }
    let savedId: string
    if (isEdit.value) {
      const updated = await updateCommunityGuide(editId.value, payload, {
        lang: apiLang.value,
      })
      savedId = updated.id
    } else if (targetValue) {
      const created = await createCommunityGuide(
        {
          realm: realm.value,
          targetKind: targetValue.kind,
          targetId: targetValue.id,
          ...payload,
        },
        { lang: apiLang.value },
      )
      savedId = created.id
    } else {
      return
    }
    const toastKey = isEdit.value
      ? status === 'published'
        ? 'community.editor.toast.guideUpdated'
        : 'community.editor.toast.guideDraftSaved'
      : status === 'published'
        ? 'community.editor.toast.guidePublished'
        : 'community.editor.toast.guideDraftSaved'
    toast.add({ title: t(toastKey), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community-guide-detail', params: { id: savedId } })
  } catch (error) {
    saveError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    savingStatus.value = null
  }
}

async function removeGuide() {
  if (!isEdit.value || deleting.value || savingStatus.value !== null) return
  deleting.value = true
  saveError.value = ''
  try {
    await deleteCommunityGuide(editId.value)
    toast.add({ title: t('community.editor.toast.guideDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community' })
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

    <div v-if="sessionPending" class="space-y-4" data-testid="guide-editor-loading">
      <div class="h-28 animate-pulse rounded-2xl bg-elevated/60" />
      <div class="h-64 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="!user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid="guide-editor-guest"
    >
      <div class="flex items-start gap-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"
        >
          <UIcon name="i-tabler-lock" class="size-5" />
        </span>
        <div>
          <p class="font-medium text-highlighted">{{ t('community.guestTitle') }}</p>
          <p class="mt-0.5 text-sm text-muted">{{ t('community.guestDescription') }}</p>
        </div>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2">
        <UButton
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          size="sm"
          icon="i-tabler-login"
        >
          {{ t('community.login') }}
        </UButton>
        <UButton
          :to="{ name: 'register', query: { redirect: route.fullPath } }"
          size="sm"
          variant="outline"
          color="neutral"
        >
          {{ t('community.register') }}
        </UButton>
      </div>
    </div>

    <template v-else>
      <div v-if="isEdit && guideQuery.isPending.value" class="space-y-4">
        <div class="h-28 animate-pulse rounded-2xl bg-elevated/60" />
        <div class="h-64 animate-pulse rounded-2xl bg-elevated/60" />
      </div>

      <div
        v-else-if="isEdit && guideQuery.isError.value"
        class="rounded-2xl border border-error/40 bg-error/5 p-5"
        data-testid="guide-editor-load-error"
      >
        <p class="font-medium text-highlighted">{{ describeLoadError().title }}</p>
        <p class="mt-1 text-sm text-muted">{{ describeLoadError().message }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton
            v-if="guideQuery.error.value"
            size="sm"
            variant="outline"
            color="neutral"
            @click="guideQuery.refetch()"
          >
            {{ t('common.retry') }}
          </UButton>
          <UButton :to="{ name: 'community' }" size="sm" variant="outline" color="neutral">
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
          <h2 class="text-lg font-semibold text-highlighted">
            {{ t('community.editor.guideTargetLabel') }}
          </h2>
          <p class="mt-0.5 text-sm text-muted">
            {{ t('community.editor.guideTargetPlaceholder') }}
          </p>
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
              data-testid="guide-target-kind-all"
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
              :data-testid="`guide-target-kind-${kind}`"
              @click="targetKindFilter = kind"
            >
              {{ targetKindLabel(kind) }}
            </UButton>
          </div>
        </div>

        <p v-if="targetError" class="text-xs text-error" data-testid="guide-target-error">
          {{ targetError }}
        </p>

        <div
          v-if="targetSearchQuery.length === 0"
          class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
          data-testid="guide-target-hint"
        >
          {{ t('community.empty.targetSearch') }}
        </div>
        <div v-else-if="targetSearchQueryResult.isPending.value" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="n in 6" :key="n" class="h-20 animate-pulse rounded-xl bg-elevated/60" />
        </div>
        <div
          v-else-if="targetSearchQueryResult.isError.value"
          class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3"
        >
          <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
          <UButton
            size="xs"
            variant="outline"
            color="neutral"
            @click="targetSearchQueryResult.refetch()"
          >
            {{ t('common.retry') }}
          </UButton>
        </div>
        <p
          v-else-if="targetResults.length === 0"
          class="rounded-xl border border-dashed border-default p-4 text-sm text-muted"
          data-testid="guide-target-empty"
        >
          {{ t('community.empty.noTargetSearch') }}
        </p>
        <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="guide-target-results">
          <button
            v-for="(result, index) in targetResults"
            :key="`${result.kind}-${result.id}`"
            type="button"
            class="flex items-center gap-3 rounded-xl border border-default bg-default/60 p-3 text-left transition hover:border-primary/50"
            :data-testid="`guide-target-result-${index}`"
            @click="chooseTarget(result)"
          >
            <CatalogImage
              :src="result.imageUrl"
              :alt="result.name"
              class="size-12 shrink-0"
              :icon="targetKindIcon(result.kind)"
            />
            <div class="min-w-0">
              <p class="truncate font-medium text-highlighted">{{ result.name }}</p>
              <p class="truncate text-xs text-muted">
                {{ targetKindLabel(result.kind) }}
                <template v-if="result.categoryName"> · {{ result.categoryName }}</template>
              </p>
            </div>
          </button>
        </div>
      </section>

      <template v-else-if="currentTarget">
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-default bg-elevated/20 p-4"
          data-testid="guide-target-header"
        >
          <div class="flex min-w-0 items-center gap-3">
            <CatalogImage
              :src="currentTarget.imageUrl ?? null"
              :alt="currentTarget.name"
              class="size-14 shrink-0"
              :icon="targetKindIcon(currentTarget.kind)"
            />
            <div class="min-w-0">
              <p class="text-xs text-muted">
                {{ t('community.editor.guideTargetLabel') }} ·
                {{ targetKindLabel(currentTarget.kind) }}
                <template v-if="currentTarget.categoryName">
                  · {{ currentTarget.categoryName }}
                </template>
              </p>
              <h2 class="truncate text-lg font-semibold text-highlighted">
                {{ currentTarget.name }}
              </h2>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <UButton
              v-if="!isEdit"
              size="sm"
              variant="outline"
              color="neutral"
              icon="i-tabler-repeat"
              data-testid="guide-target-change"
              @click="clearTarget"
            >
              {{ t('community.editor.guideTargetChange') }}
            </UButton>
            <span v-else class="text-xs text-muted">
              {{ t('community.editor.guideTargetLockedNote') }}
            </span>
          </div>
        </div>

        <div
          v-if="locked"
          class="rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm text-warning"
          data-testid="guide-editor-hidden-notice"
        >
          {{ t('community.editor.hiddenNotice') }}
        </div>

        <div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section class="min-w-0 space-y-4 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5">
            <div>
              <label
                for="guide-title"
                class="mb-1 block text-sm font-medium text-highlighted"
              >
                {{ t('community.editor.guideTitleLabel') }}
              </label>
              <UInput
                id="guide-title"
                v-model="guideTitle"
                :placeholder="t('community.editor.guideTitlePlaceholder')"
                maxlength="100"
                class="w-full"
                :disabled="locked"
                autocomplete="off"
                data-testid="guide-title"
              />
              <div class="mt-1 flex items-start justify-between gap-2">
                <p
                  v-if="titleError"
                  class="text-xs text-error"
                  data-testid="guide-title-error"
                >
                  {{ titleError }}
                </p>
                <span class="ml-auto text-xs text-muted">
                  {{ t('community.editor.characters', { count: guideTitle.length, max: 100 }) }}
                </span>
              </div>
            </div>

            <div>
              <label
                for="guide-body"
                class="mb-1 block text-sm font-medium text-highlighted"
              >
                {{ t('community.editor.guideBodyLabel') }}
              </label>
              <textarea
                id="guide-body"
                v-model="guideBody"
                rows="16"
                maxlength="10000"
                :placeholder="t('community.editor.guideBodyPlaceholder')"
                :disabled="locked"
                class="w-full rounded-lg border border-default bg-default px-3 py-2 text-sm leading-relaxed text-highlighted outline-none transition placeholder:text-muted focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
                data-testid="guide-body"
              />
              <div class="mt-1 flex items-start justify-between gap-2">
                <p
                  v-if="bodyError"
                  class="text-xs text-error"
                  data-testid="guide-body-error"
                >
                  {{ bodyError }}
                </p>
                <span class="ml-auto text-xs text-muted">
                  {{ t('community.editor.characters', { count: guideBody.length, max: 10000 }) }}
                </span>
              </div>
            </div>
          </section>

          <aside class="min-w-0 space-y-4 xl:sticky xl:top-24 xl:self-start">
            <section class="space-y-3 rounded-2xl border border-default bg-elevated/20 p-4">
              <p v-if="saveError" class="text-xs text-error" data-testid="guide-save-error">
                {{ saveError }}
              </p>
              <p class="text-xs text-muted">
                {{
                  isEdit && isPublishedMode
                    ? t('community.editor.publishedNote')
                    : t('community.editor.draftNote')
                }}
              </p>
              <div class="flex flex-col gap-2">
                <template v-if="!isEdit || !isPublishedMode">
                  <UButton
                    :loading="savingStatus === 'published'"
                    :disabled="!canPublish"
                    icon="i-tabler-world"
                    data-testid="guide-publish"
                    @click="submit('published')"
                  >
                    {{
                      savingStatus === 'published'
                        ? t('community.editor.publishing')
                        : t('community.editor.publish')
                    }}
                  </UButton>
                  <UButton
                    variant="outline"
                    color="neutral"
                    :loading="savingStatus === 'draft'"
                    :disabled="!canSaveDraft"
                    icon="i-tabler-device-floppy"
                    data-testid="guide-save-draft"
                    @click="submit('draft')"
                  >
                    {{
                      savingStatus === 'draft'
                        ? t('community.editor.saving')
                        : t('community.editor.saveDraft')
                    }}
                  </UButton>
                </template>
                <template v-else>
                  <UButton
                    :loading="savingStatus === 'published'"
                    :disabled="!canPublish"
                    icon="i-tabler-device-floppy"
                    data-testid="guide-update"
                    @click="submit('published')"
                  >
                    {{
                      savingStatus === 'published'
                        ? t('community.editor.updating')
                        : t('community.editor.update')
                    }}
                  </UButton>
                  <UButton
                    variant="outline"
                    color="neutral"
                    :loading="savingStatus === 'draft'"
                    :disabled="!canSaveDraft"
                    icon="i-tabler-file-pencil"
                    data-testid="guide-revert-draft"
                    @click="submit('draft')"
                  >
                    {{
                      savingStatus === 'draft'
                        ? t('community.editor.saving')
                        : t('community.editor.revertDraft')
                    }}
                  </UButton>
                </template>
                <UButton
                  v-if="isEdit"
                  variant="outline"
                  color="error"
                  icon="i-tabler-trash"
                  :loading="deleting"
                  :disabled="savingStatus !== null || deleting"
                  data-testid="guide-delete"
                  @click="removeGuide"
                >
                  {{ t('community.detail.delete') }}
                </UButton>
              </div>
            </section>
          </aside>
        </div>
      </template>
    </template>
  </div>
</template>
