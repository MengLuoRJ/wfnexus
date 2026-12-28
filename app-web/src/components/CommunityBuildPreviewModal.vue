<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  communityKeys,
  fetchCommunityBuild,
  type CommunityRealm,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import CommunityBuildLoadoutPreview from '@/components/CommunityBuildLoadoutPreview.vue'
import { formatCommunityDate } from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{ buildId: string | null }>()
const emit = defineEmits<{ close: [] }>()

const { t, locale } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const buildQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.build(realm.value, apiLang.value, props.buildId ?? ''),
  ),
  queryFn: () =>
    fetchCommunityBuild(props.buildId ?? '', { realm: realm.value, lang: apiLang.value }),
  enabled: computed(() => Boolean(props.buildId)),
  retry: 1,
})

const build = computed(() => buildQuery.data.value ?? null)
const deepLink = computed(() =>
  build.value
    ? build.value.isOwn
      ? { name: 'community-build-edit', params: { id: build.value.id } }
      : { name: 'community-build-new', query: { source: build.value.id } }
    : { name: 'community' },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="buildId"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      data-testid="build-preview-modal"
      @click.self="emit('close')"
    >
      <div
        class="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-default bg-default shadow-xl"
        role="dialog"
        aria-modal="true"
      >
        <div class="flex items-center justify-between gap-3 border-b border-default px-4 py-3">
          <h2 class="text-base font-semibold text-highlighted">
            {{ t('community.builds.previewTitle') }}
          </h2>
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-tabler-x"
            :aria-label="t('common.cancel')"
            data-testid="build-preview-close"
            @click="emit('close')"
          />
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <p v-if="buildQuery.isPending.value" class="text-sm text-muted">
            {{ t('common.loading') }}
          </p>
          <p v-else-if="buildQuery.isError.value || !build" class="text-sm text-error">
            {{ t('community.builds.loadFailed') }}
          </p>
          <div v-else class="space-y-4">
            <div class="flex items-start gap-3">
              <CatalogImage
                :src="build.targetImageUrl"
                :alt="build.targetName"
                class="size-14 shrink-0"
                icon="i-tabler-shield"
              />
              <div class="min-w-0">
                <p class="text-xs text-muted">
                  {{ build.targetCategoryName }} · {{ build.targetName }}
                </p>
                <h3 class="font-semibold text-highlighted">{{ build.title }}</h3>
                <p class="mt-0.5 text-xs text-muted">
                  {{ t('community.detail.by', { name: build.author.name }) }} ·
                  {{ formatCommunityDate(build.updatedAt, locale) }}
                </p>
              </div>
            </div>
            <p
              v-if="build.description"
              class="whitespace-pre-line rounded-xl border border-default bg-elevated/20 p-3 text-sm text-toned"
            >
              {{ build.description }}
            </p>
            <div class="flex flex-wrap gap-1.5 text-[11px] text-muted">
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.card.mods', { count: build.summary.modCount }) }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{
                  t('community.card.capacity', {
                    used: build.summary.capacityUsed,
                    max: build.summary.capacityMax,
                  })
                }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.card.forma', { count: build.summary.formaCount }) }}
              </span>
              <span class="rounded-md bg-elevated px-1.5 py-0.5">
                {{ t('community.likes.like') }} {{ build.likeCount }}
              </span>
            </div>
            <p class="text-xs text-muted">{{ t('community.builds.previewHint') }}</p>
            <CommunityBuildLoadoutPreview :build="build" dense />
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2 border-t border-default px-4 py-3">
          <UButton variant="outline" color="neutral" size="sm" @click="emit('close')">
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            v-if="build"
            :to="deepLink"
            size="sm"
            icon="i-tabler-adjustments"
            data-testid="build-preview-deep-link"
            @click="emit('close')"
          >
            {{ t('community.builds.deepLink') }}
          </UButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
