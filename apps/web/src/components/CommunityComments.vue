<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  createCommunityComment,
  deleteCommunityComment,
  fetchCommunityComments,
  updateCommunityComment,
  type CommunityCommentDto,
  type CommunityCommentTargetKind,
  type CommunityRealm,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CommunityReportForm from '@/components/CommunityReportForm.vue'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { communityErrorMessage, formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{
  targetKind: CommunityCommentTargetKind
  targetId: string
  realm?: CommunityRealm
}>()

const { t, locale } = useI18n()
const toast = useToast()
const route = useRoute()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => props.realm ?? preferences.realm)

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const page = ref(1)
const newBody = ref('')
const createError = ref('')
const creating = ref(false)
const editingId = ref<string | null>(null)
const editingBody = ref('')
const editError = ref('')
const savingEdit = ref(false)
const deletingId = ref<string | null>(null)
const actionError = ref('')

function invalidateComments() {
  return queryClient.invalidateQueries({
    queryKey: ['community', 'comments', realm.value, apiLang.value, props.targetKind, props.targetId],
  })
}

const {
  data: commentsData,
  isPending,
  isError,
  refetch,
} = useQuery({
  queryKey: computed(() =>
    communityKeys.comments(
      realm.value,
      apiLang.value,
      props.targetKind,
      props.targetId,
      page.value,
    ),
  ),
  queryFn: () =>
    fetchCommunityComments({
      realm: realm.value,
      lang: apiLang.value,
      targetKind: props.targetKind,
      targetId: props.targetId,
      page: page.value,
    }),
  enabled: computed(() => Boolean(user.value)),
  placeholderData: keepPreviousData,
  retry: 1,
})

const comments = computed<CommunityCommentDto[]>(() => commentsData.value?.items ?? [])

watch(
  () => commentsData.value,
  (value) => {
    if (value && page.value > value.totalPages) {
      page.value = value.totalPages
    }
  },
)

watch(
  () => [props.targetKind, props.targetId],
  () => {
    page.value = 1
    newBody.value = ''
    createError.value = ''
    editingId.value = null
    editingBody.value = ''
    editError.value = ''
    actionError.value = ''
  },
)

function startEdit(comment: CommunityCommentDto) {
  editingId.value = comment.id
  editingBody.value = comment.body
  editError.value = ''
  actionError.value = ''
}

function cancelEdit() {
  editingId.value = null
  editingBody.value = ''
  editError.value = ''
}

async function submitNew() {
  if (creating.value || !user.value) return
  const body = newBody.value.trim()
  if (!body) {
    createError.value = t('community.comments.emptyBody')
    return
  }
  creating.value = true
  createError.value = ''
  try {
    await createCommunityComment(
      {
        realm: realm.value,
        targetKind: props.targetKind,
        targetId: props.targetId,
        body,
      },
      { lang: apiLang.value },
    )
    newBody.value = ''
    toast.add({ title: t('community.comments.created'), color: 'success' })
    if (page.value !== 1) page.value = 1
    await invalidateComments()
  } catch (error) {
    createError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    creating.value = false
  }
}

async function saveEdit(id: string) {
  if (savingEdit.value) return
  const body = editingBody.value.trim()
  if (!body) {
    editError.value = t('community.comments.emptyBody')
    return
  }
  savingEdit.value = true
  editError.value = ''
  try {
    await updateCommunityComment(id, body)
    toast.add({ title: t('community.comments.updated'), color: 'success' })
    cancelEdit()
    await invalidateComments()
  } catch (error) {
    editError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    savingEdit.value = false
  }
}

async function remove(comment: CommunityCommentDto) {
  if (deletingId.value) return
  deletingId.value = comment.id
  actionError.value = ''
  try {
    await deleteCommunityComment(comment.id)
    toast.add({ title: t('community.comments.deleted'), color: 'success' })
    if (editingId.value === comment.id) cancelEdit()
    await invalidateComments()
  } catch (error) {
    actionError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    deletingId.value = null
  }
}
</script>

