<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import {
  createCommunityBuild,
  fetchSimulatorConfig,
  fetchSimulatorTargets,
  getCommunityErrorInfo,
  updateCommunityBuild,
  type CommunityBuildDto,
  type CommunityLoadout,
  type SimulatorModDto,
  type SimulatorSlotDto,
  type SimulatorTargetDto,
  type SimulatorTargetSummaryDto,
} from '@/api/community'
import { usePreferencesStore } from '@/stores/preferences'
import LoadingBlock from '@/components/LoadingBlock.vue'
import ErrorBlock from '@/components/ErrorBlock.vue'
import EmptyState from '@/components/EmptyState.vue'
import PaginationBar from '@/components/PaginationBar.vue'

const props = defineProps<{ open: boolean; editBuild?: CommunityBuildDto | null }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; saved: [build: CommunityBuildDto] }>()
const { t } = useI18n()
const preferences = usePreferencesStore()

const lang = computed<'zh-CN' | 'en'>(() => (preferences.locale === 'en-US' ? 'en' : 'zh-CN'))
const realm = computed(() => preferences.realm)
const isEdit = computed(() => Boolean(props.editBuild))

const targetId = ref<string | null>(null)
const targetName = ref('')
const targetImage = ref<string | null>(null)
const title = ref('')
const description = ref('')
const loadout = reactive<Record<string, { modId: string | null; rank: number; polarity: string }>>(
  {},
)
const targetSearch = ref('')
const appliedSearch = ref('')
const targetCategory = ref<string>('warframes')
const targetPage = ref(1)
const hoverTarget = ref<string | null>(null)
const saving = ref<'draft' | 'published' | null>(null)
const saveError = ref('')
const validationErrors = ref<string[]>([])

const categories: Array<{ key: string; label: string }> = [
  { key: 'warframes', label: 'Warframe' },
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'melee', label: 'Melee' },
  { key: 'companions', label: 'Companion' },
]

let searchTimer: number | undefined
watch(targetSearch, (value) => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer)
  searchTimer = window.setTimeout(() => {
    appliedSearch.value = value.trim()
    targetPage.value = 1
  }, 300)
})
watch(targetCategory, () => {
  targetPage.value = 1
})

const targetsQuery = useQuery({
  queryKey: computed(() => [
    'simulator-targets',
    realm.value,
    lang.value,
    appliedSearch.value,
    targetCategory.value,
    targetPage.value,
    props.open,
  ]),
  queryFn: () =>
    fetchSimulatorTargets({
      realm: realm.value,
      lang: lang.value,
      q: appliedSearch.value || undefined,
      category: targetCategory.value,
      page: targetPage.value,
    }),
  enabled: computed(() => props.open && !targetId.value),
})

const editConfigQuery = useQuery({
  queryKey: computed(() => ['simulator-config', realm.value, lang.value, targetId.value]),
  queryFn: () =>
    fetchSimulatorConfig({ realm: realm.value, lang: lang.value, itemId: targetId.value! }),
  enabled: computed(() => props.open && Boolean(targetId.value)),
})

const config = computed(() => editConfigQuery.data.value ?? null)
const simulatorTarget = computed(() => config.value?.target ?? null)

function slotLabel(slot: SimulatorSlotDto): string {
  if (slot.kind === 'normal') return `#${slot.index + 1}`
  if (slot.kind === 'arcane') return `Arcane ${slot.index + 1}`
  return slot.kind.toUpperCase()
}

function candidateMods(slot: SimulatorSlotDto): SimulatorModDto[] {
  const target = simulatorTarget.value
  if (!target) return []
  if (slot.kind === 'aura') return target.mods.filter((mod) => mod.slotClass === 'aura')
  if (slot.kind === 'stance') return target.mods.filter((mod) => mod.slotClass === 'stance')
  if (slot.kind === 'exilus') return target.mods.filter((mod) => mod.isExilus)
  if (slot.kind === 'connector') return target.mods.filter((mod) => mod.slotClass === 'connector')
  return target.mods.filter((mod) => mod.slotClass === 'normal' && !mod.isExilus)
}

