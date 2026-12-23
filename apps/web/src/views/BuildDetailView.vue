<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { useToast } from '@nuxt/ui/composables'
import { sessionQueryOptions } from '@/api/auth'
import {
  communityKeys,
  deleteCommunityBuild,
  fetchCommunityBuild,
  fetchSimulatorConfig,
  getCommunityErrorInfo,
  type CommunityBuildStatus,
  type CommunityRealm,
  type SimulatorArcaneDto,
  type SimulatorModDto,
  type SimulatorSlotDto,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityBuildStatsPanel from '@/components/CommunityBuildStatsPanel.vue'
import CommunityComments from '@/components/CommunityComments.vue'
import CommunityReportForm from '@/components/CommunityReportForm.vue'
import {
  calculateLoadoutStats,
  communityErrorMessage,
  entityRouteForTarget,
  findArcane,
  findMod,
  formatCommunityDate,
  normalizeLoadout,
  polarityColor,
  polarityMatches,
  summarizeLoadout,
} from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

interface DetailSlot {
  slot: SimulatorSlotDto
  label: string
  polarity: string
  mod: SimulatorModDto | null
  arcane: SimulatorArcaneDto | null
  rank: number
  effect: string
  cost: string
  costKind: 'bonus' | 'used' | 'over' | null
  matched: boolean
}

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const id = computed(() => {
  const value = route.params.id
  return typeof value === 'string' ? value.trim() : ''
})

const { data: session, isPending: sessionPending } = useQuery(sessionQueryOptions)
const user = computed(() => session.value?.user ?? null)

const buildQuery = useQuery({
  queryKey: computed(() => communityKeys.build(realm.value, apiLang.value, id.value)),
  queryFn: () => fetchCommunityBuild(id.value, { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(user.value) && Boolean(id.value)),
  retry: 1,
})
const build = computed(() => buildQuery.data.value ?? null)

const configQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.simulatorConfig(realm.value, apiLang.value, build.value?.targetId ?? ''),
  ),
  queryFn: () =>
    fetchSimulatorConfig({
      realm: realm.value,
      lang: apiLang.value,
      itemId: build.value?.targetId ?? '',
    }),
  enabled: computed(() => Boolean(user.value) && Boolean(build.value?.targetId)),
  retry: 1,
})
const target = computed(() => configQuery.data.value?.target ?? null)

const loadout = computed(() =>
  target.value && build.value
    ? normalizeLoadout(target.value, build.value.loadout)
    : null,
)
const summary = computed(() =>
  target.value && loadout.value
    ? summarizeLoadout(target.value, loadout.value)
    : null,
)
const stats = computed(() =>
  target.value && loadout.value
    ? calculateLoadoutStats(target.value, loadout.value)
    : null,
)

function slotLabel(slot: SimulatorSlotDto): string {
  if (slot.kind === 'normal') return `${t('community.slots.normal')} ${slot.index + 1}`
  if (slot.kind === 'arcane') return `${t('community.slots.arcane')} ${slot.index + 1}`
  return t(`community.slots.${slot.kind}`)
}

const slotViews = computed<DetailSlot[]>(() => {
  const current = target.value
  const currentLoadout = loadout.value
  if (!current || !currentLoadout) return []
  return current.slots.map((slot) => {
    const state = currentLoadout.slots.find((entry) => entry.slotKey === slot.key) ?? {
      slotKey: slot.key,
      modId: null,
      rank: 0,
      polarity: slot.initialPolarity,
    }
    const mod = slot.kind === 'arcane' ? null : findMod(current, state.modId)
    const arcane = slot.kind === 'arcane' ? findArcane(current, state.modId) : null
    let cost = ''
    let costKind: DetailSlot['costKind'] = null
    let matched = true
    if (mod) {
      matched = polarityMatches(state.polarity, mod.polarity)
      if (slot.kind === 'aura' || slot.kind === 'stance') {
        cost = `+${(Math.abs(mod.baseDrain) + state.rank) * (matched ? 2 : 1)}`
        costKind = 'bonus'
      } else {
        cost = `-${(Math.max(0, mod.baseDrain) + state.rank) * (matched ? 1 : 2)}`
        costKind = matched ? 'used' : 'over'
      }
    }
    const effect =
      mod?.effects[Math.min(state.rank, mod.effects.length - 1)] ??
      arcane?.effects[Math.min(state.rank, arcane.effects.length - 1)] ??
      ''
    return {
      slot,
      label: slotLabel(slot),
      polarity: state.polarity,
      mod,
      arcane,
      rank: state.rank,
      effect,
      cost,
      costKind,
      matched,
    }
  })
})

