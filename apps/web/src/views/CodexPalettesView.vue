<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import {
  fetchLibraryPaletteDetail,
  fetchLibraryPalettes,
  matchLibraryPaletteColor,
  type LibraryPaletteSummary,
} from '@/api/library'
import { toWorldStateLang } from '@/api/worldstate'
import CodexSectionTabs from '@/components/CodexSectionTabs.vue'
import LibraryOwnedToggle from '@/components/LibraryOwnedToggle.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import { useLibraryCollection } from '@/composables/useLibraryCollection'
import { normalizeOptionalQuery } from '@/lib/database'
import {
  formatHsv,
  formatRgb,
  isLightColor,
  normalizeHexColor,
  rgbToHsv,
} from '@/lib/library'
import { usePreferencesStore } from '@/stores/preferences'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realmLabel = computed(() =>
  preferences.realm === 'cn' ? t('nav.realmCn') : t('nav.realmGlobal'),
)

useHead({ title: computed(() => t('meta.codexPalettesTitle')) })

const queryText = computed(() => normalizeOptionalQuery(route.query.q) ?? '')
const selectedPaletteId = computed(() => normalizeOptionalQuery(route.query.palette))
const selectedPaletteCode = computed(() => normalizeOptionalQuery(route.query.swatch))
const matchHexParam = computed(() => normalizeOptionalQuery(route.query.color))

function updateQuery(patch: Record<string, string | undefined>) {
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

const searchInput = ref(queryText.value)
let searchTimer: ReturnType<typeof setTimeout> | undefined

watch(queryText, (value) => {
  if (value !== searchInput.value) searchInput.value = value
})

watch(searchInput, (value) => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    const next = value.trim()
    if (next !== queryText.value) updateQuery({ q: next || undefined })
  }, 300)
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})