function candidateArcanes() {
  return simulatorTarget.value?.arcanes ?? []
}

function modOptions(slot: SimulatorSlotDto) {
  const options = [{ value: '__none__', label: '—' }]
  if (slot.kind === 'arcane') {
    for (const arcane of candidateArcanes()) options.push({ value: arcane.id, label: arcane.name })
  } else {
    for (const mod of candidateMods(slot)) options.push({ value: mod.id, label: mod.name })
  }
  return options
}

function polarityOptions() {
  const options = [{ value: 'none', label: '—' }]
  for (const polarity of simulatorTarget.value?.polarities ?? [])
    options.push({ value: polarity.key, label: polarity.name })
  return options
}

function ensureSlotState(target: SimulatorTargetDto) {
  for (const key of Object.keys(loadout)) delete loadout[key]
  for (const slot of target.slots) {
    loadout[slot.key] = { modId: null, rank: 0, polarity: slot.initialPolarity || 'none' }
  }
}

function applyExistingLoadout(target: SimulatorTargetDto, existing: CommunityLoadout) {
  ensureSlotState(target)
  for (const entry of existing.slots) {
    if (loadout[entry.slotKey]) {
      loadout[entry.slotKey] = {
        modId: entry.modId,
        rank: entry.rank,
        polarity: entry.polarity || 'none',
      }
    }
  }
}

function maxRankFor(slot: SimulatorSlotDto, modId: string | null): number {
  if (!modId || !simulatorTarget.value) return 0
  if (slot.kind === 'arcane')
    return simulatorTarget.value.arcanes.find((item) => item.id === modId)?.maxRank ?? 0
  return simulatorTarget.value.mods.find((item) => item.id === modId)?.fusionLimit ?? 0
}

function onModChange(slot: SimulatorSlotDto, value: string | number | undefined) {
  const modId = typeof value === 'string' && value && value !== '__none__' ? value : null
  const state = loadout[slot.key]
  if (!state) return
  state.modId = modId
  state.rank = 0
}

function onRankChange(slot: SimulatorSlotDto, value: string | number | undefined) {
  const state = loadout[slot.key]
  if (!state) return
  const number = Number(value)
  const max = maxRankFor(slot, state.modId)
  state.rank = Number.isFinite(number) ? Math.max(0, Math.min(max, Math.floor(number))) : 0
}

function rankOptions(slot: SimulatorSlotDto, modId: string | null) {
  const max = maxRankFor(slot, modId)
  return Array.from({ length: max + 1 }, (_, index) => ({ value: index, label: String(index) }))
}

function resetEditor() {
  targetId.value = null
  targetName.value = ''
  targetImage.value = null
  title.value = ''
  description.value = ''
  saveError.value = ''
  validationErrors.value = []
  for (const key of Object.keys(loadout)) delete loadout[key]
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    resetEditor()
    if (props.editBuild) {
      targetId.value = props.editBuild.targetId
      targetName.value = props.editBuild.targetName
      targetImage.value = props.editBuild.targetImageUrl
      title.value = props.editBuild.title
      description.value = props.editBuild.description
    }
  },
  { immediate: true },
)

watch(
  () => config.value?.target,
  (target) => {
    if (!target) return
    if (props.editBuild) applyExistingLoadout(target, props.editBuild.loadout)
    else ensureSlotState(target)
    targetName.value = target.name
    targetImage.value = target.imageUrl
  },
)

function chooseTarget(target: SimulatorTargetSummaryDto) {
  targetId.value = target.id
  targetName.value = target.name
  targetImage.value = target.imageUrl
}

function changeTarget() {
  if (isEdit.value) return
  resetEditor()
}

