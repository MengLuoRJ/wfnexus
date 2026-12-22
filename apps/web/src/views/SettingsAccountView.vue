<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import { sessionQueryOptions } from '@/api/auth'
import { fetchMe, type PlayerSpace } from '@/api/me'
import SettingsExperienceCard from '@/components/SettingsExperienceCard.vue'

const { t } = useI18n()

useHead({ title: computed(() => t('meta.settingsTitle')) })

const { data: session } = useQuery(sessionQueryOptions)
const sessionUser = computed(() => session.value?.user ?? null)

const { data: me, isPending, isError, refetch } = useQuery({
  queryKey: ['me'],
  queryFn: fetchMe,
  enabled: computed(() => Boolean(sessionUser.value)),
})

const spaces = computed(() => me.value?.spaces ?? [])

function realmTitle(space: PlayerSpace) {
  return space.realm === 'global' ? t('settings.realmGlobal') : t('settings.realmCn')
}

function realmDescription(space: PlayerSpace) {
  return space.realm === 'global' ? t('settings.realmGlobalDescription') : t('settings.realmCnDescription')
}
</script>

<template>
  <div class="mx-auto w-full max-w-4xl space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-highlighted">
          {{ t('settings.title') }}
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ t('settings.subtitle') }}
        </p>
      </div>
      <UButton :to="{ name: 'home' }" variant="ghost" color="neutral" size="sm">
        {{ t('settings.backHome') }}
      </UButton>
    </div>

    <UCard v-if="isPending">
      <p class="text-sm text-muted">
        {{ t('settings.loadingSpaces') }}
      </p>
    </UCard>

    <UCard v-else-if="isError || !me">
      <div class="space-y-4">
        <UAlert
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="t('settings.loadFailedTitle')"
          :description="t('settings.loadFailedDescription')"
        />
        <UButton variant="outline" color="neutral" @click="refetch()">
          {{ t('common.retry') }}
        </UButton>
      </div>
    </UCard>

    <template v-else>
      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">
            {{ t('settings.profileTitle') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('settings.profileDescription') }}
          </p>
        </template>

        <dl class="grid gap-4 sm:grid-cols-2">
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('settings.displayName') }}
            </dt>
            <dd class="mt-1 text-sm text-highlighted">
              {{ me.user.name }}
            </dd>
          </div>
          <div>
            <dt class="text-xs font-medium uppercase tracking-wide text-muted">
              {{ t('settings.email') }}
            </dt>
            <dd class="mt-1 flex flex-wrap items-center gap-2 text-sm text-highlighted">
              <span class="break-all">{{ me.user.email }}</span>
              <UBadge :color="me.user.emailVerified ? 'success' : 'warning'" variant="soft" size="sm">
                {{ me.user.emailVerified ? t('settings.emailVerified') : t('settings.emailUnverified') }}
              </UBadge>
            </dd>
          </div>
        </dl>
      </UCard>

      <SettingsExperienceCard />

      <UCard>
        <template #header>
          <h2 class="font-semibold text-highlighted">
            {{ t('settings.spacesTitle') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('settings.spacesDescription') }}
          </p>
        </template>

        <div class="grid gap-4 md:grid-cols-2">
          <article
            v-for="space in spaces"
            :key="space.id"
            class="flex flex-col rounded-xl border border-default p-5"
            :class="space.status === 'coming_soon' ? 'bg-elevated/30' : ''"
          >
            <div class="flex items-start justify-between gap-3">
              <h3 class="font-semibold text-highlighted">
                {{ realmTitle(space) }}
              </h3>
              <UBadge
                :color="space.status === 'active' ? 'success' : 'neutral'"
                variant="soft"
                class="shrink-0"
              >
                {{ space.status === 'active' ? t('settings.statusActive') : t('settings.statusComingSoon') }}
              </UBadge>
            </div>

            <p class="mt-2 text-sm text-muted">
              {{ realmDescription(space) }}
            </p>

            <div class="mt-4 flex flex-wrap items-center gap-2">
              <UBadge color="neutral" variant="outline">
                {{ t('settings.bindingUnbound') }}
              </UBadge>
              <span v-if="space.status === 'active'" class="text-xs text-muted">
                {{ t('settings.currentFocus') }}
              </span>
            </div>

            <div class="mt-4">
              <span class="text-xs text-muted">{{ t('settings.spaceId') }}</span>
              <p class="mt-0.5 font-mono text-xs break-all text-muted">
                {{ space.id }}
              </p>
            </div>

            <p class="mt-4 text-xs leading-5 text-muted">
              {{ t('settings.bindingNote') }}
            </p>

            <div class="mt-auto pt-5">
              <div class="border-t border-default pt-4">
                <UButton block variant="outline" color="neutral" disabled>
                  {{
                    space.status === 'active'
                      ? t('settings.enterSpace')
                      : t('settings.spaceNotAvailable')
                  }}
                </UButton>
                <p class="mt-2 text-center text-xs text-muted">
                  {{ t('settings.spaceContentNote') }}
                </p>
              </div>
            </div>
          </article>
        </div>
      </UCard>
    </template>
  </div>
</template>
