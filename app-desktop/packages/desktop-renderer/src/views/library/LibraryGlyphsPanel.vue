<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import { fetchLibraryGlyphDetail, fetchLibraryGlyphs } from '@/api/library'
import { getApiErrorMessage } from '@/api/http'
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
const group = ref('__all__')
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
watch(group, () => {
  page.value = 1
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'library-glyphs',
    preferences.realm,
    lang.value,
    appliedQ.value,
    group.value,
    page.value,
  ]),
  queryFn: () =>
    fetchLibraryGlyphs(lang.value, {
      q: appliedQ.value || undefined,
      group: group.value === '__all__' ? undefined : group.value,
      page: page.value,
    }),
})
const detailQuery = useQuery({
  queryKey: computed(() => [
    'library-glyph-detail',
    preferences.realm,
    lang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchLibraryGlyphDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const glyph = computed(() => detailQuery.data.value?.glyph ?? null)
const groupOptions = computed(() => [
  { value: '__all__', label: t('library.groupAll') },
  ...(listQuery.data.value?.groups ?? []).map((entry) => ({
    value: entry.key,
    label: `${entry.name} (${entry.count})`,
  })),
])

function openExternal(url: string) {
  void window.wfnexus?.app.openExternal(url)
}

async function copyText(text: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ color: 'success', title: successMessage, description: text })
  } catch {
    toast.add({ color: 'error', title: t('common.copyFailed') })
  }
}

async function toggleOwned() {
  if (!glyph.value) return
  try {
    const done = await collection.toggle(
      'glyph',
      glyph.value.id,
      !collection.isOwned('glyph', glyph.value.id),
    )
    if (done) toast.add({ color: 'success', title: t('library.collectionSaved') })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('common.requestFailed', { message: getApiErrorMessage(error) }),
    })
  }
}

