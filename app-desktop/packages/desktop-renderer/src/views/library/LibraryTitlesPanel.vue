<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import { fetchLibraryTitleDetail, fetchLibraryTitles } from '@/api/library'
import { getApiErrorMessage } from '@/api/http'
import { splitTitleTemplate } from '@/lib/library'
import { usePreferencesStore } from '@/stores/preferences'
import { useLibraryCollection } from '@/composables/useLibraryCollection'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import { useLibraryDetailBack } from '@/composables/useLibraryDetailBack'

const { t } = useI18n()
const toast = useToast()
const preferences = usePreferencesStore()
const collection = useLibraryCollection()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const q = ref('')
const appliedQ = ref('')
const tag = ref('__all__')
const affix = ref('__all__')
const page = ref(1)
const route = useRoute()
const selectedId = ref<string | null>(
  typeof route.query.entry === 'string' ? route.query.entry : null,
)
const closeDetail = useLibraryDetailBack(() => {
  selectedId.value = null
})
let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
    page.value = 1
  }, 300)
})
watch([tag, affix], () => {
  page.value = 1
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'library-titles',
    preferences.realm,
    lang.value,
    appliedQ.value,
    tag.value,
    affix.value,
    page.value,
  ]),
  queryFn: () =>
    fetchLibraryTitles(lang.value, {
      q: appliedQ.value || undefined,
      tag: tag.value === '__all__' ? undefined : tag.value,
      affix: affix.value === '__all__' ? undefined : affix.value,
      page: page.value,
    }),
})
const detailQuery = useQuery({
  queryKey: computed(() => [
    'library-title-detail',
    preferences.realm,
    lang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchLibraryTitleDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const title = computed(() => detailQuery.data.value?.title ?? null)
const tagOptions = computed(() => [
  { value: '__all__', label: t('library.tagAll') },
  ...(listQuery.data.value?.facets.tags ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])
const affixOptions = computed(() => [
  { value: '__all__', label: t('library.affixAll') },
  ...(listQuery.data.value?.facets.affixes ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])

function templateOf(entry: { titleTemplate: string; titleTemplateEn: string }): string {
  return lang.value === 'en' ? entry.titleTemplateEn : entry.titleTemplate
}

function formatPrice(amount: number | null, amountText: string): string {
  if (amount !== null && Number.isFinite(amount)) {
    try {
      return new Intl.NumberFormat(preferences.locale).format(amount)
    } catch {
      return String(amount)
    }
  }
  return amountText
}

function openWiki(url: string) {
  void window.wfnexus?.app.openExternal(url)
}

async function toggleOwned() {
  if (!title.value) return
  try {
    const done = await collection.toggle(
      'title',
      title.value.id,
      !collection.isOwned('title', title.value.id),
    )
    if (done) toast.add({ color: 'success', title: t('library.collectionSaved') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <template v-if="selectedId">
      <LibraryDetailShell @back="closeDetail">
        <UCard>
          <LoadingBlock v-if="detailQuery.isPending.value" :label="t('common.loading')" />
          <ErrorBlock
            v-else-if="detailQuery.isError.value"
            :message="(detailQuery.error.value as Error)?.message"
            @retry="detailQuery.refetch()" />
          <div v-else-if="title" class="space-y-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-xl font-semibold text-highlighted">
                    {{ title.name }}
                  </h2>
                  <UBadge color="primary" variant="soft" size="sm">
                    {{ title.affixName }}
                  </UBadge>
                  <UBadge
                    v-if="collection.isOwned('title', title.id)"
                    color="primary"
                    variant="solid"
                    size="sm">
                    {{ t('library.owned') }}
                  </UBadge>
                </div>
                <p class="text-sm text-muted">{{ title.nameEn }}</p>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge
                    v-for="item in title.tags"
                    :key="item.key"
                    color="neutral"
                    variant="soft"
                    size="sm">
                    {{ item.name }}
                  </UBadge>
                  <UBadge
                    v-if="title.excludedFromCodex"
                    color="neutral"
                    variant="outline"
                    size="sm">
                    {{ t('library.titleDetail.excludedBadge') }}
                  </UBadge>
                </div>
              </div>
              <UButton
                size="sm"
                :color="collection.isOwned('title', title.id) ? 'success' : 'neutral'"
                variant="soft"
                icon="i-tabler-star"
                :disabled="!collection.session.signedIn"
                @click="toggleOwned">
                {{
                  collection.isOwned('title', title.id)
                    ? t('library.markNotOwned')
                    : t('library.markOwned')
                }}
              </UButton>
            </div>
            <p v-if="!collection.session.signedIn" class="text-xs text-muted">
              {{ t('library.collectionGuestHint') }}
            </p>

            <div class="rounded-2xl border border-default bg-elevated/20 p-5">
              <p class="text-xs font-medium uppercase tracking-wide text-muted">
                {{ t('library.titleDetail.previewLabel') }}
              </p>
              <p class="mt-3 text-2xl font-semibold leading-snug text-highlighted">
                <template
                  v-for="(part, index) in [splitTitleTemplate(templateOf(title))]"
                  :key="index">
                  <span>{{ part.before }}</span>
                  <span
                    v-if="part.placeholder"
                    class="mx-1 rounded-md bg-primary/10 px-1.5 text-primary">
                    {{ t('library.titleDetail.playerPlaceholder') }}
                  </span>
                  <span>{{ part.after }}</span>
                </template>
              </p>
              <dl class="mt-4 space-y-1.5 text-sm">
                <div class="flex flex-wrap items-baseline gap-2">
                  <dt class="w-28 shrink-0 text-xs text-muted">
                    {{ t('library.titleDetail.chineseTemplate') }}
                  </dt>
                  <dd class="min-w-0 text-toned">
                    <template v-if="title.titleTemplateZh">{{ title.titleTemplateZh }}</template>
                    <span v-else class="text-muted">
                      {{ t('library.titleDetail.noChineseTemplate') }}
                    </span>
                  </dd>
                </div>
                <div class="flex flex-wrap items-baseline gap-2">
                  <dt class="w-28 shrink-0 text-xs text-muted">
                    {{ t('library.titleDetail.englishTemplate') }}
                  </dt>
                  <dd class="min-w-0 font-medium text-toned">{{ title.titleTemplateEn }}</dd>
                </div>
              </dl>
            </div>

            <div class="grid gap-4 md:grid-cols-2">
              <section class="rounded-xl border border-default/70 p-4">
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ t('library.titleDetail.requirementsTitle') }}
                </h3>
                <p
                  v-if="title.requirements || title.requirementsEn"
                  class="mt-2 text-sm leading-6 text-toned">
                  {{
                    lang === 'en'
                      ? title.requirementsEn || title.requirements
                      : title.requirements || title.requirementsEn
                  }}
                </p>
                <p v-else class="mt-2 text-sm text-muted">
                  {{ t('library.titleDetail.requirementsEmpty') }}
                </p>
                <p
                  v-if="
                    title.requirementsEn &&
                    title.requirements &&
                    title.requirements !== title.requirementsEn &&
                    !title.requirementsAuto
                  "
                  class="mt-2 text-xs leading-5 text-muted">
                  {{ t('library.titleDetail.requirementsOriginal') }}：{{ title.requirementsEn }}
                </p>
                <p
                  v-if="
                    title.requirements &&
                    title.requirements === title.requirementsEn &&
                    lang !== 'en'
                  "
                  class="mt-2 text-xs text-muted">
                  {{ t('library.titleDetail.requirementsNote') }}
                </p>
              </section>

              <section class="rounded-xl border border-default/70 p-4">
                <h3 class="text-sm font-semibold text-highlighted">
                  {{ t('library.titleDetail.priceTitle') }}
                </h3>
                <p v-if="title.price.length === 0" class="mt-2 text-sm text-muted">
                  {{ t('library.titleDetail.priceEmpty') }}
                </p>
                <ul v-else class="mt-2 space-y-1.5 text-sm text-toned">
                  <li
                    v-for="(price, index) in title.price"
                    :key="`${price.currency}-${index}`"
                    class="flex items-center justify-between gap-2">
                    <span class="flex min-w-0 items-center gap-2">
                      <img
                        v-if="price.iconUrl"
                        :src="price.iconUrl"
                        :alt="price.currencyName"
                        class="size-6 shrink-0 rounded-md object-contain" />
                      <UIcon v-else name="i-tabler-coin" class="size-4 shrink-0 text-muted" />
                      <span class="tabular-nums">
                        {{ formatPrice(price.amount, price.amountText) }}
                      </span>
                    </span>
                    <span class="truncate text-right text-muted">{{ price.currencyName }}</span>
                  </li>
                </ul>
              </section>
            </div>

            <div class="flex flex-wrap items-center gap-3 border-t border-default/60 pt-4 text-sm">
              <span class="text-xs text-muted">{{ t('library.titleDetail.sourceLabel') }}</span>
              <span class="text-toned">{{ title.uniqueName }}</span>
              <UButton
                v-if="title.wikiaUrl"
                variant="outline"
                color="neutral"
                size="xs"
                trailing-icon="i-tabler-external-link"
                @click="openWiki(title.wikiaUrl!)">
                {{ t('library.titleDetail.wikiaLink') }}
              </UButton>
            </div>
          </div>
        </UCard>
      </LibraryDetailShell>
    </template>

    <template v-else>
      <div class="mb-2 flex shrink-0 flex-wrap items-center gap-2">
        <UInput
          v-model="q"
          icon="i-tabler-search"
          size="sm"
          class="w-56"
          :placeholder="t('library.searchTitles')" />
        <USelect v-model="tag" :items="tagOptions" size="sm" class="w-36" />
        <USelect v-model="affix" :items="affixOptions" size="sm" class="w-32" />
        <span class="ml-auto text-[11px] text-muted">
          {{ t('common.total', { total: listQuery.data.value?.total ?? 0 }) }}
        </span>
      </div>
      <LoadingBlock v-if="listQuery.isPending.value" :label="t('common.loading')" />
      <ErrorBlock
        v-else-if="listQuery.isError.value"
        :message="(listQuery.error.value as Error)?.message"
        @retry="listQuery.refetch()" />
      <EmptyState
        v-else-if="!listQuery.data.value?.items.length"
        icon="i-tabler-id-badge-2"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <button
            v-for="entry in listQuery.data.value.items"
            :key="entry.id"
            type="button"
            class="group flex flex-col rounded-2xl border border-default bg-elevated/25 p-4 text-left transition-colors hover:border-primary/50 hover:bg-elevated/60"
            @click="selectedId = entry.id">
            <span class="flex items-center gap-2">
              <UBadge color="primary" variant="soft" size="sm">{{ entry.affixName }}</UBadge>
              <span class="truncate text-sm font-medium text-highlighted group-hover:text-primary">
                {{ lang === 'en' ? entry.nameEn : entry.name }}
              </span>
            </span>
            <span class="mt-3 block min-h-8 text-lg font-semibold leading-snug text-highlighted">
              <template
                v-for="(part, index) in [splitTitleTemplate(templateOf(entry))]"
                :key="index">
                <span>{{ part.before }}</span>
                <span
                  v-if="part.placeholder"
                  class="mx-0.5 rounded bg-primary/10 px-1 text-primary">
                  {{ t('library.titleDetail.playerPlaceholder') }}
                </span>
                <span>{{ part.after }}</span>
              </template>
            </span>
            <span v-if="entry.tags.length" class="mt-3 flex flex-wrap items-center gap-1">
              <UBadge
                v-for="item in entry.tags.slice(0, 2)"
                :key="item.key"
                color="neutral"
                variant="soft"
                size="sm">
                {{ item.name }}
              </UBadge>
              <span v-if="entry.tags.length > 2" class="text-xs text-muted">
                +{{ entry.tags.length - 2 }}
              </span>
            </span>
            <span class="mt-3 flex items-center justify-between gap-2">
              <UBadge v-if="entry.priceCount > 0" color="neutral" variant="outline" size="sm">
                {{ t('library.titleDetail.hasPrice', { count: entry.priceCount }) }}
              </UBadge>
              <span v-else />
              <UBadge
                v-if="collection.isOwned('title', entry.id)"
                color="success"
                variant="soft"
                size="sm">
                {{ t('library.owned') }}
              </UBadge>
            </span>
          </button>
        </div>
        <PaginationBar
          :page="listQuery.data.value.page"
          :total-pages="listQuery.data.value.totalPages"
          :total="listQuery.data.value.total"
          @update:page="page = $event" />
      </div>
    </template>
  </div>
</template>
