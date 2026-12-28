<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables/useToast'
import {
  fetchLibraryPaletteDetail,
  fetchLibraryPalettes,
  matchLibraryPaletteColor,
  type LibraryPaletteMatchDto,
} from '@/api/library'
import { getApiErrorMessage } from '@/api/http'
import { formatHsv, formatRgb, isLightColor, normalizeHexColor, rgbToHsv } from '@/lib/library'
import { usePreferencesStore } from '@/stores/preferences'
import { useLibraryCollection } from '@/composables/useLibraryCollection'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import LibraryDetailShell from '@/components/LibraryDetailShell.vue'
import { useLibraryDetailBack } from '@/composables/useLibraryDetailBack'

const { t } = useI18n()
const toast = useToast()
const preferences = usePreferencesStore()
const collection = useLibraryCollection()
const lang = computed(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))

const q = ref('')
const appliedQ = ref('')
const route = useRoute()
const selectedId = ref<string | null>(
  typeof route.query.entry === 'string' ? route.query.entry : null,
)
const closeDetail = useLibraryDetailBack(() => {
  selectedId.value = null
})
const selectedCode = ref<string | null>(null)
const paletteSearch = ref('')
const colorInput = ref('')
const matching = ref(false)
const matchError = ref('')
const matchResult = ref<LibraryPaletteMatchDto | null>(null)
let searchTimer: number | undefined
watch(q, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedQ.value = value.trim()
  }, 300)
})

const listQuery = useQuery({
  queryKey: computed(() => ['library-palettes', preferences.realm, lang.value, appliedQ.value]),
  queryFn: () => fetchLibraryPalettes(lang.value, { q: appliedQ.value || undefined }),
})
const detailQuery = useQuery({
  queryKey: computed(() => [
    'library-palette-detail',
    preferences.realm,
    lang.value,
    selectedId.value,
  ]),
  queryFn: () => fetchLibraryPaletteDetail(lang.value, selectedId.value!),
  enabled: computed(() => Boolean(selectedId.value)),
})
const palette = computed(() => detailQuery.data.value?.palette ?? null)
const indexPalettes = computed(() => {
  const needle = paletteSearch.value.trim().toLowerCase()
  const items = listQuery.data.value?.items ?? []
  if (!needle) return items
  return items.filter(
    (entry) =>
      entry.name.toLowerCase().includes(needle) ||
      entry.nameEn.toLowerCase().includes(needle) ||
      entry.description.toLowerCase().includes(needle),
  )
})
const paletteColorMap = computed(() => {
  const map = new Map<string, string>()
  for (const color of palette.value?.colors ?? []) map.set(color.code, color.hex)
  return map
})
const paletteColumns = ['A', 'B', 'C', 'D', 'E']
const paletteRows = Array.from({ length: 18 }, (_, index) => index + 1)

watch(selectedId, () => {
  selectedCode.value = null
})

const selectedSwatchInfo = computed(() => {
  if (!palette.value || !selectedCode.value) return null
  const swatch = palette.value.colors.find((color) => color.code === selectedCode.value)
  if (!swatch) return null
  const normalized = normalizeHexColor(swatch.hex)
  if (!normalized) return null
  return {
    code: swatch.code,
    hex: normalized.hex,
    rgb: normalized.rgb,
    hsv: rgbToHsv(normalized.rgb),
    light: isLightColor(normalized.hex),
  }
})

async function copyText(text: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ color: 'success', title: successMessage, description: text })
  } catch {
    toast.add({ color: 'error', title: t('common.copyFailed') })
  }
}

async function matchColor() {
  matchError.value = ''
  if (!colorInput.value.trim()) {
    matchError.value = t('library.paletteDetail.matchInvalid')
    return
  }
  const parsed = normalizeHexColor(colorInput.value)
  if (!parsed) {
    matchError.value = t('library.paletteDetail.matchInvalid')
    return
  }
  matching.value = true
  try {
    matchResult.value = await matchLibraryPaletteColor(lang.value, parsed.hex, 12)
  } catch (error) {
    matchError.value = getApiErrorMessage(error)
    matchResult.value = null
  } finally {
    matching.value = false
  }
}

function clearMatch() {
  colorInput.value = ''
  matchError.value = ''
  matchResult.value = null
}

function openMatchPalette(paletteId: string, code: string) {
  selectedId.value = paletteId
  selectedCode.value = code
}

