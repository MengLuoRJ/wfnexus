<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { fetchAdminMessages, sendAdminMessage } from '@/api/admin'
import DatabasePagination from '@/components/DatabasePagination.vue'
import { resolveMessageLink } from '@/lib/messageLink'

const { t, locale } = useI18n()
const toast = useToast()
const queryClient = useQueryClient()
const page = ref(1)
const sending = ref(false)
const form = reactive({
  kind: 'announcement',
  target: 'all' as 'all' | 'email',
  email: '',
  title: '',
  body: '',
  link: '',
})

const kindOptions = computed(() => [
  { value: 'system', label: t('settings.messages.kinds.system') },
  { value: 'announcement', label: t('settings.messages.kinds.announcement') },
  { value: 'security', label: t('settings.messages.kinds.security') },
  { value: 'community', label: t('settings.messages.kinds.community') },
  { value: 'order', label: t('settings.messages.kinds.order') },
])

const targetOptions = computed(() => [
  { value: 'all', label: t('adminCenter.messages.targetAll') },
  { value: 'email', label: t('adminCenter.messages.targetEmail') },
])

const sentQuery = useQuery({
  queryKey: computed(() => ['admin-messages', page.value]),
  queryFn: () => fetchAdminMessages(page.value),
  retry: 1,
})
const sent = computed(() => sentQuery.data.value ?? null)

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

function internalLink(raw: string | null | undefined): string | null {
  const target = resolveMessageLink(raw)
  return target?.kind === 'internal' ? target.href : null
}

function externalLink(raw: string | null | undefined): string | null {
  const target = resolveMessageLink(raw)
  return target?.kind === 'external' ? target.href : null
}

async function submit() {
  if (sending.value) return
  sending.value = true
  try {
    const result = await sendAdminMessage({
      kind: form.kind,
      title: form.title,
      body: form.body,
      link: form.link || undefined,
      target: form.target,
      email: form.target === 'email' ? form.email : undefined,
    })
    toast.add({
      title: t('adminCenter.messages.sentToast', { count: result.recipientCount }),
      color: 'success',
      icon: 'i-tabler-circle-check',
    })
    form.title = ''
    form.body = ''
    form.link = ''
    page.value = 1
    await queryClient.invalidateQueries({ queryKey: ['admin-messages'] })
  } catch (error) {
    const code = (error as { response?: { data?: { error?: { code?: string } } } })?.response?.data
      ?.error?.code
    toast.add({
      title:
        code === 'RECIPIENT_NOT_FOUND'
          ? t('adminCenter.messages.errors.recipientNotFound')
          : code === 'INVALID_RECIPIENT'
            ? t('adminCenter.messages.errors.invalidRecipient')
            : t('adminCenter.messages.errors.failed'),
      color: 'error',
      icon: 'i-tabler-alert-circle',
    })
  } finally {
    sending.value = false
  }
}

function goPage(next: number) {
  if (next < 1 || (sent.value && next > sent.value.totalPages)) return
  page.value = next
}
</script>