function fmtChance(value: number | null): string {
  if (value === null) return '—'
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  const rounded = Math.round(number * 100) / 100
  return `${rounded}%`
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
          <div v-else-if="glyph" class="space-y-5">
            <div class="flex justify-end">
              <UButton
                size="sm"
                :color="collection.isOwned('glyph', glyph.id) ? 'success' : 'neutral'"
                variant="soft"
                icon="i-tabler-star"
                :disabled="!collection.session.signedIn"
                @click="toggleOwned">
                {{
                  collection.isOwned('glyph', glyph.id)
                    ? t('library.markNotOwned')
                    : t('library.markOwned')
                }}
              </UButton>
            </div>
            <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div
                class="flex size-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-default/60 sm:size-44">
                <img
                  v-if="glyph.imageUrl"
                  :src="glyph.imageUrl"
                  :alt="glyph.name"
                  class="size-full object-contain" />
                <UIcon v-else name="i-tabler-sparkles" class="size-12 text-muted" />
              </div>
              <div class="min-w-0 flex-1 space-y-2">
                <h2 class="text-xl font-semibold text-highlighted">{{ glyph.name }}</h2>
                <p class="text-sm text-muted">{{ glyph.nameEn }}</p>
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge color="primary" variant="soft" size="sm">{{ glyph.groupName }}</UBadge>
                  <UBadge v-if="glyph.secret" color="neutral" variant="outline" size="sm">
                    {{ t('library.glyphDetail.secretBadge') }}
                  </UBadge>
                  <UBadge v-if="glyph.tradable" color="success" variant="soft" size="sm">
                    {{ t('library.glyphDetail.tradableBadge') }}
                  </UBadge>
                  <UBadge
                    v-if="glyph.excludedFromCodex"
                    color="neutral"
                    variant="outline"
                    size="sm">
                    {{ t('library.glyphDetail.excludedBadge') }}
                  </UBadge>
                  <UBadge
                    v-if="collection.isOwned('glyph', glyph.id)"
                    color="primary"
                    variant="solid"
                    size="sm">
                    {{ t('library.owned') }}
                  </UBadge>
                </div>
                <p class="text-sm leading-6 text-toned">
                  {{ glyph.description || t('library.glyphDetail.noDescription') }}
                </p>
                <p class="text-xs text-muted">{{ glyph.uniqueName }}</p>
                <p v-if="!collection.session.signedIn" class="text-xs text-muted">
                  {{ t('library.collectionGuestHint') }}
                </p>
              </div>
            </div>

            <div class="border-t border-default/60 pt-4">
              <h3 class="text-sm font-semibold text-highlighted">
                {{ t('library.glyphDetail.dropsTitle') }}
              </h3>

              <div
                v-if="glyph.promoCode"
                class="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5">
                <div class="min-w-0">
                  <p class="text-xs text-muted">{{ t('library.glyphDetail.promoCodeLabel') }}</p>
                  <p
                    class="mt-0.5 font-mono text-base font-semibold tracking-wide text-highlighted">
                    {{ glyph.promoCode }}
                  </p>
                  <p class="mt-1 text-xs text-muted">
                    {{ t('library.glyphDetail.promoCodeHint') }}
                  </p>
                </div>
                <UButton
                  icon="i-tabler-copy"
                  variant="soft"
                  color="primary"
                  size="sm"
                  @click="
                    copyText(
                      glyph.promoCode,
                      t('library.glyphDetail.promoCodeCopied', { code: glyph.promoCode }),
                    )
                  ">
                  {{ t('library.glyphDetail.copyCode') }}
                </UButton>
              </div>

              <div
                v-if="glyph.glyphWave || glyph.sourceLinks.length > 0 || glyph.sourceNote"
                class="mt-3 space-y-2">
                <p v-if="glyph.glyphWave" class="text-xs text-muted">
                  {{ t('library.glyphDetail.glyphWave', { wave: glyph.glyphWave }) }}
                </p>
                <div v-if="glyph.sourceLinks.length > 0" class="flex flex-wrap items-center gap-2">
                  <span class="text-xs text-muted">
                    {{ t('library.glyphDetail.creatorChannels') }}
                  </span>
                  <UButton
                    v-for="link in glyph.sourceLinks"
                    :key="`${link.type}-${link.url}`"
                    variant="outline"
                    color="neutral"
                    size="xs"
                    trailing-icon="i-tabler-external-link"
                    @click="openExternal(link.url)">
                    {{ link.type }}
                  </UButton>
                </div>
                <div v-if="glyph.sourceNote" class="rounded-lg border border-default/60 px-3 py-2">
                  <p class="text-xs font-medium text-muted">
                    {{ t('library.glyphDetail.creatorNote') }}
                  </p>
                  <p class="mt-1 whitespace-pre-line text-sm leading-6 text-toned">
                    {{ glyph.sourceNote }}
                  </p>
                  <p class="mt-1 text-xs text-muted">
                    {{ t('library.glyphDetail.creatorNoteHint') }}
                  </p>
                </div>
                <p v-if="glyph.currentlyPartnered === false" class="text-xs text-muted">
                  {{ t('library.glyphDetail.partnerEnded') }}
                </p>
              </div>

              <div v-if="glyph.drops.length > 0" class="mt-3">
                <h4 class="text-xs font-medium text-muted">
                  {{ t('library.glyphDetail.dropSources') }}
                </h4>
                <div class="mt-2 space-y-2">
                  <div
                    v-for="(drop, index) in glyph.drops"
                    :key="`${drop.type}-${index}`"
                    class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default/60 px-3 py-2 text-sm">
                    <div class="min-w-0">
                      <p class="font-medium text-highlighted">{{ drop.type }}</p>
                      <p class="text-xs text-muted">{{ drop.location }}</p>
                    </div>
                    <div class="flex items-center gap-2 text-xs text-muted">
                      <span>{{ drop.rarity }}</span>
                      <UBadge color="primary" variant="soft" size="sm">
                        {{ fmtChance(drop.chance) }}
                      </UBadge>
                    </div>
                  </div>
                </div>
              </div>

              <p
                v-if="
                  !glyph.promoCode &&
                  glyph.drops.length === 0 &&
                  glyph.sourceLinks.length === 0 &&
                  !glyph.sourceNote &&
                  !glyph.glyphWave
                "
                class="mt-2 text-sm text-muted">
                {{ t('library.glyphDetail.dropsEmpty') }}
              </p>
            </div>
          </div>
        </UCard>
      </LibraryDetailShell>
    </template>

    <template v-else>
      <div class="mb-2 flex shrink-0 items-center gap-2">
        <UInput
          v-model="q"
          icon="i-tabler-search"
          size="sm"
          class="w-64"
          :placeholder="t('library.searchGlyphs')" />
        <USelect v-model="group" :items="groupOptions" size="sm" class="w-48" />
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
        icon="i-tabler-sparkles"
        :title="t('common.empty')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
          <button
            v-for="entry in listQuery.data.value.items"
            :key="entry.id"
            type="button"
            class="group relative flex flex-col rounded-xl border border-default bg-elevated/25 p-1.5 text-left transition-colors hover:border-primary/50 hover:bg-elevated/60"
            @click="selectedId = entry.id">
            <div
              class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-default/60">
              <img
                v-if="entry.imageUrl"
                :src="entry.imageUrl"
                :alt="entry.name"
                class="size-full object-contain"
                loading="lazy" />
              <UIcon v-else name="i-tabler-sparkles" class="size-6 text-muted" />
            </div>
            <span
              class="mt-1.5 line-clamp-2 text-xs font-medium leading-4 text-highlighted group-hover:text-primary">
              {{ entry.name }}
            </span>
            <span class="mt-0.5 truncate text-[11px] leading-4 text-muted">
              {{ entry.groupName }}
            </span>
            <div class="mt-1 flex items-center gap-1">
              <UBadge
                v-if="collection.isOwned('glyph', entry.id)"
                size="sm"
                color="success"
                variant="subtle">
                {{ t('library.owned') }}
              </UBadge>
              <UBadge v-if="entry.secret" size="sm" color="warning" variant="subtle">
                {{ t('library.glyphDetail.secretBadge') }}
              </UBadge>
            </div>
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
