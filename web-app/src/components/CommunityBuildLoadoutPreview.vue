<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'
import {
  communityKeys,
  fetchSimulatorConfig,
  type CommunityBuildDto,
  type CommunityRealm,
  type SimulatorArcaneDto,
  type SimulatorModDto,
  type SimulatorSlotDto,
} from '@/api/community'
import { toWorldStateLang } from '@/api/worldstate'
import CatalogImage from '@/components/CatalogImage.vue'
import {
  findArcane,
  findMod,
  normalizeLoadout,
  polarityColor,
  polarityMatches,
} from '@/lib/community'
import { usePreferencesStore } from '@/stores/preferences'

const props = withDefaults(defineProps<{ build: CommunityBuildDto; dense?: boolean }>(), {
  dense: false,
})

const { t } = useI18n()
const preferences = usePreferencesStore()
const apiLang = computed(() => toWorldStateLang(preferences.locale))
const realm = computed<CommunityRealm>(() => preferences.realm)

const configQuery = useQuery({
  queryKey: computed(() =>
    communityKeys.simulatorConfig(realm.value, apiLang.value, props.build.targetId),
  ),
  queryFn: () =>
    fetchSimulatorConfig({
      realm: realm.value,
      lang: apiLang.value,
      itemId: props.build.targetId,
    }),
  retry: 1,
})

const target = computed(() => configQuery.data.value?.target ?? null)
const loadout = computed(() =>
  target.value ? normalizeLoadout(target.value, props.build.loadout) : null,
)

interface PreviewSlot {
  slot: SimulatorSlotDto
  label: string
  polarity: string
  mod: SimulatorModDto | null
  arcane: SimulatorArcaneDto | null
  rank: number
  effect: string
  cost: string
  matched: boolean
}

function slotLabel(slot: SimulatorSlotDto): string {
  if (slot.kind === 'normal') return `${t('community.slots.normal')} ${slot.index + 1}`
  if (slot.kind === 'arcane') return `${t('community.slots.arcane')} ${slot.index + 1}`
  return t(`community.slots.${slot.kind}`)
}

const slots = computed<PreviewSlot[]>(() => {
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
    let matched = true
    if (mod) {
      matched = polarityMatches(state.polarity, mod.polarity)
      if (slot.kind === 'aura' || slot.kind === 'stance') {
        cost = `+${(Math.abs(mod.baseDrain) + state.rank) * (matched ? 2 : 1)}`
      } else {
        cost = `-${(Math.max(0, mod.baseDrain) + state.rank) * (matched ? 1 : 2)}`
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
      matched,
    }
  })
})

</script>

<template>
  <div data-testid="build-loadout-preview">
    <p v-if="configQuery.isPending.value" class="text-sm text-muted">
      {{ t('common.loading') }}
    </p>
    <div
      v-else-if="configQuery.isError.value"
      class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-error/30 bg-error/5 p-3 text-sm text-muted"
    >
      <span>{{ t('community.builds.loadFailed') }}</span>
      <UButton size="xs" variant="outline" color="neutral" @click="configQuery.refetch()">
        {{ t('common.retry') }}
      </UButton>
    </div>
    <div
      v-else
      class="grid gap-2"
      :class="dense ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'"
    >
      <div
        v-for="view in slots"
        :key="view.slot.key"
        class="flex flex-col gap-1.5 rounded-xl border border-default bg-elevated/40 p-2.5"
        :data-testid="`preview-slot-${view.slot.key}`"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-1.5">
            <span
              v-if="view.slot.kind !== 'arcane'"
              class="size-2.5 shrink-0 rounded-full"
              :style="{ backgroundColor: polarityColor(view.polarity) }"
            />
            <span class="truncate text-xs font-medium text-highlighted">{{ view.label }}</span>
          </div>
          <span
            v-if="view.cost"
            class="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums"
            :class="
              view.cost.startsWith('+')
                ? 'bg-success/15 text-success'
                : view.matched
                  ? 'bg-primary/10 text-primary'
                  : 'bg-error/15 text-error'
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
              class="size-8 shrink-0"
              icon="i-tabler-sparkles"
            />
            <div class="min-w-0">
              <p class="truncate text-xs font-medium text-highlighted">{{ view.mod.name }}</p>
              <p class="text-[11px] text-muted">
                {{ t('community.editor.rankValue', { rank: view.rank, max: view.mod.fusionLimit }) }}
              </p>
            </div>
          </div>
          <p v-if="view.effect && !dense" class="line-clamp-2 text-[11px] whitespace-pre-line text-toned">
            {{ view.effect }}
          </p>
        </template>
        <template v-else-if="view.arcane">
          <div class="flex items-start gap-2">
            <CatalogImage
              :src="view.arcane.imageUrl"
              :alt="view.arcane.name"
              class="size-8 shrink-0"
              icon="i-tabler-diamond"
            />
            <div class="min-w-0">
              <p class="truncate text-xs font-medium text-highlighted">{{ view.arcane.name }}</p>
              <p class="text-[11px] text-muted">
                {{ t('community.editor.rankValue', { rank: view.rank, max: view.arcane.maxRank }) }}
              </p>
            </div>
          </div>
          <p v-if="view.effect && !dense" class="line-clamp-2 text-[11px] whitespace-pre-line text-toned">
            {{ view.effect }}
          </p>
        </template>
        <p v-else class="text-xs text-muted">{{ t('community.detail.emptySlot') }}</p>
      </div>
    </div>
  </div>
</template>