<template>
  <section
    class="rounded-2xl border border-default bg-elevated/30 p-4 sm:p-5"
    data-testid="community-comments"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="flex items-center gap-2 text-base font-semibold text-highlighted">
        <UIcon name="i-lucide-message-square" class="size-4 text-primary" />
        {{ t('community.comments.title') }}
      </h3>
      <span v-if="commentsData" class="text-xs text-muted" data-testid="comments-count">
        {{ t('community.comments.count', { count: commentsData.total }) }}
      </span>
    </div>

    <div v-if="sessionPending" class="mt-4 h-16 animate-pulse rounded-xl bg-elevated/60" />
    <div
      v-else-if="!user"
      class="mt-4 flex flex-col gap-3 rounded-xl border border-info/30 bg-info/5 p-4 sm:flex-row sm:items-center sm:justify-between"
      data-testid="comments-login"
    >
      <p class="text-sm text-muted">{{ t('community.comments.loginTitle') }}</p>
      <UButton
        :to="{ name: 'login', query: { redirect: route.fullPath } }"
        size="sm"
        icon="i-lucide-log-in"
        class="shrink-0"
        data-testid="comments-login-link"
      >
        {{ t('community.comments.loginAction') }}
      </UButton>
    </div>

    <template v-else>
      <form class="mt-4 space-y-2" data-testid="comment-form" @submit.prevent="submitNew">
        <textarea
          v-model="newBody"
          rows="3"
          maxlength="1000"
          class="w-full rounded-xl border border-default bg-default px-3 py-2 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
          :placeholder="t('community.comments.placeholder')"
          data-testid="comment-input"
        />
        <p v-if="createError" class="text-xs text-error" data-testid="comment-error">
          {{ createError }}
        </p>
        <div class="flex justify-end">
          <UButton
            type="submit"
            size="sm"
            icon="i-lucide-send"
            :loading="creating"
            data-testid="comment-submit"
          >
            {{ t('community.comments.submit') }}
          </UButton>
        </div>
      </form>

      <p
        v-if="actionError"
        class="mt-3 text-xs text-error"
        data-testid="comments-action-error"
      >
        {{ actionError }}
      </p>

      <div v-if="isPending" class="mt-4 space-y-3" data-testid="comments-loading">
        <div v-for="n in 2" :key="n" class="h-16 animate-pulse rounded-xl bg-elevated/60" />
      </div>
      <div
        v-else-if="isError"
        class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3"
        data-testid="comments-load-error"
      >
        <span class="text-sm text-muted">{{ t('community.comments.loadError') }}</span>
        <UButton size="xs" variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
      <p
        v-else-if="comments.length === 0"
        class="mt-4 rounded-xl border border-dashed border-default p-4 text-sm text-muted"
        data-testid="comments-empty"
      >
        {{ t('community.comments.empty') }}
      </p>
      <ul v-else class="mt-4 space-y-3" data-testid="comments-list">
        <li
          v-for="comment in comments"
          :key="comment.id"
          class="rounded-xl border border-default bg-default/60 p-3"
          :data-testid="`comment-item-${comment.id}`"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 text-sm">
              <span class="font-medium text-highlighted">{{ comment.author.name }}</span>
              <span class="text-xs text-muted">
                {{ formatCommunityDate(comment.createdAt, locale) }}
              </span>
              <span
                v-if="comment.updatedAt !== comment.createdAt"
                class="text-xs text-muted"
              >
                ({{ t('community.comments.edited') }})
              </span>
            </div>
            <div v-if="editingId !== comment.id" class="flex flex-wrap items-center gap-1">
              <template v-if="comment.isOwn">
                <UButton
                  size="xs"
                  variant="ghost"
                  color="neutral"
                  icon="i-lucide-pencil"
                  :data-testid="`comment-edit-${comment.id}`"
                  @click="startEdit(comment)"
                >
                  {{ t('community.comments.edit') }}
                </UButton>
                <UButton
                  size="xs"
                  variant="ghost"
                  color="error"
                  icon="i-lucide-trash-2"
                  :loading="deletingId === comment.id"
                  :data-testid="`comment-delete-${comment.id}`"
                  @click="remove(comment)"
                >
                  {{ t('community.comments.delete') }}
                </UButton>
              </template>
              <CommunityReportForm
                v-else
                target-type="comment"
                :target-id="comment.id"
                :realm="realm"
                :test-id-prefix="`comment-report-${comment.id}`"
              />
            </div>
          </div>

          <template v-if="editingId === comment.id">
            <textarea
              v-model="editingBody"
              rows="3"
              maxlength="1000"
              class="mt-2 w-full rounded-lg border border-default bg-elevated px-3 py-2 text-sm text-highlighted outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              :data-testid="`comment-edit-input-${comment.id}`"
            />
            <p v-if="editError" class="mt-1 text-xs text-error">{{ editError }}</p>
            <div class="mt-2 flex gap-2">
              <UButton
                size="xs"
                :loading="savingEdit"
                :data-testid="`comment-save-${comment.id}`"
                @click="saveEdit(comment.id)"
              >
                {{ t('community.comments.save') }}
              </UButton>
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                :data-testid="`comment-cancel-${comment.id}`"
                @click="cancelEdit"
              >
                {{ t('community.comments.cancel') }}
              </UButton>
            </div>
          </template>
          <p v-else class="mt-2 whitespace-pre-line break-words text-sm text-toned">
            {{ comment.body }}
          </p>
        </li>
      </ul>

      <DatabasePagination
        v-if="commentsData"
        class="mt-4"
        :page="commentsData.page"
        :total-pages="commentsData.totalPages"
        @update:page="page = $event"
      />
    </template>
  </section>
</template>