<template>
  <div class="space-y-5" data-testid="admin-messages-panel">
    <div>
      <h2 class="text-lg font-semibold text-highlighted">{{ t('adminCenter.messages.title') }}</h2>
      <p class="mt-1 text-sm text-muted">{{ t('adminCenter.messages.description') }}</p>
    </div>

    <UCard>
      <template #header>
        <h3 class="font-semibold text-highlighted">{{ t('adminCenter.messages.composeTitle') }}</h3>
        <p class="mt-1 text-xs text-muted">{{ t('adminCenter.messages.composeDescription') }}</p>
      </template>

      <form class="space-y-4" novalidate @submit.prevent="submit">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('adminCenter.messages.kindLabel')">
            <USelect
              v-model="form.kind"
              :items="kindOptions"
              value-key="value"
              label-key="label"
              class="w-full"
              data-testid="admin-message-kind"
            />
          </UFormField>
          <UFormField :label="t('adminCenter.messages.targetLabel')">
            <USelect
              v-model="form.target"
              :items="targetOptions"
              value-key="value"
              label-key="label"
              class="w-full"
              data-testid="admin-message-target"
            />
          </UFormField>
        </div>

        <UFormField v-if="form.target === 'email'" :label="t('adminCenter.messages.emailLabel')">
          <UInput
            v-model="form.email"
            type="email"
            class="w-full"
            placeholder="user@example.com"
            data-testid="admin-message-email"
          />
        </UFormField>

        <UFormField :label="t('adminCenter.messages.titleLabel')">
          <UInput
            v-model="form.title"
            maxlength="120"
            class="w-full"
            :placeholder="t('adminCenter.messages.titlePlaceholder')"
            data-testid="admin-message-title"
          />
        </UFormField>
        <UFormField :label="t('adminCenter.messages.bodyLabel')">
          <UTextarea
            v-model="form.body"
            :rows="5"
            maxlength="4000"
            class="w-full"
            :placeholder="t('adminCenter.messages.bodyPlaceholder')"
            data-testid="admin-message-body"
          />
        </UFormField>
        <UFormField :label="t('adminCenter.messages.linkLabel')">
          <UInput
            v-model="form.link"
            class="w-full"
            :placeholder="t('adminCenter.messages.linkPlaceholder')"
            data-testid="admin-message-link"
          />
        </UFormField>
        <div class="flex justify-end">
          <UButton
            type="submit"
            icon="i-tabler-send"
            :loading="sending"
            :disabled="sending"
            data-testid="admin-message-send"
          >
            {{ sending ? t('adminCenter.messages.sending') : t('adminCenter.messages.send') }}
          </UButton>
        </div>
      </form>
    </UCard>

    <UCard>
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-sm font-semibold text-highlighted">{{ t('adminCenter.messages.recentTitle') }}</h3>
        <span v-if="sent" class="text-xs text-muted">
          {{ t('adminCenter.common.total', { total: sent.total }) }}
        </span>
      </div>
      <p v-if="sentQuery.isPending.value" class="mt-4 text-sm text-muted">{{ t('common.loading') }}</p>
      <p v-else-if="sentQuery.isError.value" class="mt-4 text-sm text-error">
        {{ t('adminCenter.common.loadFailed') }}
      </p>
      <p v-else-if="!sent || sent.items.length === 0" class="mt-4 text-sm text-muted">
        {{ t('adminCenter.messages.empty') }}
      </p>
      <template v-else>
        <div class="mt-3 overflow-x-auto">
          <table class="w-full min-w-[880px] text-sm" data-testid="admin-sent-messages-table">
            <thead>
              <tr class="border-b border-default text-left text-xs text-muted">
                <th class="py-2 pr-3 font-medium">{{ t('adminCenter.messages.columns.title') }}</th>
                <th class="py-2 pr-3 font-medium whitespace-nowrap">{{ t('adminCenter.messages.columns.kind') }}</th>
                <th class="py-2 pr-3 font-medium">{{ t('adminCenter.messages.columns.content') }}</th>
                <th class="py-2 pr-3 text-right font-medium whitespace-nowrap">{{ t('adminCenter.messages.columns.recipients') }}</th>
                <th class="py-2 pr-3 text-right font-medium whitespace-nowrap">{{ t('adminCenter.messages.columns.reads') }}</th>
                <th class="py-2 font-medium whitespace-nowrap">{{ t('adminCenter.messages.columns.sentAt') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in sent.items"
                :key="item.id"
                class="border-b border-default/60 align-top last:border-0"
                data-testid="admin-sent-message"
              >
                <td class="max-w-[240px] py-2.5 pr-3">
                  <p class="font-medium break-words text-highlighted">{{ item.title }}</p>
                  <RouterLink
                    v-if="internalLink(item.link)"
                    :to="internalLink(item.link) ?? ''"
                    class="mt-0.5 inline-block text-xs break-all text-primary hover:underline"
                  >
                    {{ item.link }}
                  </RouterLink>
                  <a
                    v-else-if="externalLink(item.link)"
                    :href="externalLink(item.link) ?? undefined"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="mt-0.5 inline-block text-xs break-all text-primary hover:underline"
                  >
                    {{ item.link }}
                  </a>
                  <span
                    v-else-if="item.link"
                    class="mt-0.5 inline-block text-xs break-all text-muted"
                  >
                    {{ item.link }}
                  </span>
                </td>
                <td class="py-2.5 pr-3 whitespace-nowrap">
                  <UBadge color="neutral" variant="soft" size="sm">
                    {{ t(`settings.messages.kinds.${item.kind}`) }}
                  </UBadge>
                </td>
                <td class="max-w-[360px] py-2.5 pr-3">
                  <p class="line-clamp-3 text-xs break-words text-toned">{{ item.body }}</p>
                </td>
                <td class="py-2.5 pr-3 text-right text-xs whitespace-nowrap text-toned tabular-nums">
                  {{ item.recipientCount }}
                </td>
                <td class="py-2.5 pr-3 text-right text-xs whitespace-nowrap text-toned tabular-nums">
                  {{ item.readCount }}
                </td>
                <td class="py-2.5 text-xs whitespace-nowrap text-muted">
                  {{ formatDate(item.createdAt) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <DatabasePagination
          v-if="sent"
          class="mt-3"
          :page="sent.page"
          :total-pages="sent.totalPages"
          @update:page="goPage"
        />
      </template>
    </UCard>
  </div>
</template>
