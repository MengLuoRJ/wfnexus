<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  cacheState,
  getBoardMeta,
  isBoardStale,
  type OfflineBoardId,
} from '@/lib/offline/cache'

const route = useRoute()
const { t, locale } = useI18n()

function boardForPath(path: string): OfflineBoardId | null {
  if (path === '/worldstate' || path === '/') return 'worldstate'
  if (path === '/fissures') return 'fissures'
  if (path.startsWith('/relics')) return 'relics'
  if (path === '/riven') return 'riven'
  if (path.startsWith('/planning') || path.startsWith('/todos') || path.startsWith('/crafting')) return 'crafting'
  if (path.startsWith('/gamedata')) {
    const module = path.split('/')[2]
    if (
      module === 'components' ||
      module === 'cosmetics' ||
      module === 'currencies' ||
      module === 'consumables' ||
      module === 'railjack'
    ) {
      return module
    }
    return null
  }
  if (path.startsWith('/codex/glyphs') || path.startsWith('/codex/palettes') || path.startsWith('/codex/titles')) return 'library'
  if (path.startsWith('/codex/compendium') || path.startsWith('/codex/quests') || path.startsWith('/codex/enemies') || path.startsWith('/codex/fish') || path.startsWith('/codex/conservation') || path.startsWith('/codex/objects') || path.startsWith('/codex/lore')) return 'codex'
  if (
    path.startsWith('/codex') ||
    path.startsWith('/items') ||
    path.startsWith('/mods') ||
    path.startsWith('/resources') ||
    path.startsWith('/drops')
  ) {
    return 'catalog'
  }
  return null
}

const notice = computed(() => {
  if (!cacheState.enabled) return null
  const board = boardForPath(route.path)
  if (!board) return null
  const meta = getBoardMeta(board)
  if (!meta || !isBoardStale(meta)) return null
  const time = new Intl.DateTimeFormat(locale.value, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(meta.savedAt))
  return { board, time }
})
</script>

<template>
  <div v-if="notice" class="mx-auto w-full max-w-[1440px] px-4 pt-3 sm:px-6">
    <UAlert
      color="warning"
      variant="subtle"
      icon="i-tabler-clock-exclamation"
      :description="t('offlineCache.staleBanner', { time: notice.time })"
      data-testid="offline-stale-banner"
    />
  </div>
</template>