async function save(status: 'draft' | 'published') {
  if (!targetId.value || !simulatorTarget.value) {
    saveError.value = t('community.targetEmpty')
    return
  }
  if (status === 'published' && !title.value.trim()) {
    saveError.value = t('community.titleLabel')
    return
  }
  saving.value = status
  saveError.value = ''
  validationErrors.value = []
  const payloadStatus: 'draft' | 'published' = status === 'draft' ? 'draft' : 'published'
  try {
    const loadoutPayload: CommunityLoadout = {
      slots: simulatorTarget.value.slots.map((slot) => ({
        slotKey: slot.key,
        modId: loadout[slot.key]?.modId ?? null,
        rank: loadout[slot.key]?.rank ?? 0,
        polarity: loadout[slot.key]?.polarity ?? 'none',
      })),
    }
    let saved: CommunityBuildDto
    if (props.editBuild) {
      saved = await updateCommunityBuild(
        props.editBuild.id,
        {
          title: title.value.trim() || props.editBuild.title,
          description: description.value.trim(),
          loadout: loadoutPayload,
          status: payloadStatus,
        },
        { lang: lang.value },
      )
    } else {
      saved = await createCommunityBuild(
        {
          realm: realm.value,
          targetId: targetId.value,
          title: title.value.trim() || `${targetName.value} build`,
          description: description.value.trim(),
          loadout: loadoutPayload,
          status: payloadStatus,
        },
        { lang: lang.value },
      )
    }
    emit('saved', saved)
    emit('update:open', false)
  } catch (error) {
    const info = getCommunityErrorInfo(error)
    saveError.value = info.message || t('community.loadFailed')
    validationErrors.value = (info.errors ?? []).map((entry) => entry.message)
  } finally {
    saving.value = null
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="isEdit ? t('community.createBuild') : t('community.createBuild')"
    :ui="{ content: 'max-w-5xl' }"
    @update:open="emit('update:open', $event)">
    <template #body>
      <div v-if="!targetId" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            v-model="targetSearch"
            icon="i-tabler-search"
            size="sm"
            class="w-64"
            :placeholder="t('community.targetSearch')" />
          <div class="flex flex-wrap gap-1">
            <button
              v-for="category in categories"
              :key="category.key"
              type="button"
              class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
              :class="
                targetCategory === category.key
                  ? 'bg-primary/15 text-primary'
                  : 'bg-default/60 text-muted hover:text-default'
              "
              @click="targetCategory = category.key">
              {{ category.label }}
            </button>
          </div>
          <span class="ml-auto text-[11px] text-muted">
            {{ t('common.total', { total: targetsQuery.data.value?.total ?? 0 }) }}
          </span>
        </div>
        <LoadingBlock v-if="targetsQuery.isPending.value" compact :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="targetsQuery.isError.value"
          compact
          :message="getCommunityErrorInfo(targetsQuery.error.value).message"
          @retry="targetsQuery.refetch()" />
        <EmptyState
          v-else-if="!targetsQuery.data.value?.items.length"
          compact
          icon="i-tabler-target"
          :title="t('community.targetEmpty')" />
        <div v-else class="wf-scroll max-h-[430px] overflow-y-auto pr-1">
          <div class="grid grid-cols-3 gap-2">
            <div
              v-for="target in targetsQuery.data.value.items"
              :key="target.id"
              class="flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors"
              :class="
                hoverTarget === target.id
                  ? 'border-primary/50 bg-primary/8'
                  : 'border-default bg-elevated/35 hover:bg-elevated/70'
              "
              @click="chooseTarget(target)">
              <div
                class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
                <img
                  v-if="target.imageUrl"
                  :src="target.imageUrl"
                  alt=""
                  class="size-full object-contain"
                  loading="lazy" />
                <UIcon v-else name="i-tabler-target" class="size-5 text-muted" />
              </div>
              <div class="min-w-0 flex-1">
                <div class="truncate text-xs font-medium text-default">{{ target.name }}</div>
                <div class="mt-0.5 truncate text-[10px] text-muted">
                  {{ target.categoryName }}
                  <template v-if="target.isPrime">· Prime</template>
                </div>
              </div>
            </div>
          </div>
          <PaginationBar
            :page="targetsQuery.data.value.page"
            :total-pages="targetsQuery.data.value.totalPages"
            :total="targetsQuery.data.value.total"
            @update:page="targetPage = $event" />
        </div>
      </div>

      <div v-else class="flex flex-col gap-3">
        <div
          class="flex items-center gap-2.5 rounded-lg border border-default bg-elevated/35 p-2.5">
          <div
            class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-default/60">
            <img v-if="targetImage" :src="targetImage" alt="" class="size-full object-contain" />
            <UIcon v-else name="i-tabler-target" class="size-5 text-muted" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-semibold text-default">{{ targetName }}</div>
            <div class="text-[10px] text-muted">{{ t('community.buildTarget') }}</div>
          </div>
          <UButton
            v-if="!isEdit"
            size="xs"
            color="neutral"
            variant="subtle"
            icon="i-tabler-replace"
            @click="changeTarget">
            {{ t('common.edit') }}
          </UButton>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <UFormField :label="t('community.titleLabel')">
            <UInput
              v-model="title"
              size="sm"
              class="w-full"
              :placeholder="t('community.buildTitlePlaceholder')"
              maxlength="80" />
          </UFormField>
          <UFormField :label="t('library.description')">
            <UInput
              v-model="description"
              size="sm"
              class="w-full"
              :placeholder="t('community.bodyLabel')"
              maxlength="500" />
          </UFormField>
        </div>

        <LoadingBlock v-if="editConfigQuery.isPending.value" compact :label="t('common.loading')" />
        <ErrorBlock
          v-else-if="editConfigQuery.isError.value"
          compact
          :message="getCommunityErrorInfo(editConfigQuery.error.value).message"
          @retry="editConfigQuery.refetch()" />
        <template v-else-if="simulatorTarget">
          <div>
            <div class="mb-1.5 text-[11px] font-semibold text-muted">
              {{ t('community.buildSlots') }}
            </div>
            <div class="wf-scroll grid max-h-[330px] grid-cols-2 gap-2 overflow-y-auto pr-1">
              <div
                v-for="slot in simulatorTarget.slots"
                :key="slot.key"
                class="flex items-center gap-2 rounded-lg border border-default bg-elevated/35 px-2.5 py-2">
                <span class="w-20 shrink-0 truncate text-[11px] font-medium text-muted">
                  {{ slotLabel(slot) }}
                </span>
                <USelect
                  :model-value="loadout[slot.key]?.modId ?? '__none__'"
                  :items="modOptions(slot)"
                  size="xs"
                  class="min-w-0 flex-1"
                  @update:model-value="onModChange(slot, $event)" />
                <USelect
                  v-if="loadout[slot.key]?.modId"
                  :model-value="loadout[slot.key]?.rank ?? 0"
                  :items="rankOptions(slot, loadout[slot.key]?.modId ?? null)"
                  size="xs"
                  class="w-16 shrink-0"
                  @update:model-value="onRankChange(slot, $event)" />
                <USelect
                  v-if="slot.kind !== 'arcane'"
                  v-model="loadout[slot.key]!.polarity"
                  :items="polarityOptions()"
                  size="xs"
                  class="w-20 shrink-0" />
              </div>
            </div>
          </div>
          <p class="text-[10px] leading-relaxed text-muted">
            {{ t('community.publish') }}: Warframe / Primary / Secondary / Melee / Companion
          </p>
        </template>

        <div
          v-if="saveError || validationErrors.length"
          class="rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-xs text-error">
          <div>{{ saveError }}</div>
          <ul v-if="validationErrors.length" class="mt-1 list-disc pl-4">
            <li v-for="(message, index) in validationErrors" :key="index">{{ message }}</li>
          </ul>
        </div>
      </div>
    </template>
    <template #footer>
      <div v-if="targetId" class="flex w-full items-center justify-end gap-2">
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          :disabled="Boolean(saving)"
          @click="emit('update:open', false)">
          {{ t('common.cancel') }}
        </UButton>
        <UButton
          size="sm"
          color="neutral"
          variant="subtle"
          :loading="saving === 'draft'"
          :disabled="Boolean(saving)"
          @click="save('draft')">
          {{ t('community.saveDraft') }}
        </UButton>
        <UButton
          size="sm"
          :loading="saving === 'published'"
          :disabled="Boolean(saving)"
          @click="save('published')">
          {{ t('community.publish') }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