async function toggleOwned() {
  if (!palette.value) return
  try {
    const done = await collection.toggle(
      'palette',
      palette.value.id,
      !collection.isOwned('palette', palette.value.id),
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
        <div class="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
          <aside
            class="rounded-xl border border-default bg-elevated/20 p-2 lg:sticky lg:top-0 lg:max-h-[calc(100vh-9rem)] lg:self-start">
            <div class="mb-2 flex items-center justify-between gap-2 px-1">
              <span class="text-xs font-medium text-muted">{{ t('library.tabPalettes') }}</span>
              <span class="text-[11px] tabular-nums text-muted">
                {{ indexPalettes.length }}
              </span>
            </div>
            <UInput
              v-model="paletteSearch"
              icon="i-tabler-search"
              size="sm"
              class="mb-2 w-full"
              :placeholder="t('library.searchPalettes')" />
            <div
              class="wf-scroll flex max-h-[calc(100vh-15rem)] flex-col gap-1 overflow-y-auto pr-1">
              <button
                v-for="entry in indexPalettes"
                :key="entry.id"
                type="button"
                class="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-elevated"
                :class="entry.id === selectedId ? 'bg-primary/10' : ''"
                @click="openMatchPalette(entry.id, '')">
                <span
                  class="grid h-6 w-10 shrink-0 grid-cols-5 grid-rows-3 gap-px overflow-hidden rounded border border-default/60"
                  aria-hidden="true">
                  <span
                    v-for="(hex, pIndex) in entry.preview"
                    :key="`${entry.id}-p-${pIndex}`"
                    class="block h-full w-full"
                    :style="{ backgroundColor: hex }" />
                </span>
                <span class="min-w-0 flex-1">
                  <span
                    class="block truncate text-xs font-medium"
                    :class="entry.id === selectedId ? 'text-primary' : 'text-highlighted'">
                    {{ entry.name }}
                  </span>
                  <span
                    v-if="entry.nameEn !== entry.name"
                    class="block truncate text-[11px] text-muted">
                    {{ entry.nameEn }}
                  </span>
                </span>
                <UIcon
                  v-if="collection.isOwned('palette', entry.id)"
                  name="i-tabler-square-check-filled"
                  class="size-4 shrink-0 text-primary" />
              </button>
              <p v-if="!indexPalettes.length" class="px-2 py-6 text-center text-xs text-muted">
                {{ t('library.emptyTitle') }}
              </p>
            </div>
          </aside>

          <UCard>
            <LoadingBlock v-if="detailQuery.isPending.value" :label="t('common.loading')" />
            <ErrorBlock
              v-else-if="detailQuery.isError.value"
              :message="(detailQuery.error.value as Error)?.message"
              @retry="detailQuery.refetch()" />
            <div v-else-if="palette" class="space-y-4">
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="text-lg font-semibold text-highlighted">{{ palette.name }}</h2>
                  <span v-if="palette.nameEn !== palette.name" class="text-sm text-muted">
                    {{ palette.nameEn }}
                  </span>
                  <UBadge
                    v-if="collection.isOwned('palette', palette.id)"
                    color="primary"
                    variant="solid"
                    size="sm">
                    {{ t('library.owned') }}
                  </UBadge>
                  <UButton
                    class="ml-auto"
                    size="sm"
                    :color="collection.isOwned('palette', palette.id) ? 'success' : 'neutral'"
                    variant="soft"
                    icon="i-tabler-star"
                    :disabled="!collection.session.signedIn"
                    @click="toggleOwned">
                    {{
                      collection.isOwned('palette', palette.id)
                        ? t('library.markNotOwned')
                        : t('library.markOwned')
                    }}
                  </UButton>
                </div>
                <p class="max-w-3xl text-sm leading-6 text-toned">
                  {{ palette.description || t('library.paletteDetail.noDescription') }}
                </p>
                <p class="text-xs text-muted">
                  {{ t('library.paletteDetail.colorsCount', { count: palette.colors.length }) }}
                </p>
                <p v-if="!collection.session.signedIn" class="text-xs text-muted">
                  {{ t('library.collectionGuestHint') }}
                </p>
              </div>

              <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div class="w-full max-w-[13.5rem] shrink-0">
                  <div
                    class="grid grid-cols-[1rem_repeat(5,minmax(0,1fr))] items-center gap-0.5"
                    role="grid"
                    :aria-label="t('library.paletteDetail.gridLabel', { name: palette.name })">
                    <span />
                    <span
                      v-for="column in paletteColumns"
                      :key="column"
                      class="text-center text-[10px] font-semibold leading-4 text-muted">
                      {{ column }}
                    </span>
                    <template v-for="row in paletteRows" :key="row">
                      <span class="text-right text-[10px] leading-4 tabular-nums text-muted">
                        {{ row }}
                      </span>
                      <button
                        v-for="column in paletteColumns"
                        :key="`${column}${row}`"
                        type="button"
                        class="aspect-square rounded border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        :class="
                          selectedCode === `${column}${row}`
                            ? 'z-10 scale-110 border-white ring-2 ring-primary'
                            : 'border-black/15 hover:scale-110 hover:border-white/70'
                        "
                        :style="{
                          backgroundColor: paletteColorMap.get(`${column}${row}`) ?? '#000',
                        }"
                        :title="`${column}${row} · ${paletteColorMap.get(`${column}${row}`) ?? ''}`"
                        :aria-label="`${column}${row}`"
                        @click="selectedCode = `${column}${row}`" />
                    </template>
                  </div>
                  <p class="mt-2 text-[11px] leading-4 text-muted">
                    {{ t('library.paletteDetail.gridHint') }}
                  </p>
                </div>

                <div class="min-w-0 flex-1 space-y-2">
                  <div
                    v-if="selectedSwatchInfo"
                    class="rounded-2xl border border-default bg-elevated/20 p-3">
                    <div
                      class="flex h-20 w-full items-end justify-between rounded-xl border border-black/10 p-3"
                      :style="{ backgroundColor: selectedSwatchInfo.hex }">
                      <span
                        class="text-sm font-semibold"
                        :class="selectedSwatchInfo.light ? 'text-black/80' : 'text-white/90'">
                        {{ selectedSwatchInfo.code }}
                      </span>
                      <span
                        class="rounded-md px-2 py-0.5 text-xs font-medium"
                        :class="
                          selectedSwatchInfo.light
                            ? 'bg-black/10 text-black/80'
                            : 'bg-white/15 text-white'
                        ">
                        {{ selectedSwatchInfo.hex }}
                      </span>
                    </div>
                    <dl class="mt-3 space-y-1.5 text-sm">
                      <div class="flex items-center justify-between gap-2">
                        <dt class="text-muted">HEX</dt>
                        <dd class="flex items-center gap-2 font-mono text-highlighted">
                          {{ selectedSwatchInfo.hex }}
                          <UButton
                            icon="i-tabler-copy"
                            variant="ghost"
                            color="neutral"
                            size="xs"
                            :aria-label="t('library.paletteDetail.copyHex')"
                            @click="
                              copyText(
                                selectedSwatchInfo.hex,
                                t('library.paletteDetail.copied', {
                                  hex: selectedSwatchInfo.hex,
                                }),
                              )
                            " />
                        </dd>
                      </div>
                      <div class="flex items-center justify-between gap-2">
                        <dt class="text-muted">RGB</dt>
                        <dd class="flex items-center gap-2 font-mono text-highlighted">
                          {{ formatRgb(selectedSwatchInfo.rgb) }}
                          <UButton
                            icon="i-tabler-copy"
                            variant="ghost"
                            color="neutral"
                            size="xs"
                            :aria-label="t('library.paletteDetail.copyRgb')"
                            @click="
                              copyText(
                                formatRgb(selectedSwatchInfo.rgb),
                                t('library.paletteDetail.copiedValue', {
                                  value: formatRgb(selectedSwatchInfo.rgb),
                                }),
                              )
                            " />
                        </dd>
                      </div>
                      <div class="flex items-center justify-between gap-2">
                        <dt class="text-muted">HSV</dt>
                        <dd class="flex items-center gap-2 font-mono text-highlighted">
                          {{ formatHsv(selectedSwatchInfo.hsv) }}
                          <UButton
                            icon="i-tabler-copy"
                            variant="ghost"
                            color="neutral"
                            size="xs"
                            :aria-label="t('library.paletteDetail.copyHsv')"
                            @click="
                              copyText(
                                formatHsv(selectedSwatchInfo.hsv),
                                t('library.paletteDetail.copiedValue', {
                                  value: formatHsv(selectedSwatchInfo.hsv),
                                }),
                              )
                            " />
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div
                    v-else
                    class="rounded-2xl border border-dashed border-default px-4 py-8 text-center text-sm text-muted">
                    {{ t('library.paletteDetail.selectHint') }}
                  </div>
                  <div v-if="selectedSwatchInfo" class="text-xs text-muted">
                    {{ t('library.paletteDetail.selectedCode', { code: selectedSwatchInfo.code }) }}
                  </div>
                </div>
              </div>

              <div class="rounded-xl border border-default/70 bg-elevated/20 px-3 py-2">
                <p class="text-xs font-medium text-muted">
                  {{ t('library.paletteDetail.acquisitionTitle') }}
                </p>
                <p class="mt-1 text-sm leading-6 text-toned">
                  {{ palette.acquisition || t('library.paletteDetail.acquisitionEmpty') }}
                </p>
              </div>
            </div>
          </UCard>
        </div>
      </LibraryDetailShell>
    </template>

    <template v-else>
      <UCard class="mb-3 shrink-0">
        <div class="space-y-3">
          <div>
            <h2 class="text-base font-semibold text-highlighted">
              {{ t('library.paletteDetail.matchTitle') }}
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ t('library.paletteDetail.matchSubtitle') }}
            </p>
          </div>
          <form class="flex flex-wrap items-start gap-2" @submit.prevent="matchColor">
            <UInput
              v-model="colorInput"
              type="text"
              size="md"
              class="w-full sm:max-w-xs"
              maxlength="9"
              :placeholder="t('library.paletteDetail.matchPlaceholder')" />
            <UButton type="submit" color="primary" icon="i-tabler-color-picker" :loading="matching">
              {{ t('library.paletteDetail.matchAction') }}
            </UButton>
            <UButton
              v-if="colorInput || matchResult"
              type="button"
              variant="outline"
              color="neutral"
              icon="i-tabler-x"
              @click="clearMatch">
              {{ t('common.clear') }}
            </UButton>
          </form>
          <p v-if="matchError" class="text-xs text-error">{{ matchError }}</p>
          <div v-if="matchResult" class="space-y-3">
            <div v-if="matchResult.matches.length === 0" class="text-sm text-muted">
              {{ t('library.paletteDetail.matchEmpty') }}
            </div>
            <div v-else class="grid gap-2 md:grid-cols-2">
              <div
                v-for="match in matchResult.matches"
                :key="`${match.paletteId}-${match.code}`"
                class="flex items-center gap-3 rounded-xl border border-default bg-elevated/20 px-3 py-2">
                <button
                  type="button"
                  class="flex min-w-0 flex-1 items-center gap-3 text-left"
                  @click="openMatchPalette(match.paletteId, match.code)">
                  <span
                    class="inline-block size-9 shrink-0 rounded-lg border border-black/10"
                    :style="{ backgroundColor: match.hex }" />
                  <span class="min-w-0">
                    <span class="block truncate text-sm font-medium text-highlighted">
                      {{ match.paletteName || match.paletteNameEn }} · {{ match.code }}
                    </span>
                    <span class="block text-xs text-muted">
                      <span class="font-mono">{{ match.hex }}</span>
                      · {{ t('library.paletteDetail.matchDistance', { distance: match.distance }) }}
                    </span>
                  </span>
                </button>
                <UButton
                  icon="i-tabler-copy"
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  :aria-label="t('library.paletteDetail.copyHex')"
                  @click="
                    copyText(match.hex, t('library.paletteDetail.copied', { hex: match.hex }))
                  " />
              </div>
            </div>
          </div>
        </div>
      </UCard>

      <div class="mb-2 flex shrink-0 flex-wrap items-center gap-2">
        <UInput
          v-model="q"
          icon="i-tabler-search"
          size="sm"
          class="w-56"
          :placeholder="t('library.searchPalettes')" />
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
        icon="i-tabler-palette"
        :title="t('library.emptyTitle')"
        :description="t('library.emptyDescription')" />
      <div v-else class="wf-scroll min-h-0 flex-1 overflow-y-auto pr-1">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <button
            v-for="entry in listQuery.data.value.items"
            :key="entry.id"
            type="button"
            class="group flex flex-col rounded-2xl border border-default bg-elevated/25 p-3 text-left transition-colors hover:border-primary/50 hover:bg-elevated/60"
            @click="selectedId = entry.id">
            <span
              class="grid aspect-[15/4] grid-cols-5 gap-0.5 overflow-hidden rounded-xl border border-default/60"
              aria-hidden="true">
              <span
                v-for="(hex, index) in entry.preview"
                :key="`${entry.id}-${index}`"
                class="block h-full w-full"
                :style="{ backgroundColor: hex }" />
            </span>
            <span class="mt-2 flex items-center gap-1.5">
              <span class="truncate text-sm font-medium text-highlighted group-hover:text-primary">
                {{ entry.name }}
              </span>
              <UBadge
                v-if="collection.isOwned('palette', entry.id)"
                size="sm"
                color="success"
                variant="subtle">
                {{ t('library.owned') }}
              </UBadge>
            </span>
            <span class="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
              <span>
                {{ t('library.paletteDetail.swatchCount', { count: entry.swatchCount }) }}
              </span>
            </span>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
