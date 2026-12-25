<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { fetchModDetail } from '@/api/database'
import { getHttpStatus } from '@/api/http'
import { toWorldStateLang } from '@/api/worldstate'
import EntityCommunityPanel from '@/components/EntityCommunityPanel.vue'
import EntityDrops from '@/components/EntityDrops.vue'
import EntityWikiCard from '@/components/EntityWikiCard.vue'
import ModCard from '@/components/ModCard.vue'
import { dropRarityColor } from '@/lib/database'
import { marketLinkForCodex } from '@/lib/market'
import { usePreferencesStore } from '@/stores/preferences'

const { t, locale } = useI18n()
const route = useRoute()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const selectedId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
const colon = computed(() => (locale.value.startsWith('zh') ? '：' : ':'))

const { data, isPending, isError, error, refetch } = useQuery({
  queryKey: computed(() => ['database', 'mod-detail', preferences.realm, apiLang.value, selectedId.value]),
  queryFn: () => fetchModDetail(apiLang.value, selectedId.value),
  enabled: computed(() => Boolean(selectedId.value)),
  staleTime: 5 * 60_000,
  retry: 1,
})

const detail = computed(() => data.value?.mod ?? null)
const notFound = computed(() => getHttpStatus(error.value) === 404)
const highlightEffect = computed(() => {
  const effects = detail.value?.effects ?? []
  return effects.at(-1)?.text ?? detail.value?.description ?? null
})

useHead({
  title: computed(() =>
    detail.value ? `${detail.value.name} · ${t('codexHub.sections.mods')}` : t('codexHub.detail.title'),
  ),
})
</script>