const owner = computed(() =>
  Boolean(user.value && build.value && user.value.id === build.value.author.id),
)
const locked = computed(() => build.value?.status === 'hidden')
const showReport = computed(
  () => Boolean(build.value && build.value.status === 'published' && !owner.value),
)

const pageTitle = computed(() =>
  build.value
    ? `${build.value.title} · ${t('community.title')}`
    : t('meta.communityTitle'),
)
useHead({ title: pageTitle })

function statusClass(status: CommunityBuildStatus): string {
  if (status === 'published') return 'bg-success/15 text-success'
  if (status === 'draft') return 'bg-warning/15 text-warning'
  return 'bg-error/15 text-error'
}

function statusLabel(status: CommunityBuildStatus): string {
  return t(`community.status.${status}`)
}

function polarityLabel(polarity: string): string {
  return t(`community.polarities.${polarity}`)
}

function rankValue(rank: number, max: number): string {
  return t('community.editor.rankValue', { rank, max })
}

const deleting = ref(false)
const actionError = ref('')

async function removeBuild() {
  if (!build.value || deleting.value) return
  deleting.value = true
  actionError.value = ''
  try {
    await deleteCommunityBuild(build.value.id)
    toast.add({ title: t('community.editor.toast.buildDeleted'), color: 'success' })
    await queryClient.invalidateQueries({ queryKey: communityKeys.root })
    await router.push({ name: 'community' })
  } catch (error) {
    actionError.value = communityErrorMessage(error, (key) => t(key))
  } finally {
    deleting.value = false
  }
}

const errorInfo = computed(() => getCommunityErrorInfo(buildQuery.error.value))
const isNotFound = computed(
  () => errorInfo.value.status === 404 || errorInfo.value.code === 'BUILD_NOT_FOUND',
)
const targetLink = computed(() =>
  build.value ? entityRouteForTarget({ kind: 'item', id: build.value.targetId }) : undefined,
)
</script>

