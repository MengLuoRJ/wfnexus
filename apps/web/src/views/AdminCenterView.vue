<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import { fetchMe } from '@/api/me'
import AdminAnalyticsPanel from '@/components/admin/AdminAnalyticsPanel.vue'
import AdminAuditPanel from '@/components/admin/AdminAuditPanel.vue'
import AdminCommunityModerationPanel from '@/components/admin/AdminCommunityModerationPanel.vue'
import AdminMessagesPanel from '@/components/admin/AdminMessagesPanel.vue'
import AdminModerationPanel from '@/components/admin/AdminModerationPanel.vue'
import AdminTicketsPanel from '@/components/admin/AdminTicketsPanel.vue'
import AdminWikiPanel from '@/components/admin/AdminWikiPanel.vue'

type AdminTab =
  | 'realtime'
  | 'users'
  | 'audit'
  | 'messages'
  | 'moderation'
  | 'reviews'
  | 'guides'
  | 'builds'
  | 'tickets'
  | 'wiki'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

useHead({ title: computed(() => t('meta.adminCenterTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const sessionUser = computed(() => session.value?.user ?? null)
const { data: me, isPending: mePending } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
  enabled: computed(() => Boolean(sessionUser.value)),
})
const isAdmin = computed(() => me.value?.user.role === 'admin')

const tabs = computed<Array<{ key: AdminTab; label: string; icon: string }>>(() => [
  { key: 'realtime', label: t('adminCenter.tabs.realtime'), icon: 'i-tabler-activity' },
  { key: 'users', label: t('adminCenter.tabs.users'), icon: 'i-tabler-users' },
  { key: 'audit', label: t('adminCenter.tabs.audit'), icon: 'i-tabler-script' },
  { key: 'messages', label: t('adminCenter.tabs.messages'), icon: 'i-tabler-send' },
  { key: 'moderation', label: t('adminCenter.tabs.moderation'), icon: 'i-tabler-shield-exclamation' },
  { key: 'reviews', label: t('adminCenter.tabs.reviews'), icon: 'i-tabler-message-2' },
  { key: 'guides', label: t('adminCenter.tabs.guides'), icon: 'i-tabler-book-2' },
  { key: 'builds', label: t('adminCenter.tabs.builds'), icon: 'i-tabler-adjustments' },
  { key: 'wiki', label: t('adminCenter.tabs.wiki'), icon: 'i-tabler-book-2' },
  { key: 'tickets', label: t('adminCenter.tabs.tickets'), icon: 'i-tabler-lifebuoy' },
])

const activeTab = computed<AdminTab>(() => {
  const value = route.query.tab
  if (
    value === 'users' ||
    value === 'audit' ||
    value === 'messages' ||
    value === 'moderation' ||
    value === 'reviews' ||
    value === 'guides' ||
    value === 'builds' ||
    value === 'tickets' ||
    value === 'wiki'
  ) {
    return value
  }
  return 'realtime'
})

async function selectTab(tab: AdminTab) {
  if (activeTab.value === tab) return
  await router.replace({ name: 'admin-center', query: tab === 'realtime' ? {} : { tab } })
}
</script>

<template>
  <div class="mx-auto w-full max-w-7xl space-y-5" data-testid="admin-center-page">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <span
          class="flex size-12 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <UIcon name="i-tabler-shield-check" class="size-6" />
        </span>
        <div>
          <h1 class="text-xl font-bold tracking-tight text-highlighted">
            {{ t('adminCenter.title') }}
          </h1>
          <p class="mt-0.5 text-sm text-muted">{{ t('adminCenter.subtitle') }}</p>
        </div>
      </div>
      <UButton :to="{ name: 'home' }" variant="outline" color="neutral" size="sm" icon="i-tabler-arrow-left">
        {{ t('adminCenter.backToSite') }}
      </UButton>
    </div>

    <UCard v-if="mePending && !me">
      <p class="text-sm text-muted">{{ t('common.loading') }}</p>
    </UCard>

    <UCard v-else-if="!isAdmin" data-testid="admin-forbidden">
      <div class="space-y-4 text-center">
        <UIcon name="i-tabler-lock" class="mx-auto size-10 text-muted" />
        <div>
          <h2 class="font-semibold text-highlighted">{{ t('adminCenter.forbiddenTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('adminCenter.forbiddenDescription') }}</p>
        </div>
        <UButton :to="{ name: 'account' }" variant="outline" color="neutral">
          {{ t('adminCenter.backToAccount') }}
        </UButton>
      </div>
    </UCard>

    <div v-else class="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside class="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <nav
          class="flex gap-1.5 overflow-x-auto rounded-xl border border-default bg-elevated/20 p-2 lg:flex-col lg:overflow-visible"
          :aria-label="t('adminCenter.tabsLabel')"
          data-testid="admin-center-nav"
        >
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors"
            :class="
              activeTab === tab.key
                ? 'bg-primary/10 text-primary'
                : 'text-toned hover:bg-elevated/80 hover:text-highlighted'
            "
            :aria-current="activeTab === tab.key ? 'page' : undefined"
            :data-testid="`admin-tab-${tab.key}`"
            @click="selectTab(tab.key)"
          >
            <UIcon :name="tab.icon" class="size-4 shrink-0" />
            <span>{{ tab.label }}</span>
          </button>
        </nav>
      </aside>

      <section class="min-w-0 space-y-5">
        <AdminAnalyticsPanel v-if="activeTab === 'realtime'" mode="realtime" />
        <AdminAnalyticsPanel v-else-if="activeTab === 'users'" mode="users" />
        <AdminAuditPanel v-else-if="activeTab === 'audit'" />
        <AdminMessagesPanel v-else-if="activeTab === 'messages'" />
        <AdminModerationPanel v-else-if="activeTab === 'moderation'" />
        <AdminCommunityModerationPanel v-else-if="activeTab === 'reviews'" mode="reviews" />
        <AdminCommunityModerationPanel v-else-if="activeTab === 'guides'" mode="guides" />
        <AdminCommunityModerationPanel v-else-if="activeTab === 'builds'" mode="builds" />
        <AdminWikiPanel v-else-if="activeTab === 'wiki'" />
        <AdminTicketsPanel v-else />
      </section>
    </div>
  </div>
</template>