const listQuery = useQuery({
  queryKey: computed(() => [
    'library',
    'palettes',
    preferences.realm,
    apiLang.value,
    queryText.value,
  ]),
  queryFn: () =>
    fetchLibraryPalettes(apiLang.value, { q: queryText.value || undefined }),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detailQuery = useQuery({
  queryKey: computed(() => [
    'library',
    'palettes',
    'detail',
    preferences.realm,
    apiLang.value,
    selectedPaletteId.value,
  ]),
  queryFn: () => fetchLibraryPaletteDetail(apiLang.value, selectedPaletteId.value ?? ''),
  enabled: computed(() => Boolean(selectedPaletteId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const paletteDetail = computed(() => detailQuery.data.value?.palette ?? null)
const paletteList = computed(() => listQuery.data.value?.items ?? [])
const paletteColorMap = computed(() => {
  const map = new Map<string, string>()
  for (const color of paletteDetail.value?.colors ?? []) map.set(color.code, color.hex)
  return map
})

const { userId, ownedIds, pendingIds, toggle } = useLibraryCollection('palette')

async function toggleOwned(itemId: string) {
  const result = await toggle(itemId)
  if (result === 'loginRequired') {
    toast.add({ title: t('library.collection.loginRequired'), color: 'warning' })
  } else if (result === 'failed') {
    toast.add({ title: t('library.collection.saveFailed'), color: 'error' })
  }
}

async function copyText(text: string, successMessage: string) {
  let copied = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      copied = true
    }
  } catch {
    copied = false
  }
  if (!copied) {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      copied = document.execCommand('copy')
      area.remove()
    } catch {
      copied = false
    }
  }
  if (copied) {
    toast.add({ title: successMessage, color: 'success' })
  } else {
    toast.add({ title: t('library.palettes.copyFailed'), color: 'error' })
  }
}

// Palette detail swatch selection
const selectedCode = ref<string | null>(null)

watch(
  () => [paletteDetail.value?.id ?? '', selectedPaletteCode.value] as const,
  ([, code]) => {
    if (!paletteDetail.value) {
      selectedCode.value = null
      return
    }
    const exists = code && paletteDetail.value.colors.some((color) => color.code === code)
    if (exists) selectedCode.value = code
    else if (!selectedCode.value || !paletteDetail.value.colors.some((c) => c.code === selectedCode.value)) {
      selectedCode.value = null
    }
  },
  { immediate: true },
)

const selectedSwatch = computed(() => {
  if (!paletteDetail.value || !selectedCode.value) return null
  return paletteDetail.value.colors.find((color) => color.code === selectedCode.value) ?? null
})

const selectedSwatchInfo = computed(() => {
  if (!selectedSwatch.value) return null
  const normalized = normalizeHexColor(selectedSwatch.value.hex)
  if (!normalized) return null
  return {
    code: selectedSwatch.value.code,
    hex: normalized.hex,
    rgb: normalized.rgb,
    hsv: rgbToHsv(normalized.rgb),
    light: isLightColor(normalized.hex),
  }
})

function openPalette(id: string, swatchCode?: string) {
  updateQuery({ palette: id, swatch: swatchCode || undefined, q: undefined })
  if (searchTimer) clearTimeout(searchTimer)
  searchInput.value = ''
  selectedCode.value = swatchCode ?? null
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function selectIndexPalette(id: string) {
  if (id === selectedPaletteId.value) return
  updateQuery({ palette: id, swatch: undefined })
  selectedCode.value = null
}

function closePalette() {
  updateQuery({ palette: undefined, swatch: undefined })
  selectedCode.value = null
}

function onSwatchClick(code: string) {
  selectedCode.value = code
}

// Color match
const matchInput = ref(matchHexParam.value ?? '')
const matchInputError = ref(false)

watch(matchHexParam, (value) => {
  if ((value ?? '') !== matchInput.value) matchInput.value = value ?? ''
})

const normalizedMatchHex = computed(() => {
  if (!matchHexParam.value) return null
  return normalizeHexColor(matchHexParam.value)?.hex ?? null
})

const matchQuery = useQuery({
  queryKey: computed(() => [
    'library',
    'palettes',
    'match',
    preferences.realm,
    apiLang.value,
    normalizedMatchHex.value,
  ]),
  queryFn: () => matchLibraryPaletteColor(apiLang.value, normalizedMatchHex.value ?? '', 12),
  enabled: computed(() => Boolean(normalizedMatchHex.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const matchResult = computed(() => matchQuery.data.value ?? null)
const matchResultSwatch = computed(() => {
  if (!matchResult.value) return null
  const normalized = normalizeHexColor(matchResult.value.query.hex)
  if (!normalized) return null
  return {
    hex: normalized.hex,
    rgb: normalized.rgb,
    hsv: rgbToHsv(normalized.rgb),
  }
})

function submitMatch() {
  const trimmed = matchInput.value.trim()
  if (!trimmed) {
    matchInputError.value = false
    updateQuery({ color: undefined })
    return
  }
  const normalized = normalizeHexColor(trimmed)
  if (!normalized) {
    matchInputError.value = true
    return
  }
  matchInputError.value = false
  matchInput.value = normalized.hex
  updateQuery({ color: normalized.hex })
}

function clearMatch() {
  matchInput.value = ''
  matchInputError.value = false
  updateQuery({ color: undefined })
}

function swatchOwned(item: LibraryPaletteSummary): boolean {
  return ownedIds.value.has(item.id)
}

const columns = ['A', 'B', 'C', 'D', 'E']
const rows = Array.from({ length: 18 }, (_, index) => index + 1)
</script>

<template>
  <div class="space-y-6" data-testid="library-palettes-page">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('library.palettes.title') }}
        </h1>
        <UBadge color="primary" variant="soft" size="sm">{{ realmLabel }}</UBadge>
      </div>
      <p class="mt-1 max-w-3xl text-sm leading-6 text-muted">
        {{ t('library.palettes.subtitle') }}
      </p>
    </div>

    <CodexSectionTabs active="palettes" />

<div v-if="selectedPaletteId" class="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]" data-testid="palette-detail">
      <aside class="rounded-2xl border border-default bg-default/40 p-3 lg:sticky lg:top-20">
        <div class="mb-2 flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted">{{ t('library.palettes.indexLabel') }}</span>
          <span class="text-xs tabular-nums text-muted">{{ t('library.palettes.total', { total: paletteList.length }) }}</span>
        </div>
        <UInput
          v-model="searchInput"
          type="search"
          size="sm"
          icon="i-tabler-search"
          class="w-full"
          maxlength="100"
          :placeholder="t('library.palettes.searchPlaceholder')"
          :aria-label="t('library.palettes.searchLabel')"
          data-testid="palette-sidebar-search"
        />
        <div class="mt-2 max-h-[calc(100vh-16rem)] space-y-1 overflow-y-auto pr-1" data-testid="palette-index">
          <button
            v-for="item in paletteList"
            :key="item.id"
            type="button"
            class="flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors"
            :class="
              item.id === selectedPaletteId
                ? 'border-primary bg-primary/10'
                : 'border-transparent hover:border-default hover:bg-elevated/40'
            "
            :data-testid="`palette-index-${item.id}`"
            @click="selectIndexPalette(item.id)"
          >
            <span
              class="grid h-6 w-10 shrink-0 grid-cols-5 grid-rows-3 gap-px overflow-hidden rounded border border-default/60"
              aria-hidden="true"
            >
              <span
                v-for="(hex, pIndex) in item.preview"
                :key="`${item.id}-p-${pIndex}`"
                class="block h-full w-full"
                :style="{ backgroundColor: hex }"
              />
            </span>
            <span class="min-w-0 flex-1">
              <span
                class="block truncate text-xs font-medium"
                :class="item.id === selectedPaletteId ? 'text-primary' : 'text-highlighted'"
              >
                {{ item.name }}
              </span>
              <span v-if="item.nameEn !== item.name" class="block truncate text-[11px] text-muted">
                {{ item.nameEn }}
              </span>
            </span>
            <UIcon
              v-if="ownedIds.has(item.id)"
              name="i-tabler-square-check-filled"
              class="size-4 shrink-0 text-primary"
            />
          </button>
          <p v-if="paletteList.length === 0" class="px-2 py-6 text-center text-xs text-muted">
            {{ t('library.palettes.emptyTitle') }}
          </p>
        </div>
      </aside>

      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              variant="ghost"
              color="neutral"
              size="sm"
              icon="i-tabler-arrow-left"
              data-testid="palette-detail-back"
              @click="closePalette"
            >
              {{ t('library.palettes.backToList') }}
            </UButton>
            <LibraryOwnedToggle
              v-if="userId && paletteDetail"
              :owned="ownedIds.has(paletteDetail.id)"
              :pending="pendingIds.has(paletteDetail.id)"
              size="md"
              :test-id="`palette-detail-owned-${paletteDetail.id}`"
              @toggle="toggleOwned(paletteDetail.id)"
            />
          </div>
        </template>

        <div v-if="detailQuery.isPending.value" class="py-6 text-center text-sm text-muted">
          {{ t('library.common.detailLoading') }}
        </div>
        <div v-else-if="detailQuery.isError.value" class="py-6 text-center text-sm text-muted">
          {{ t('library.common.notFound') }}
        </div>
        <div v-else-if="paletteDetail" class="space-y-4">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-lg font-semibold text-highlighted">{{ paletteDetail.name }}</h2>
              <span v-if="paletteDetail.nameEn !== paletteDetail.name" class="text-sm text-muted">
                {{ paletteDetail.nameEn }}
              </span>
              <UBadge v-if="ownedIds.has(paletteDetail.id)" color="primary" variant="solid" size="sm">
                {{ t('library.collection.owned') }}
              </UBadge>
            </div>
            <p class="max-w-3xl text-sm leading-6 text-toned">
              {{ paletteDetail.description || t('library.palettes.noDescription') }}
            </p>
            <p class="text-xs text-muted">
              {{ t('library.palettes.colorsCount', { count: paletteDetail.colors.length }) }}
            </p>
            <div class="rounded-xl border border-default/70 bg-elevated/20 px-3 py-2">
              <p class="text-xs font-medium text-muted">
                {{ t('library.palettes.acquisitionTitle') }}
              </p>
              <p class="mt-1 text-sm leading-6 text-toned" data-testid="palette-acquisition">
                {{ paletteDetail.acquisition || t('library.palettes.acquisitionEmpty') }}
              </p>
            </div>
          </div>

          <EntityWikiCard entity-kind="palette" :entity-id="paletteDetail.id" />

          <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div class="w-full max-w-[13.5rem] shrink-0">
              <div
                class="grid grid-cols-[1rem_repeat(5,minmax(0,1fr))] items-center gap-0.5"
                role="grid"
                :aria-label="t('library.palettes.gridLabel', { name: paletteDetail.name })"
                data-testid="palette-grid"
              >
                <span />
                <span
                  v-for="column in columns"
                  :key="column"
                  class="text-center text-[10px] font-semibold leading-4 text-muted"
                >
                  {{ column }}
                </span>
                <template v-for="row in rows" :key="row">
                  <span class="text-right text-[10px] leading-4 tabular-nums text-muted">{{ row }}</span>
                  <button
                    v-for="column in columns"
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
                    :data-testid="`palette-swatch-${column}${row}`"
                    @click="onSwatchClick(`${column}${row}`)"
                  />
                </template>
              </div>
              <p class="mt-2 text-[11px] leading-4 text-muted">{{ t('library.palettes.gridHint') }}</p>
            </div>

            <div class="min-w-0 flex-1 space-y-2">
              <div
                v-if="selectedSwatchInfo"
                class="rounded-2xl border border-default bg-elevated/20 p-3"
                data-testid="palette-selected-swatch"
              >
                <div
                  class="flex h-20 w-full items-end justify-between rounded-xl border border-black/10 p-3"
                  :style="{ backgroundColor: selectedSwatchInfo.hex }"
                >
                  <span
                    class="text-sm font-semibold"
                    :class="selectedSwatchInfo.light ? 'text-black/80' : 'text-white/90'"
                  >
                    {{ selectedSwatchInfo.code }}
                  </span>
                  <span
                    class="rounded-md px-2 py-0.5 text-xs font-medium"
                    :class="selectedSwatchInfo.light ? 'bg-black/10 text-black/80' : 'bg-white/15 text-white'"
                  >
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
                        :aria-label="t('library.palettes.copyHex')"
                        data-testid="palette-copy-hex"
                        @click="
                          copyText(
                            selectedSwatchInfo.hex,
                            t('library.palettes.copied', { hex: selectedSwatchInfo.hex }),
                          )
                        "
                      />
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
                        :aria-label="t('library.palettes.copyRgb')"
                        @click="
                          copyText(
                            formatRgb(selectedSwatchInfo.rgb),
                            t('library.palettes.copiedValue', { value: formatRgb(selectedSwatchInfo.rgb) }),
                          )
                        "
                      />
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
                        :aria-label="t('library.palettes.copyHsv')"
                        @click="
                          copyText(
                            formatHsv(selectedSwatchInfo.hsv),
                            t('library.palettes.copiedValue', { value: formatHsv(selectedSwatchInfo.hsv) }),
                          )
                        "
                      />
                    </dd>
                  </div>
                </dl>
              </div>
              <div
                v-else
                class="rounded-2xl border border-dashed border-default px-4 py-8 text-center text-sm text-muted"
              >
                {{ t('library.palettes.selectHint') }}
              </div>
              <div v-if="selectedSwatchInfo" class="text-xs text-muted">
                {{ t('library.palettes.selectedCode', { code: selectedSwatchInfo.code }) }}
              </div>
            </div>
          </div>
        </div>
      </UCard>
    </div>

    <template v-if="!selectedPaletteId">
    <UCard data-testid="palette-match-panel">
      <div class="space-y-3">
        <div>
          <h2 class="text-base font-semibold text-highlighted">{{ t('library.palettes.matchTitle') }}</h2>
          <p class="mt-1 text-sm text-muted">{{ t('library.palettes.matchSubtitle') }}</p>
        </div>
        <form class="flex flex-wrap items-start gap-2" @submit.prevent="submitMatch">
          <div class="w-full sm:max-w-xs">
            <UInput
              v-model="matchInput"
              type="text"
              size="md"
              class="w-full"
              maxlength="9"
              :placeholder="t('library.palettes.matchPlaceholder')"
              :aria-label="t('library.palettes.matchPlaceholder')"
              :color="matchInputError ? 'error' : 'primary'"
              data-testid="palette-match-input"
            />
          </div>
          <UButton type="submit" color="primary" icon="i-tabler-color-picker" data-testid="palette-match-submit">
            {{ t('library.palettes.matchAction') }}
          </UButton>
          <UButton
            v-if="matchHexParam"
            type="button"
            variant="outline"
            color="neutral"
            icon="i-tabler-x"
            data-testid="palette-match-clear"
            @click="clearMatch"
          >
            {{ t('library.common.clear') }}
          </UButton>
        </form>
        <p v-if="matchInputError" class="text-xs text-error" data-testid="palette-match-error">
          {{ t('library.palettes.matchInvalid') }}
        </p>

        <div v-if="matchHexParam && !normalizedMatchHex" class="text-sm text-muted">
          {{ t('library.palettes.matchInvalid') }}
        </div>
        <div v-else-if="normalizedMatchHex && matchQuery.isPending.value" class="text-sm text-muted">
          {{ t('library.palettes.matchLoading') }}
        </div>
        <div v-else-if="normalizedMatchHex && matchQuery.isError.value" class="text-sm text-muted">
          {{ t('library.palettes.matchFailed') }}
        </div>
        <div v-else-if="matchResult" class="space-y-3" data-testid="palette-match-results">
          <div v-if="matchResultSwatch" class="flex flex-wrap items-center gap-3 text-sm">
            <span
              class="inline-block size-8 rounded-lg border border-black/10"
              :style="{ backgroundColor: matchResultSwatch.hex }"
            />
            <span class="font-medium text-highlighted">
              {{ t('library.palettes.matchQueryLabel', { hex: matchResult.query.hex }) }}
            </span>
            <span class="font-mono text-xs text-muted">{{ formatRgb(matchResultSwatch.rgb) }}</span>
            <span class="font-mono text-xs text-muted">{{ formatHsv(matchResultSwatch.hsv) }}</span>
          </div>
          <div v-if="matchResult.matches.length === 0" class="text-sm text-muted">
            {{ t('library.palettes.matchEmpty') }}
          </div>
          <div v-else class="grid gap-2 md:grid-cols-2">
            <div
              v-for="match in matchResult.matches"
              :key="`${match.paletteId}-${match.code}`"
              class="flex items-center gap-3 rounded-xl border border-default bg-elevated/20 px-3 py-2"
              :data-testid="`palette-match-${match.paletteId}-${match.code}`"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 items-center gap-3 text-left"
                @click="openPalette(match.paletteId, match.code)"
              >
                <span
                  class="inline-block size-9 shrink-0 rounded-lg border border-black/10"
                  :style="{ backgroundColor: match.hex }"
                />
                <span class="min-w-0">
                  <span class="block truncate text-sm font-medium text-highlighted">
                    {{ match.paletteName }} · {{ match.code }}
                  </span>
                  <span class="block text-xs text-muted">
                    <span class="font-mono">{{ match.hex }}</span>
                    · {{ t('library.palettes.matchDistance', { distance: match.distance }) }}
                  </span>
                </span>
              </button>
              <UButton
                icon="i-tabler-copy"
                variant="ghost"
                color="neutral"
                size="xs"
                :aria-label="t('library.palettes.copyHex')"
                @click="copyText(match.hex, t('library.palettes.copied', { hex: match.hex }))"
              />
            </div>
          </div>
        </div>
      </div>
    </UCard>

    <UCard>
      <div class="space-y-2">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div class="w-full sm:max-w-md">
            <label for="palette-search" class="mb-1 block text-xs font-medium text-muted">
              {{ t('library.palettes.searchLabel') }}
            </label>
            <UInput
              id="palette-search"
              v-model="searchInput"
              type="search"
              size="md"
              class="w-full"
              maxlength="100"
              :placeholder="t('library.palettes.searchPlaceholder')"
              :aria-label="t('library.palettes.searchLabel')"
              data-testid="palette-search"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span v-if="listQuery.data.value" class="tabular-nums">
              {{ t('library.palettes.total', { total: listQuery.data.value.total }) }}
            </span>
            <template v-if="userId">
              <span class="tabular-nums">
                {{ t('library.collection.ownedCount', { count: ownedIds.size }) }}
              </span>
            </template>
            <template v-else>
              <span>{{ t('library.collection.guestHint') }}</span>
              <UButton :to="{ name: 'login' }" variant="link" size="xs" color="primary" padding="none">
                {{ t('library.collection.login') }}
              </UButton>
            </template>
          </div>
        </div>
        <p class="text-xs text-muted">{{ t('library.palettes.searchHint') }}</p>
      </div>
    </UCard>

    <div v-if="listQuery.isPending.value" class="py-10 text-center text-sm text-muted" data-testid="palette-loading">
      {{ t('library.palettes.loading') }}
    </div>
    <UCard v-else-if="listQuery.isError.value" data-testid="palette-load-error">
      <div class="py-8 text-center">
        <p class="font-medium text-highlighted">{{ t('library.palettes.loadFailedTitle') }}</p>
        <p class="mt-1 text-sm text-muted">{{ t('library.palettes.loadFailedDescription') }}</p>
      </div>
    </UCard>
    <template v-else>
      <div
        v-if="paletteList.length === 0"
        class="rounded-xl border border-default bg-default/40 px-4 py-10 text-center"
        data-testid="palette-empty"
      >
        <p class="font-medium text-highlighted">{{ t('library.palettes.emptyTitle') }}</p>
        <p class="mt-1 text-sm text-muted">{{ t('library.palettes.emptyDescription') }}</p>
      </div>
      <div
        v-else
        class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        data-testid="palette-grid-list"
      >
        <div
          v-for="item in paletteList"
          :key="item.id"
          class="group relative flex flex-col rounded-2xl border border-default bg-default/40 p-3 transition hover:border-primary/50 hover:bg-elevated/30"
          :class="selectedPaletteId === item.id ? 'border-primary/70 bg-primary/5' : ''"
          :data-testid="`palette-card-${item.id}`"
        >
          <button
            type="button"
            class="flex min-w-0 flex-1 flex-col text-left"
            :aria-label="item.name"
            @click="openPalette(item.id)"
          >
            <span
              class="grid aspect-[15/4] grid-cols-5 gap-0.5 overflow-hidden rounded-xl border border-default/60"
              aria-hidden="true"
            >
              <span
                v-for="(hex, index) in item.preview"
                :key="`${item.id}-${index}`"
                class="block h-full w-full"
                :style="{ backgroundColor: hex }"
              />
            </span>
            <span class="mt-2 flex items-center gap-1.5">
              <span class="truncate text-sm font-medium text-highlighted group-hover:text-primary">
                {{ item.name }}
              </span>
              <span v-if="item.nameEn !== item.name" class="truncate text-xs text-muted">
                {{ item.nameEn }}
              </span>
            </span>
            <span class="mt-0.5 line-clamp-2 text-xs leading-5 text-muted">
              {{ item.description }}
            </span>
          </button>
          <div class="mt-2 flex items-center justify-between gap-1">
            <span class="text-xs tabular-nums text-muted">
              {{ t('library.palettes.swatchCount', { count: item.swatchCount }) }}
            </span>
            <div class="flex items-center gap-1">
              <UBadge v-if="swatchOwned(item)" color="primary" variant="soft" size="xs">
                {{ t('library.collection.owned') }}
              </UBadge>
              <button
                v-if="userId"
                type="button"
                class="inline-flex size-7 items-center justify-center rounded-full border transition-colors disabled:opacity-50"
                :class="
                  swatchOwned(item)
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-default text-muted hover:border-primary/40 hover:text-highlighted'
                "
                :disabled="pendingIds.has(item.id)"
                :aria-pressed="swatchOwned(item)"
                :aria-label="swatchOwned(item) ? t('library.collection.owned') : t('library.collection.markOwned')"
                :title="swatchOwned(item) ? t('library.collection.owned') : t('library.collection.markOwned')"
                :data-testid="`palette-card-owned-${item.id}`"
                @click="toggleOwned(item.id)"
              >
                <UIcon
                  :name="swatchOwned(item) ? 'i-tabler-square-check-filled' : 'i-tabler-square-plus'"
                  class="size-4"
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>
    </template>
  </div>
</template>