<template>
  <div class="space-y-6" data-testid="build-detail-page">
    <div>
      <RouterLink
        :to="{ name: 'community' }"
        class="inline-flex items-center gap-1 text-sm text-muted transition hover:text-highlighted"
      >
        <UIcon name="i-lucide-arrow-left" class="size-4" />
        {{ t('community.backToCommunity') }}
      </RouterLink>
    </div>

    <div v-if="sessionPending" class="space-y-4" data-testid="build-detail-loading">
      <div class="h-40 animate-pulse rounded-2xl bg-elevated/60" />
      <div class="h-56 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="!user"
      class="flex flex-col gap-3 rounded-2xl border border-info/30 bg-info/5 p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid="build-detail-guest"
    >
      <div class="flex items-start gap-3">
        <span
          class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"
        >
          <UIcon name="i-lucide-lock-keyhole" class="size-5" />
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
          icon="i-lucide-log-in"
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

    <div v-else-if="buildQuery.isPending.value" class="space-y-4">
      <div class="h-40 animate-pulse rounded-2xl bg-elevated/60" />
      <div class="h-56 animate-pulse rounded-2xl bg-elevated/60" />
    </div>

    <div
      v-else-if="isNotFound"
      class="rounded-2xl border border-default bg-elevated/20 p-6 text-center"
      data-testid="build-not-found"
    >
      <UIcon name="i-lucide-file-question-mark" class="mx-auto size-8 text-muted" />
      <p class="mt-2 font-medium text-highlighted">{{ t('community.detail.notFoundTitle') }}</p>
      <p class="mt-1 text-sm text-muted">{{ t('community.detail.notFoundDescription') }}</p>
      <UButton :to="{ name: 'community' }" class="mt-4" size="sm" variant="outline" color="neutral">
        {{ t('community.backToCommunity') }}
      </UButton>
    </div>

    <div
      v-else-if="buildQuery.isError.value && !build"
      class="rounded-2xl border border-error/40 bg-error/5 p-5"
      data-testid="build-load-error"
    >
      <p class="font-medium text-highlighted">{{ t('community.loadError') }}</p>
      <p class="mt-1 text-sm text-muted">
        {{ communityErrorMessage(buildQuery.error.value, (key) => t(key)) }}
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <UButton size="sm" variant="outline" color="neutral" @click="buildQuery.refetch()">
          {{ t('common.retry') }}
        </UButton>
        <UButton :to="{ name: 'community' }" size="sm" variant="outline" color="neutral">
          {{ t('community.backToCommunity') }}
        </UButton>
      </div>
    </div>

    <template v-else-if="build">
      <article class="space-y-5 rounded-2xl border border-default bg-elevated/20 p-4 sm:p-6">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div class="flex min-w-0 items-start gap-3">
            <CatalogImage
              v-if="target"
              :src="target.imageUrl"
              :alt="target.name"
              class="size-16 shrink-0"
              icon="i-lucide-shield"
            />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="rounded-md px-2 py-0.5 text-xs font-medium"
                  :class="statusClass(build.status)"
                  data-testid="build-status-badge"
                >
                  {{ statusLabel(build.status) }}
                </span>
                <RouterLink
                  v-if="target"
                  :to="targetLink ?? { name: 'community' }"
                  class="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  {{ target.name }} · {{ target.categoryName }}
                  <UIcon name="i-lucide-external-link" class="size-3.5" />
                </RouterLink>
              </div>
              <h1
                class="mt-1.5 text-2xl font-semibold break-words text-highlighted"
                data-testid="build-detail-title"
              >
                {{ build.title }}
              </h1>
              <p class="mt-1 text-sm text-muted">
                {{ t('community.detail.by', { name: build.author.name }) }} ·
                {{ t('community.detail.publishedAt', { date: formatCommunityDate(build.createdAt, locale) }) }}
                <template v-if="build.updatedAt !== build.createdAt">
                  · {{ t('community.detail.updatedAt', { date: formatCommunityDate(build.updatedAt, locale) }) }}
                </template>
              </p>
            </div>
          </div>

          <div class="flex shrink-0 flex-wrap items-center gap-2">
            <template v-if="owner">
              <UButton
                v-if="!locked"
                :to="{ name: 'community-build-edit', params: { id: build.id } }"
                size="sm"
                variant="outline"
                color="neutral"
                icon="i-lucide-pencil"
                data-testid="build-edit-link"
              >
                {{ t('community.detail.edit') }}
              </UButton>
              <UButton
                v-else
                size="sm"
                variant="outline"
                color="neutral"
                icon="i-lucide-pencil"
                disabled
                data-testid="build-edit-link"
              >
                {{ t('community.detail.edit') }}
              </UButton>
              <UButton
                size="sm"
                variant="outline"
                color="error"
                icon="i-lucide-trash-2"
                :loading="deleting"
                data-testid="build-delete"
                @click="removeBuild"
              >
                {{ t('community.detail.delete') }}
              </UButton>
            </template>
            <CommunityReportForm
              v-else-if="showReport"
              target-type="build"
              :target-id="build.id"
              :realm="realm"
              test-id-prefix="community-report-build"
            />
          </div>
        </div>

        <div
          v-if="build.status === 'draft'"
          class="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning"
          data-testid="build-draft-notice"
        >
          {{ t('community.detail.draftNotice') }}
        </div>
        <div
          v-if="build.status === 'hidden'"
          class="rounded-xl border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
          data-testid="build-hidden-notice"
        >
          {{ t('community.detail.hiddenNotice') }}
        </div>
        <p v-if="actionError" class="text-sm text-error" data-testid="build-action-error">
          {{ actionError }}
        </p>

        <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div class="min-w-0 space-y-4">
            <section class="rounded-2xl border border-default bg-default/50 p-4">
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('community.detail.descriptionTitle') }}
              </h2>
              <p
                v-if="build.description"
                class="mt-2 text-sm whitespace-pre-line text-toned"
                data-testid="build-description-text"
              >
                {{ build.description }}
              </p>
              <p v-else class="mt-2 text-sm text-muted">
                {{ t('community.detail.noDescription') }}
              </p>
            </section>

            <div
              v-if="configQuery.isError.value"
              class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error/5 p-3"
            >
              <span class="text-sm text-muted">{{ t('community.loadError') }}</span>
              <UButton
                size="xs"
                variant="outline"
                color="neutral"
                @click="configQuery.refetch()"
              >
                {{ t('common.retry') }}
              </UButton>
            </div>

            <div
              v-else-if="!target || !summary || !stats"
              class="grid gap-3 sm:grid-cols-2"
              data-testid="build-detail-config-loading"
            >
              <div v-for="n in 4" :key="n" class="h-24 animate-pulse rounded-xl bg-elevated/60" />
            </div>

            <template v-else>
              <section class="rounded-2xl border border-default bg-default/50 p-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h2 class="text-base font-semibold text-highlighted">
                    {{ t('community.detail.summaryTitle') }}
                  </h2>
                  <span class="text-sm text-muted">
                    {{ t('community.detail.publishedAt', { date: formatCommunityDate(build.updatedAt, locale) }) }}
                  </span>
                </div>
                <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div class="rounded-xl bg-elevated/60 px-3 py-2">
                    <p class="text-[11px] text-muted">{{ t('community.editor.capacityLabel') }}</p>
                    <p
                      class="font-semibold tabular-nums text-highlighted"
                      data-testid="build-detail-capacity"
                    >
                      {{
                        t('community.editor.capacityValue', {
                          used: summary.capacityUsed,
                          max: summary.capacityMax,
                        })
                      }}
                    </p>
                  </div>
                  <div class="rounded-xl bg-elevated/60 px-3 py-2">
                    <p class="text-[11px] text-muted">{{ t('community.editor.modCountLabel') }}</p>
                    <p class="font-semibold text-highlighted">{{ summary.modCount }}</p>
                  </div>
                  <div class="rounded-xl bg-elevated/60 px-3 py-2">
                    <p class="text-[11px] text-muted">
                      {{ t('community.editor.arcaneCountLabel') }}
                    </p>
                    <p class="font-semibold text-highlighted">{{ summary.arcaneCount }}</p>
                  </div>
                  <div class="rounded-xl bg-elevated/60 px-3 py-2">
                    <p class="text-[11px] text-muted">{{ t('community.editor.formaLabel') }}</p>
                    <p class="font-semibold text-highlighted" data-testid="build-detail-forma">
                      {{ summary.formaCount }}
                    </p>
                  </div>
                </div>
              </section>

              <section class="rounded-2xl border border-default bg-default/50 p-4">
                <h2 class="text-base font-semibold text-highlighted">
                  {{ t('community.detail.loadoutTitle') }}
                </h2>
                <div
                  class="mt-3 grid gap-3 sm:grid-cols-2"
                  data-testid="build-loadout"
                >
                  <div
                    v-for="view in slotViews"
                    :key="view.slot.key"
                    class="flex flex-col gap-2 rounded-xl border border-default bg-elevated/40 p-3"
                    :data-testid="`build-slot-${view.slot.key}`"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-1.5">
                        <span
                          v-if="view.slot.kind !== 'arcane'"
                          class="size-2.5 shrink-0 rounded-full"
                          :style="{ backgroundColor: polarityColor(view.polarity) }"
                        />
                        <span class="truncate text-sm font-medium text-highlighted">
                          {{ view.label }}
                        </span>
                      </div>
                      <span
                        v-if="view.cost"
                        class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
                        :class="
                          view.costKind === 'over'
                            ? 'bg-error/15 text-error'
                            : view.costKind === 'bonus'
                              ? 'bg-success/15 text-success'
                              : 'bg-primary/10 text-primary'
                        "
                      >
                        {{ view.cost }}
                      </span>
                    </div>

                    <template v-if="view.mod">
                      <div class="flex items-start gap-2">
                        <CatalogImage
                          :src="view.mod.imageUrl"
                          :alt="view.mod.name"
                          class="size-10 shrink-0"
                          icon="i-lucide-sparkles"
                        />
                        <div class="min-w-0 flex-1">
                          <p class="truncate text-sm font-medium text-highlighted">
                            {{ view.mod.name }}
                          </p>
                          <p class="mt-0.5 text-xs text-muted">
                            {{ rankValue(view.rank, view.mod.fusionLimit) }} ·
                            {{ view.mod.polarityName ?? polarityLabel(view.polarity) }}
                          </p>
                        </div>
                      </div>
                      <p v-if="view.effect" class="text-xs whitespace-pre-line text-toned">
                        {{ view.effect }}
                      </p>
                    </template>

                    <template v-else-if="view.arcane">
                      <div class="flex items-start gap-2">
                        <CatalogImage
                          :src="view.arcane.imageUrl"
                          :alt="view.arcane.name"
                          class="size-10 shrink-0"
                          icon="i-lucide-gem"
                        />
                        <div class="min-w-0 flex-1">
                          <p class="truncate text-sm font-medium text-highlighted">
                            {{ view.arcane.name }}
                          </p>
                          <p class="mt-0.5 text-xs text-muted">
                            {{ rankValue(view.rank, view.arcane.maxRank) }}
                          </p>
                        </div>
                      </div>
                      <p v-if="view.effect" class="text-xs whitespace-pre-line text-toned">
                        {{ view.effect }}
                      </p>
                    </template>

                    <template v-else>
                      <p class="text-sm text-muted">{{ t('community.detail.emptySlot') }}</p>
                      <p v-if="view.slot.kind !== 'arcane'" class="text-xs text-muted">
                        {{ t('community.editor.polarityLabel') }} · {{ polarityLabel(view.polarity) }}
                      </p>
                    </template>
                  </div>
                </div>
              </section>

              <section class="rounded-2xl border border-default bg-default/50 p-4">
                <h2 class="text-base font-semibold text-highlighted">
                  {{ t('community.detail.statsTitle') }}
                </h2>
                <div class="mt-3">
                  <CommunityBuildStatsPanel :stats="stats" />
                </div>
              </section>
            </template>
          </div>

          <aside class="min-w-0 space-y-4">
            <section class="rounded-2xl border border-default bg-default/50 p-4">
              <h2 class="text-base font-semibold text-highlighted">
                {{ t('community.detail.viewTarget') }}
              </h2>
              <div v-if="target" class="mt-3 flex items-center gap-3">
                <CatalogImage
                  :src="target.imageUrl"
                  :alt="target.name"
                  class="size-12 shrink-0"
                  icon="i-lucide-shield"
                />
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">{{ target.name }}</p>
                  <p class="truncate text-xs text-muted">
                    {{ target.categoryName }} · {{ target.typeName }}
                  </p>
                </div>
              </div>
              <UButton
                :to="targetLink ?? { name: 'community' }"
                class="mt-3 w-full"
                size="sm"
                variant="outline"
                color="neutral"
                icon="i-lucide-external-link"
              >
                {{ t('community.detail.viewTarget') }}
              </UButton>
            </section>
          </aside>
        </div>
      </article>

      <section
        v-if="build.status === 'published'"
        class="rounded-2xl border border-default bg-elevated/20 p-4 sm:p-5"
      >
        <CommunityComments target-kind="build" :target-id="build.id" :realm="realm" />
      </section>
      <p
        v-else
        class="rounded-2xl border border-dashed border-default p-4 text-sm text-muted"
        data-testid="build-comments-unavailable"
      >
        {{ t('community.detail.commentsUnavailable') }}
      </p>
    </template>
  </div>
</template>