<template>
  <div class="space-y-5" data-testid="codex-mod-detail-page">
    <RouterLink
      :to="{ name: 'codex-mods' }"
      class="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-primary"
      data-testid="codex-mod-back"
    >
      <UIcon name="i-tabler-arrow-left" class="size-4" />
      {{ t('codexHub.detail.back', { section: t('codexHub.sections.mods') }) }}
    </RouterLink>

    <UCard v-if="isPending && !detail">
      <div class="space-y-3" data-testid="mod-detail-loading">
        <p class="text-sm text-muted">{{ t('database.mods.detailLoading') }}</p>
        <div class="h-28 animate-pulse rounded-xl bg-elevated" />
        <div class="h-48 animate-pulse rounded-xl bg-elevated" />
      </div>
    </UCard>

    <UCard v-else-if="isError && !detail">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-tabler-alert-circle"
          :title="notFound ? t('database.mods.detailNotFound') : t('database.mods.detailLoadFailed')"
          :description="notFound ? '' : t('database.mods.detailLoadFailedDescription')"
          data-testid="mod-detail-error"
        />
        <UButton
          v-if="!notFound"
          variant="outline"
          color="neutral"
          size="sm"
          @click="refetch()"
        >
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else-if="detail">
      <UCard>
        <div class="flex flex-col gap-6 sm:flex-row sm:items-start">
          <div class="flex justify-center sm:justify-start">
            <ModCard :mod="detail" size="lg" :effect-text="highlightEffect" />
          </div>
          <div class="min-w-0 flex-1 space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-2xl font-bold tracking-tight text-highlighted">{{ detail.name }}</h1>
              <UBadge color="primary" variant="soft" size="sm">{{ detail.typeName }}</UBadge>
              <UBadge
                v-if="detail.rarity"
                :color="dropRarityColor(detail.rarityKey ?? '')"
                variant="soft"
                size="sm"
              >
                {{ detail.rarity }}
              </UBadge>
              <UBadge v-if="detail.isAugment" color="info" variant="soft" size="sm">
                {{ t('database.entity.augment') }}
              </UBadge>
              <RouterLink
                v-if="detail.tradable"
                :to="marketLinkForCodex(detail.marketSlug, detail.nameEn || detail.name)"
                class="inline-flex items-center gap-1 rounded-md bg-success/10 px-2 py-0.5 text-xs font-medium text-success transition-colors hover:bg-success/20"
                :title="t('market.viewMarketOrders')"
                data-testid="codex-mod-tradable-link"
              >
                {{ t('database.entity.tradable') }}
                <UIcon name="i-tabler-building-store" class="size-3.5" />
              </RouterLink>
              <UBadge v-else color="neutral" variant="soft" size="sm">
                {{ t('database.entity.untradable') }}
              </UBadge>
            </div>
            <p class="text-sm text-muted" data-testid="codex-mod-name-en">
              {{ t('codexHub.detail.englishName') }}{{ colon }}{{ detail.nameEn || '—' }}
            </p>

            <section>
              <h2 class="text-sm font-semibold text-highlighted">
                {{ t('database.entity.statsTitle') }}
              </h2>
              <dl class="mt-2 grid gap-1.5 sm:grid-cols-2">
                <div
                  class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
                >
                  <dt class="text-muted">{{ t('database.entity.metaDrain') }}</dt>
                  <dd class="text-right font-medium tabular-nums text-highlighted">
                    {{ detail.baseDrain ?? t('database.entity.none') }}
                  </dd>
                </div>
                <div
                  class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
                >
                  <dt class="text-muted">{{ t('database.entity.metaFusionLimit') }}</dt>
                  <dd class="text-right font-medium tabular-nums text-highlighted">
                    {{ detail.fusionLimit ?? t('database.entity.none') }}
                  </dd>
                </div>
                <div
                  class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
                >
                  <dt class="text-muted">{{ t('database.entity.metaPolarity') }}</dt>
                  <dd class="text-right font-medium text-highlighted">
                    {{ detail.polarityName ?? t('database.entity.none') }}
                  </dd>
                </div>
                <div
                  class="flex items-baseline justify-between gap-3 rounded-lg border border-default px-3 py-1.5 text-sm"
                >
                  <dt class="text-muted">{{ t('database.entity.metaCompat') }}</dt>
                  <dd class="text-right font-medium text-highlighted">
                    {{ detail.compatName ?? t('database.entity.none') }}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </UCard>

      <UCard>
        <div class="space-y-6">
          <section v-if="detail.description">
            <h2 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.descriptionTitle') }}
            </h2>
            <p class="mt-2 whitespace-pre-line text-sm leading-6 text-toned">
              {{ detail.description }}
            </p>
          </section>

          <section>
            <h2 class="text-sm font-semibold text-highlighted">
              {{ t('database.entity.effectsTitle') }}
            </h2>
            <template v-if="detail.effects.length">
              <p v-if="detail.effects.length > 1" class="mt-1 text-xs text-muted">
                {{ t('database.entity.effectsRanksHint') }}
              </p>
              <ul class="mt-2 space-y-2" data-testid="mod-effects">
                <li
                  v-for="effect in detail.effects"
                  :key="`${effect.rank}-${effect.text}`"
                  class="flex items-start gap-2 rounded-lg border border-default px-3 py-2 text-sm"
                >
                  <UBadge color="neutral" variant="soft" size="sm" class="shrink-0">
                    {{ t('database.entity.rankBadge', { rank: effect.rank }) }}
                  </UBadge>
                  <span class="whitespace-pre-line text-toned">{{ effect.text }}</span>
                </li>
              </ul>
            </template>
            <p v-else class="mt-2 text-sm text-muted">{{ t('database.entity.noEffects') }}</p>
          </section>
        </div>
      </UCard>

      <EntityWikiCard entity-kind="mod" :entity-id="detail.id" />

      <UCard>
        <EntityDrops :drops="detail.drops" />
      </UCard>

      <EntityCommunityPanel
        target-kind="mod"
        :target-id="detail.id"
        :target-name="detail.name"
      />
    </template>
  </div>
</template>
